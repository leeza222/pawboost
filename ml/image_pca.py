"""PCA projection of the 960-d image embedding to PCA_DIM dims.

Fitted on the *Pawpularity* photos only (a different dataset), so it never sees adoption validation
folds. Saved as plain arrays so it can be folded into the browser ONNX graph.
"""
from __future__ import annotations

import numpy as np
from sklearn.decomposition import PCA

from . import config as C

PCA_PATH = C.ARTIFACTS / "img_pca.npz"


def fit_and_save() -> dict[str, np.ndarray]:
    emb = np.load(C.PROCESSED / "pawp_emb.npy")
    pca = PCA(n_components=C.PCA_DIM, random_state=C.SEED).fit(emb)
    arrs = {
        "mean": pca.mean_.astype(np.float32),
        "components": pca.components_.astype(np.float32),
        "explained": pca.explained_variance_ratio_.astype(np.float32),
    }
    np.savez(PCA_PATH, **arrs)
    print(f"PCA({C.PCA_DIM}) explains {arrs['explained'].sum():.1%} of embedding variance")
    return arrs


def load() -> dict[str, np.ndarray]:
    if not PCA_PATH.exists():
        return fit_and_save()
    return dict(np.load(PCA_PATH))


def transform(emb: np.ndarray, p: dict[str, np.ndarray] | None = None) -> np.ndarray:
    """NaN rows (pets without a photo) stay NaN."""
    p = p or load()
    return ((emb - p["mean"]) @ p["components"].T).astype(np.float32)
