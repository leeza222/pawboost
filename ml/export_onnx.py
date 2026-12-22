"""Export the browser models + parity tests.

  web/public/models/image.onnx     (fp32; int8 tested in artifacts/, not shipped) image [N,3,224,224] 0..1  ->  appeal [N], emb_pca [N,32]
  web/public/models/adoption.onnx  features [N,F]            ->  score [N,1]
  web/public/models/model_meta.json thresholds, class->days, appeal quantiles, cost assumptions

Run:  python -I -m ml.export_onnx
"""
from __future__ import annotations

import json

import lightgbm as lgb
import numpy as np
import onnx
import onnxruntime as ort
import pandas as pd
import torch
import torch.nn as nn
from onnxmltools.convert import convert_lightgbm
from onnxmltools.convert.common.data_types import FloatTensorType
from onnxruntime.quantization import QuantType, quantize_dynamic

from . import config as C
from . import image_pca
from .embed import Backbone, load_image
from .features import FEATURES, build_frame

# Cost-of-care assumptions in MYR/day (food + litter/basic vet amortised). Documented in docs/cost_model.md.
COST_PER_DAY_MYR = {"dog": 8.0, "cat": 5.0}


class ImageModel(nn.Module):
    def __init__(self) -> None:
        super().__init__()
        self.backbone = Backbone()
        head = np.load(C.ARTIFACTS / "pawp_head.npz")
        pca = image_pca.load()
        self.register_buffer("w", torch.from_numpy(head["w"]))
        self.register_buffer("b", torch.tensor(float(head["b"])))
        self.register_buffer("pca_mean", torch.from_numpy(pca["mean"]))
        self.register_buffer("pca_comp", torch.from_numpy(pca["components"]).T.contiguous())

    def forward(self, image: torch.Tensor):
        e = self.backbone(image)
        appeal = torch.clamp(e @ self.w + self.b, 1.0, 100.0)
        return appeal, (e - self.pca_mean) @ self.pca_comp


def export_image(n_check: int = 32) -> None:
    model = ImageModel().eval()
    dst = C.WEB_MODELS / "image.onnx"
    dummy = torch.rand(1, 3, C.IMG_SIZE, C.IMG_SIZE)
    torch.onnx.export(
        model, (dummy,), str(dst), input_names=["image"], output_names=["appeal", "emb_pca"],
        dynamic_axes={"image": {0: "n"}, "appeal": {0: "n"}, "emb_pca": {0: "n"}},
        opset_version=17, dynamo=False,
    )
    onnx.checker.check_model(onnx.load(str(dst)))

    df = pd.read_csv(C.PAWP_TRAIN_CSV).sample(n_check, random_state=1)
    x = np.stack([load_image(C.PAWP_IMAGES / f"{i}.jpg") for i in df.Id])
    with torch.inference_mode():
        ref_a, ref_p = (t.numpy() for t in model(torch.from_numpy(x)))
    a, p = ort.InferenceSession(str(dst)).run(None, {"image": x})
    da, dp = np.abs(a - ref_a).max(), np.abs(p - ref_p).max()
    print(f"image.onnx fp32 parity: max|Δappeal|={da:.2e}  max|Δpca|={dp:.2e}  size={dst.stat().st_size/1e6:.1f} MB")
    assert da < 1e-2 and dp < 1e-2, "fp32 ONNX parity failed"

    # int8 dynamic quantisation experiment (NOT shipped: it degrades ranking too much, see print)
    q = C.ARTIFACTS / "image.int8.onnx"
    quantize_dynamic(str(dst), str(q), weight_type=QuantType.QUInt8)
    qa, _ = ort.InferenceSession(str(q)).run(None, {"image": x})
    corr = np.corrcoef(qa, ref_a)[0, 1]
    print(f"image.int8.onnx: max|Δappeal|={np.abs(qa - ref_a).max():.2f}  corr={corr:.4f}  size={q.stat().st_size/1e6:.1f} MB")


def export_adoption(n_check: int = 500) -> None:
    booster = lgb.Booster(model_file=str(C.ARTIFACTS / "adoption_lgb.txt"))
    onx = convert_lightgbm(booster, initial_types=[("features", FloatTensorType([None, len(FEATURES)]))],
                           target_opset=15, zipmap=False)
    dst = C.WEB_MODELS / "adoption.onnx"
    onnx.save(onx, str(dst))

    df = pd.read_csv(C.ADOPT_TRAIN_CSV).sample(n_check, random_state=1)
    pc = image_pca.transform(np.load(C.PROCESSED / "adopt_emb.npy")[df.index.to_numpy()])
    X = build_frame(df, pc).to_numpy(np.float32)
    X[:50, -C.PCA_DIM:] = np.nan  # include no-photo rows in the check
    ref = booster.predict(X)
    got = ort.InferenceSession(str(dst)).run(None, {"features": X})[0].ravel()
    d = np.abs(got - ref).max()
    print(f"adoption.onnx parity: max|Δscore|={d:.2e} on {n_check} rows (50 with missing image)  size={dst.stat().st_size/1e6:.2f} MB")
    assert d < 1e-3, "LightGBM ONNX parity failed"


def write_meta() -> None:
    meta = json.loads((C.ARTIFACTS / "adoption_meta.json").read_text())
    head = np.load(C.ARTIFACTS / "pawp_head.npz")
    out = {
        "features": FEATURES,
        "thresholds": meta["thresholds"],
        "class_days": C.CLASS_DAYS,
        "appeal_quantiles": head["oof_quantiles"].round(3).tolist(),
        "cost_per_day_myr": COST_PER_DAY_MYR,
        "labels": {
            "breeds": pd.read_csv(C.ADOPT / "breed_labels.csv").to_dict("records"),
            "colors": pd.read_csv(C.ADOPT / "color_labels.csv").to_dict("records"),
            "states": pd.read_csv(C.ADOPT / "state_labels.csv").to_dict("records"),
        },
    }
    (C.WEB_MODELS / "model_meta.json").write_text(json.dumps(out, indent=1))
    print("wrote model_meta.json")


def write_demo(n: int = 60) -> None:
    """SYNTHETIC demo listings for the Shelter view.

    No real listing is copied: each column is sampled independently from the training
    distribution (so values are realistic), names/descriptions come from templates.
    """
    from .features import RAW_NUMERIC

    rng = np.random.default_rng(C.SEED)
    src = pd.read_csv(C.ADOPT_TRAIN_CSV)
    df = pd.DataFrame({c: rng.choice(src[c].to_numpy(), n) for c in RAW_NUMERIC})
    # keep breed consistent with species
    for t in (1, 2):
        m = df.Type == t
        pool = src.loc[src.Type == t, "Breed1"].to_numpy()
        df.loc[m, "Breed1"] = rng.choice(pool, m.sum())
        df.loc[m, "Breed2"] = 0
    names = ["Mochi", "Bobby", "Luna", "Oreo", "Ginger", "Kopi", "Milo", "Snowy", "Tiger", "Coco", "Bella", "Max", ""]
    traits = ["playful", "shy but sweet", "very friendly", "calm", "active", "gentle", "curious"]
    df.insert(0, "PetID", [f"demo{i:03d}" for i in range(n)])
    df.insert(1, "Name", rng.choice(names, n))
    df["Description"] = [
        f"{'Dog' if t == 1 else 'Cat'} looking for a home. {rng.choice(traits).capitalize()}"
        + (" and fully vaccinated." if v == 1 else ".")
        + (" Rescued from the street, needs a loving family." if rng.random() < 0.5 else "")
        for t, v in zip(df.Type, df.Vaccinated)
    ]
    dst = C.ROOT / "web" / "public" / "demo" / "sample_pets.csv"
    dst.parent.mkdir(parents=True, exist_ok=True)
    df.to_csv(dst, index=False)
    print("wrote synthetic", dst)


def main() -> None:
    C.WEB_MODELS.mkdir(parents=True, exist_ok=True)
    export_image()
    export_adoption()
    write_meta()
    write_demo()


if __name__ == "__main__":
    main()
