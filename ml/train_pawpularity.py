"""Photo-appeal model for Photo Coach (trained on Pawpularity).

Deployed model: standardise 960-d MobileNetV3 embedding -> ridge regression -> Pawpularity score.
Photo Coach *ranks* a user's photos, so besides RMSE we report Spearman and pairwise ordering
accuracy for pairs whose true scores differ clearly.

Run:  python -I -m ml.train_pawpularity
"""
from __future__ import annotations

import json

import numpy as np
import pandas as pd
from scipy.stats import spearmanr
from sklearn.linear_model import Ridge
from sklearn.model_selection import StratifiedKFold
from sklearn.preprocessing import StandardScaler

from . import config as C
from . import image_pca
from .metrics import pairwise_rank_acc, rmse

META = ["Subject Focus", "Eyes", "Face", "Near", "Action", "Accessory", "Group",
        "Collage", "Human", "Occlusion", "Info", "Blur"]
ALPHAS = [100, 300, 1000, 3000, 10000, 30000, 100000]


def folds_for(y: np.ndarray) -> np.ndarray:
    bins = pd.qcut(y, 10, labels=False, duplicates="drop")
    f = np.zeros(len(y), dtype=int)
    for k, (_, va) in enumerate(StratifiedKFold(C.N_FOLDS, shuffle=True, random_state=C.SEED).split(y, bins)):
        f[va] = k
    return f


def cv_ridge(X: np.ndarray, y: np.ndarray, folds: np.ndarray, alpha: float) -> np.ndarray:
    oof = np.zeros(len(y))
    for k in range(C.N_FOLDS):
        tr, va = folds != k, folds == k
        sc = StandardScaler().fit(X[tr])
        oof[va] = Ridge(alpha=alpha).fit(sc.transform(X[tr]), y[tr]).predict(sc.transform(X[va]))
    return np.clip(oof, 1, 100)


def report(name: str, y: np.ndarray, p: np.ndarray, folds: np.ndarray) -> dict:
    per_fold = [rmse(y[folds == k], p[folds == k]) for k in range(C.N_FOLDS)]
    r = {
        "model": name,
        "rmse": rmse(y, p),
        "rmse_fold_std": float(np.std(per_fold)),
        "spearman": float(spearmanr(y, p).correlation) if np.std(p) > 0 else 0.0,
        "pair_acc_gap20": pairwise_rank_acc(y, p, 20),
        "pair_acc_gap40": pairwise_rank_acc(y, p, 40),
    }
    print(f"{name:<34} RMSE {r['rmse']:.3f} (±{r['rmse_fold_std']:.3f})  "
          f"Spearman {r['spearman']:.3f}  pair@20 {r['pair_acc_gap20']:.3f}  pair@40 {r['pair_acc_gap40']:.3f}")
    return r


def main() -> dict:
    df = pd.read_csv(C.PAWP_TRAIN_CSV)
    y = df.Pawpularity.to_numpy(float)
    emb = np.load(C.PROCESSED / "pawp_emb.npy")
    folds = folds_for(y)
    results = []

    # baseline 1: predict train-fold mean
    mean_pred = np.zeros(len(y))
    for k in range(C.N_FOLDS):
        mean_pred[folds == k] = y[folds != k].mean()
    results.append(report("mean (baseline)", y, mean_pred, folds))

    # baseline 2: hand-labelled metadata flags (NOT available for new photos -> reference only)
    results.append(report("ridge on 12 metadata flags", y, cv_ridge(df[META].to_numpy(float), y, folds, 10), folds))

    # alpha selection by CV (reported for every alpha to stay honest about the search)
    best = None
    for a in ALPHAS:
        p = cv_ridge(emb, y, folds, a)
        s = rmse(y, p)
        print(f"   alpha={a:<5} RMSE {s:.3f}")
        if best is None or s < best[1]:
            best = (a, s, p)
    alpha, _, oof = best
    results.append(report(f"ridge on MobileNetV3 emb (a={alpha})", y, oof, folds))

    pca = image_pca.fit_and_save()
    pc = image_pca.transform(emb, pca)
    results.append(report("ridge on PCA-32 emb", y, cv_ridge(pc, y, folds, 10), folds))

    # error analysis: where is the model worst?
    err = pd.DataFrame({"y": y, "p": oof, "abs_err": np.abs(y - oof)})
    err["y_bin"] = pd.cut(err.y, [0, 20, 40, 60, 80, 100])
    by_bin = err.groupby("y_bin", observed=True).agg(n=("y", "size"), mae=("abs_err", "mean"), mean_pred=("p", "mean"))
    print("\nError by true-score bin (model regresses to the mean; extremes are hardest):\n", by_bin.round(2))

    # final fit on all data -> arrays for ONNX export
    sc = StandardScaler().fit(emb)
    reg = Ridge(alpha=alpha).fit(sc.transform(emb), y)
    # fold scaler into linear head: y = w·((x-mu)/sd) + b = (w/sd)·x + (b - w·mu/sd)
    w = (reg.coef_ / sc.scale_).astype(np.float32)
    b = np.float32(reg.intercept_ - np.sum(reg.coef_ * sc.mean_ / sc.scale_))
    np.savez(C.ARTIFACTS / "pawp_head.npz", w=w, b=b, alpha=alpha,
             oof_quantiles=np.quantile(oof, np.linspace(0, 1, 101)).astype(np.float32))
    np.save(C.ARTIFACTS / "pawp_oof.npy", oof)

    out = {"results": results, "alpha": alpha, "error_by_bin": by_bin.reset_index().astype(str).to_dict("records")}
    (C.ARTIFACTS / "pawpularity_cv.json").write_text(json.dumps(out, indent=2))
    print("\nsaved artifacts/pawp_head.npz, pawpularity_cv.json")
    return out


if __name__ == "__main__":
    main()
