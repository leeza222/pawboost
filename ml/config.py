"""Paths and shared constants. Works locally and inside a Kaggle notebook."""
from __future__ import annotations

import os
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

ON_KAGGLE = Path("/kaggle/input").exists()


def _find_kaggle_input() -> Path:
    """Competition data mount differs across Kaggle versions; locate it by its sub-folder."""
    for cand in (Path("/kaggle/input/petfinder-ai-fur-good"), Path("/kaggle/input/competitions/petfinder-ai-fur-good")):
        if (cand / "petfinder-adoption-prediction").exists():
            return cand
    hits = sorted(Path("/kaggle/input").glob("**/petfinder-adoption-prediction"))
    return hits[0].parent if hits else Path("/kaggle/input/petfinder-ai-fur-good")


_KAGGLE_INPUT = _find_kaggle_input() if ON_KAGGLE else Path("/kaggle/input/petfinder-ai-fur-good")

RAW = Path(os.environ.get("PAWBOOST_RAW", _KAGGLE_INPUT if ON_KAGGLE else ROOT / "data" / "raw"))
PROCESSED = Path("/kaggle/working/processed") if ON_KAGGLE else ROOT / "data" / "processed"
ARTIFACTS = Path("/kaggle/working/artifacts") if ON_KAGGLE else ROOT / "artifacts"
WEB_MODELS = ROOT / "web" / "public" / "models"

ADOPT = RAW / "petfinder-adoption-prediction"
ADOPT_TRAIN_CSV = ADOPT / "train" / "train.csv"
ADOPT_IMAGES = ADOPT / "train_images"
ADOPT_SENTIMENT = ADOPT / "train_sentiment"
ADOPT_METADATA = ADOPT / "train_metadata"

PAWP = RAW / "petfinder-pawpularity-score"
PAWP_TRAIN_CSV = PAWP / "train.csv"
PAWP_IMAGES = PAWP / "train"

SEED = 42
N_FOLDS = 5
IMG_SIZE = 224
PCA_DIM = 32

# AdoptionSpeed class -> assumed days in care (documented assumption, see docs/cost_model.md)
# 0: same day, 1: 1-7 days, 2: 8-30 days, 3: 31-90 days, 4: not adopted after 100 days
CLASS_DAYS = [0.5, 4.0, 19.0, 60.0, 120.0]

for _p in (PROCESSED, ARTIFACTS):
    _p.mkdir(parents=True, exist_ok=True)
