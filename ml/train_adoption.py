"""Adoption-speed model for Sponsor-a-Pet (trained on PetFinder Adoption Prediction).

Validation: GroupKFold by RescuerID (a rescuer's pets never appear in both train and validation),
QWK with *cross-fitted* thresholds (each fold's cut-points come from the other folds' OOF scores).

Run:  python -I -m ml.train_adoption
"""
from __future__ import annotations

import json

import lightgbm as lgb
import numpy as np
import pandas as pd
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import accuracy_score, confusion_matrix
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler

from . import config as C
from . import image_pca
from .features import FEATURES, PCA_COLS, build_frame
from .metrics import apply_thresholds, crossfit_classes, fit_thresholds, qwk

LGB_PARAMS = dict(
    objective="regression", learning_rate=0.03, num_leaves=31, min_child_samples=30,
    feature_fraction=0.7, bagging_fraction=0.8, bagging_freq=1, lambda_l2=1.0,
    verbose=-1, seed=C.SEED, num_threads=4,
)


def group_folds(groups: pd.Series) -> np.ndarray:
    f = np.zeros(len(groups), dtype=int)
    for k, (_, va) in enumerate(GroupKFold(C.N_FOLDS).split(groups, groups=groups)):
        f[va] = k
    return f


def cv_lgb(X: pd.DataFrame, y: np.ndarray, folds: np.ndarray) -> tuple[np.ndarray, list[int]]:
    oof, iters = np.zeros(len(y)), []
    for k in range(C.N_FOLDS):
        tr, va = folds != k, folds == k
        m = lgb.train(
            LGB_PARAMS, lgb.Dataset(X[tr], y[tr]), 3000,
            valid_sets=[lgb.Dataset(X[va], y[va])],
            callbacks=[lgb.early_stopping(150, verbose=False)],
        )
        oof[va] = m.predict(X[va], num_iteration=m.best_iteration)
        iters.append(m.best_iteration)
    return oof, iters


def summarise(name: str, y: np.ndarray, cls: np.ndarray, folds: np.ndarray) -> dict:
    per_fold = [qwk(y[folds == k], cls[folds == k]) for k in range(C.N_FOLDS)]
    r = {"model": name, "qwk": qwk(y, cls), "qwk_fold_std": float(np.std(per_fold)),
         "accuracy": float(accuracy_score(y, cls))}
    print(f"{name:<44} QWK {r['qwk']:.4f} (±{r['qwk_fold_std']:.3f})  acc {r['accuracy']:.3f}")
    return r


def upper_bound_extras(df: pd.DataFrame) -> pd.DataFrame:
    """Google NL sentiment + Vision metadata of photo 1. Not computable in-browser -> ablation only."""
    rows = []
    for pid in df.PetID:
        r = {"sent_score": np.nan, "sent_mag": np.nan, "vis_label_score": np.nan, "vis_dom_frac": np.nan}
        s = C.ADOPT_SENTIMENT / f"{pid}.json"
        if s.exists():
            d = json.loads(s.read_text()).get("documentSentiment", {})
            r["sent_score"], r["sent_mag"] = d.get("score", np.nan), d.get("magnitude", np.nan)
        m = C.ADOPT_METADATA / f"{pid}-1.json"
        if m.exists():
            d = json.loads(m.read_text())
            labels = d.get("labelAnnotations") or []
            r["vis_label_score"] = labels[0].get("score", np.nan) if labels else np.nan
            colors = d.get("imagePropertiesAnnotation", {}).get("dominantColors", {}).get("colors") or []
            r["vis_dom_frac"] = colors[0].get("pixelFraction", np.nan) if colors else np.nan
        rows.append(r)
    return pd.DataFrame(rows, index=df.index).astype(np.float32)


def main() -> dict:
    df = pd.read_csv(C.ADOPT_TRAIN_CSV)
    y = df.AdoptionSpeed.to_numpy(int)
    folds = group_folds(df.RescuerID)
    pc = image_pca.transform(np.load(C.PROCESSED / "adopt_emb.npy"))
    X = build_frame(df, pc)
    results = []

    # 1) majority class
    maj = np.full(len(y), np.bincount(y).argmax())
    results.append(summarise("majority class (baseline)", y, maj, folds))

    # 2) logistic regression on the same deployable features
    lr_cls = np.zeros(len(y), dtype=int)
    for k in range(C.N_FOLDS):
        tr, va = folds != k, folds == k
        pipe = make_pipeline(SimpleImputer(strategy="median"), StandardScaler(),
                             LogisticRegression(max_iter=2000, C=0.5))
        pipe.fit(X[tr], y[tr])
        proba = pipe.predict_proba(X[va])
        lr_cls[va] = apply_thresholds(proba @ np.arange(5), fit_thresholds(pipe.predict_proba(X[tr]) @ np.arange(5), y[tr]))
    results.append(summarise("logistic regression (deployable feats)", y, lr_cls, folds))

    # 3) LightGBM without image features (ablation)
    no_img = [c for c in FEATURES if c not in PCA_COLS]
    oof_noimg, _ = cv_lgb(X[no_img], y, folds)
    results.append(summarise("LightGBM, no image", y, crossfit_classes(oof_noimg, y, folds), folds))

    # 4) LightGBM, all deployable features  <- the shipped model
    oof, iters = cv_lgb(X, y, folds)
    cls = crossfit_classes(oof, y, folds)
    results.append(summarise("LightGBM, deployable (SHIPPED)", y, cls, folds))

    # 5) Upper bound with Google sentiment/Vision features (not deployable)
    Xu = pd.concat([X, upper_bound_extras(df)], axis=1)
    oof_u, _ = cv_lgb(Xu, y, folds)
    results.append(summarise("LightGBM + Google NL/Vision (upper bound)", y, crossfit_classes(oof_u, y, folds), folds))

    cm =confusion_matrix(y, cls)
    print("\nConfusion matrix (rows=true, cols=pred):\n", cm)

    ea = df.assign(pred=cls, err=np.abs(cls - y), oof=oof)
    ea["age_bucket"] = pd.cut(ea.Age, [-1, 3, 12, 36, 1000], labels=["<=3m", "4-12m", "1-3y", ">3y"])
    ea["photos"] = pd.cut(ea.PhotoAmt, [-1, 0, 2, 5, 100], labels=["0", "1-2", "3-5", "6+"])
    ea["fee"] = np.where(ea.Fee > 0, "paid", "free")
    ea["type"] = ea.Type.map({1: "dog", 2: "cat"})
    groups = {}
    for g in ["type", "age_bucket", "photos", "fee"]:
        t = ea.groupby(g, observed=True).apply(
            lambda d: pd.Series({"n": len(d), "qwk": qwk(d.AdoptionSpeed, d.pred), "mae_class": d.err.mean()}),
            include_groups=False)
        groups[g] = t.reset_index().astype(str).to_dict("records")
        print(f"\nBy {g}:\n", t.round(3))

    # final model on all data
    n_iter = int(np.mean(iters))
    final = lgb.train(LGB_PARAMS, lgb.Dataset(X, y), n_iter)
    final.save_model(str(C.ARTIFACTS / "adoption_lgb.txt"))
    th = fit_thresholds(oof, y)
    imp = pd.Series(final.feature_importance("gain"), index=FEATURES).sort_values(ascending=False)
    print("\nTop features (gain):\n", imp.head(15).round(0))

    meta = {
        "features": FEATURES, "thresholds": th.tolist(), "n_iter": n_iter,
        "class_days": C.CLASS_DAYS, "results": results, "confusion_matrix": cm.tolist(),
        "groups": groups, "top_features": imp.head(25).round(1).to_dict(),
    }
    (C.ARTIFACTS / "adoption_meta.json").write_text(json.dumps(meta, indent=2))
    np.save(C.ARTIFACTS / "adoption_oof.npy", oof)
    print(f"\nsaved artifacts/adoption_lgb.txt ({n_iter} trees), adoption_meta.json; thresholds={np.round(th, 3)}")
    return meta


if __name__ == "__main__":
    main()
