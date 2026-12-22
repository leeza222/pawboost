"""Deployable adoption-speed features.

Every feature here must be computable in the browser from what a shelter types into the
Sponsor-a-Pet form (+ the first photo's image embedding). web/src/ml/features.ts is a line-by-line
port; tests/fixtures/features_fixture.json (written by `python -I -m ml.features`) checks they agree.

Google sentiment / Vision metadata are NOT used here (cannot be produced client-side). They appear
only in the upper-bound ablation in train_adoption.py.
"""
from __future__ import annotations

import json
import re

import numpy as np
import pandas as pd

from . import config as C

RAW_NUMERIC = [
    "Type", "Age", "Breed1", "Breed2", "Gender", "Color1", "Color2", "Color3",
    "MaturitySize", "FurLength", "Vaccinated", "Dewormed", "Sterilized", "Health",
    "Quantity", "Fee", "State", "PhotoAmt", "VideoAmt",
]

# lower-case substrings searched in the description
KEYWORDS = [
    "free", "urgent", "vaccinat", "neuter", "spay", "toilet", "trained", "playful",
    "friendly", "cute", "active", "healthy", "rescue", "abandon", "adopt", "kitten", "puppy",
]

MIXED_BREED_ID = 307  # "Mixed Breed" in breed_labels.csv

PCA_COLS = [f"img_pca_{i}" for i in range(C.PCA_DIM)]

TEXT_COLS = [
    "desc_len", "desc_words", "desc_upper_ratio", "desc_non_ascii_ratio", "desc_exclaim",
    "has_name", "name_len",
] + [f"kw_{k}" for k in KEYWORDS]

DERIVED_COLS = ["is_mixed", "pure_breed", "two_breeds", "n_colors", "fee_per_pet", "age_years_lt1"]

FEATURES = RAW_NUMERIC + DERIVED_COLS + TEXT_COLS + PCA_COLS

_WORD = re.compile(r"\S+")
_NO_NAME = re.compile(r"no ?name|unknown|not named", re.I)


def _text_feats(name: str, desc: str) -> dict[str, float]:
    desc = desc or ""
    name = (name or "").strip()
    n = len(desc)
    low = desc.lower()
    f = {
        "desc_len": float(n),
        "desc_words": float(len(_WORD.findall(desc))),
        "desc_upper_ratio": (sum(c.isupper() for c in desc) / n) if n else 0.0,
        "desc_non_ascii_ratio": (sum(ord(c) > 127 for c in desc) / n) if n else 0.0,
        "desc_exclaim": float(desc.count("!")),
        "has_name": float(bool(name) and not _NO_NAME.search(name)),
        "name_len": float(len(name)),
    }
    for k in KEYWORDS:
        f[f"kw_{k}"] = float(k in low)
    return f


def build_row(rec: dict, img_pca: np.ndarray | None) -> dict[str, float]:
    """Single pet -> feature dict. `rec` holds the RAW_NUMERIC fields plus Name, Description."""
    f = {c: float(rec[c]) for c in RAW_NUMERIC}
    b1, b2 = int(rec["Breed1"]), int(rec["Breed2"])
    f["is_mixed"] = float(b1 == MIXED_BREED_ID or b2 == MIXED_BREED_ID)
    f["pure_breed"] = float(b1 != MIXED_BREED_ID and b2 in (0, b1))
    f["two_breeds"] = float(b2 not in (0, b1))
    f["n_colors"] = float(sum(int(rec[c]) > 0 for c in ("Color1", "Color2", "Color3")))
    f["fee_per_pet"] = float(rec["Fee"]) / max(1.0, float(rec["Quantity"]))
    f["age_years_lt1"] = float(int(rec["Age"]) < 12)
    f.update(_text_feats(rec.get("Name") or "", rec.get("Description") or ""))
    for i, col in enumerate(PCA_COLS):
        f[col] = float(img_pca[i]) if img_pca is not None and np.isfinite(img_pca[i]) else np.nan
    return f


def build_frame(df: pd.DataFrame, img_pca: np.ndarray | None) -> pd.DataFrame:
    df = df.copy()
    df["Name"] = df["Name"].fillna("")
    df["Description"] = df["Description"].fillna("")
    rows = [
        build_row(r, None if img_pca is None else img_pca[i])
        for i, r in enumerate(df.to_dict("records"))
    ]
    return pd.DataFrame(rows, columns=FEATURES).astype(np.float32)


def write_fixture(n: int = 25) -> None:
    """Fixture for the TS port: raw records -> expected feature vectors (image PCA left NaN).

    Uses SYNTHETIC records (no competition rows are published) plus hand-written edge cases.
    """
    rng = np.random.default_rng(C.SEED)
    src = pd.read_csv(C.ADOPT_TRAIN_CSV)
    df = pd.DataFrame({c: rng.choice(src[c].to_numpy(), n) for c in RAW_NUMERIC})
    edge = [
        ("No Name", "URGENT!!! Free to good home, vaccinated & neutered. Toilet trained."),
        ("小白", "很可爱的小猫, 已经打了疫苗。 Very cute kitten!"),
        ("Coco 🐶", "Playful puppy 🐾🐾 loves to RUN. Rescued, abandoned near a market."),
        ("", ""),
        ("  Buddy  ", "Line one\nline two\ttabbed   spaced  words. Spayed, healthy, active."),
    ]
    names = ["Mochi", "Luna", "unknown", "Kopi", "not named yet", "Max"]
    df["Name"] = [edge[i][0] if i < len(edge) else names[i % len(names)] for i in range(n)]
    df["Description"] = [
        edge[i][1] if i < len(edge) else f"Sweet {('dog', 'cat')[i % 2]} number {i}. " * (i % 4 + 1)
        for i in range(n)
    ]
    df["Name"] = df["Name"].fillna("")
    df["Description"] = df["Description"].fillna("")
    recs = df[RAW_NUMERIC + ["Name", "Description"]].to_dict("records")
    feats = build_frame(df, None)
    out = C.ROOT / "tests" / "fixtures" / "features_fixture.json"
    out.parent.mkdir(parents=True, exist_ok=True)
    payload = {
        "features": FEATURES,
        "keywords": KEYWORDS,
        "cases": [
            {"input": r, "expected": [None if np.isnan(v) else float(v) for v in feats.iloc[i]]}
            for i, r in enumerate(recs)
        ],
    }
    out.write_text(json.dumps(payload, ensure_ascii=False, indent=1, default=float))
    print("wrote", out)


if __name__ == "__main__":
    write_fixture()
