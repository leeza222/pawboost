"""Image embeddings with an ImageNet MobileNetV3-Large backbone (CPU friendly, browser friendly).

Preprocessing is deliberately simple so the browser can reproduce it exactly:
  RGB -> resize (squash) to 224x224 bilinear -> float 0..1 -> ImageNet normalisation (inside the model).

Run:  python -I -m ml.embed            # embeds Pawpularity train + first photo of each adoption pet
"""
from __future__ import annotations

import sys
from pathlib import Path

import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from PIL import Image
from torchvision.models import MobileNet_V3_Large_Weights, mobilenet_v3_large

from . import config as C

EMB_DIM = 960


class Backbone(nn.Module):
    """Input: float32 [N,3,224,224] in 0..1. Output: [N,960] pooled features."""

    def __init__(self) -> None:
        super().__init__()
        m = mobilenet_v3_large(weights=MobileNet_V3_Large_Weights.IMAGENET1K_V2)
        self.features = m.features
        self.pool = nn.AdaptiveAvgPool2d(1)
        self.register_buffer("mean", torch.tensor([0.485, 0.456, 0.406]).view(1, 3, 1, 1))
        self.register_buffer("std", torch.tensor([0.229, 0.224, 0.225]).view(1, 3, 1, 1))

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        x = (x - self.mean) / self.std
        return self.pool(self.features(x)).flatten(1)


def load_image(path: Path, size: int = C.IMG_SIZE) -> np.ndarray:
    """Return float32 CHW array in 0..1 (matches web/src/ml/image.ts)."""
    with Image.open(path) as im:
        im = im.convert("RGB").resize((size, size), Image.BILINEAR)
        arr = np.asarray(im, dtype=np.float32) / 255.0
    return arr.transpose(2, 0, 1)


@torch.inference_mode()
def embed_paths(paths: list[Path], batch_size: int = 64) -> np.ndarray:
    torch.set_num_threads(max(1, torch.get_num_threads()))
    model = Backbone().eval()
    out = np.zeros((len(paths), EMB_DIM), dtype=np.float32)
    for i in range(0, len(paths), batch_size):
        batch = np.stack([load_image(p) for p in paths[i : i + batch_size]])
        out[i : i + len(batch)] = model(torch.from_numpy(batch)).numpy()
        if (i // batch_size) % 20 == 0:
            print(f"  {i + len(batch)}/{len(paths)}", flush=True)
    return out


def embed_pawpularity() -> Path:
    dst = C.PROCESSED / "pawp_emb.npy"
    if dst.exists():
        return dst
    df = pd.read_csv(C.PAWP_TRAIN_CSV)
    print(f"Embedding {len(df)} Pawpularity images")
    np.save(dst, embed_paths([C.PAWP_IMAGES / f"{i}.jpg" for i in df.Id]))
    return dst


def embed_adoption_first_photo() -> Path:
    """First photo per pet; pets without photos get NaN rows (LightGBM treats as missing)."""
    dst = C.PROCESSED / "adopt_emb.npy"
    if dst.exists():
        return dst
    df = pd.read_csv(C.ADOPT_TRAIN_CSV)
    paths = [C.ADOPT_IMAGES / f"{pid}-1.jpg" for pid in df.PetID]
    has = np.array([p.exists() for p in paths])
    print(f"Embedding {has.sum()} adoption first photos ({(~has).sum()} pets have none)")
    emb = np.full((len(df), EMB_DIM), np.nan, dtype=np.float32)
    emb[has] = embed_paths([p for p, h in zip(paths, has) if h])
    np.save(dst, emb)
    return dst


if __name__ == "__main__":
    which = sys.argv[1:] or ["pawp", "adopt"]
    if "pawp" in which:
        print("saved", embed_pawpularity())
    if "adopt" in which:
        print("saved", embed_adoption_first_photo())
