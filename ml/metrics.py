"""Metrics + threshold optimisation shared by scripts and notebooks."""
from __future__ import annotations

import numpy as np
from scipy.optimize import minimize
from sklearn.metrics import cohen_kappa_score

DEFAULT_THRESHOLDS = np.array([0.5, 1.5, 2.5, 3.5])


def qwk(y_true, y_pred) -> float:
    return float(cohen_kappa_score(y_true, y_pred, weights="quadratic"))


def apply_thresholds(score: np.ndarray, th: np.ndarray) -> np.ndarray:
    return np.digitize(score, np.sort(th)).astype(int)


def fit_thresholds(score: np.ndarray, y: np.ndarray, init=DEFAULT_THRESHOLDS) -> np.ndarray:
    """Nelder-Mead search for cut-points that maximise QWK on (score, y)."""
    res = minimize(
        lambda th: -qwk(y, apply_thresholds(score, th)),
        np.asarray(init, dtype=float),
        method="Nelder-Mead",
        options={"xatol": 1e-3, "maxiter": 2000},
    )
    return np.sort(res.x)


def crossfit_classes(oof: np.ndarray, y: np.ndarray, folds: np.ndarray) -> np.ndarray:
    """Honest thresholding: fold k's cut-points are fitted on the OOF scores of the *other* folds."""
    out = np.zeros_like(y)
    for k in np.unique(folds):
        m = folds == k
        th = fit_thresholds(oof[~m], y[~m])
        out[m] = apply_thresholds(oof[m], th)
    return out


def rmse(a, b) -> float:
    return float(np.sqrt(np.mean((np.asarray(a) - np.asarray(b)) ** 2)))


def pairwise_rank_acc(y: np.ndarray, p: np.ndarray, min_gap: float, n_pairs: int = 200_000, seed: int = 0) -> float:
    """P(model orders a random pair correctly | true scores differ by >= min_gap). Chance = 0.5; ties count 0.5."""
    rng = np.random.default_rng(seed)
    i, j = rng.integers(0, len(y), n_pairs), rng.integers(0, len(y), n_pairs)
    m = np.abs(y[i] - y[j]) >= min_gap
    i, j = i[m], j[m]
    agree = np.sign(p[i] - p[j]) * np.sign(y[i] - y[j])  # +1 right, -1 wrong, 0 tie
    return float(np.mean(np.where(agree == 0, 0.5, agree > 0)))
