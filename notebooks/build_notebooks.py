"""Generate the Kaggle notebooks from code (keeps them diff-able). Run: python -I notebooks/build_notebooks.py"""
from pathlib import Path

import nbformat as nbf

HERE = Path(__file__).resolve().parent

SETUP = """\
# Setup: works locally (pip install -e .) and on Kaggle (attach the `pawboost-ml` code dataset)
import sys, os
from pathlib import Path
_pats = ["*/ml/config.py", "*/*/ml/config.py", "*/*/*/ml/config.py", "*/*/*/*/ml/config.py"]  # shallow: skip image folders
_cands = [str(Path.cwd().parent)] + [str(p.parent.parent) for pat in _pats for p in Path("/kaggle/input").glob(pat)]
for p in _cands:
    if Path(p, "ml", "config.py").exists() and p not in sys.path:
        sys.path.insert(0, p)
        break
import json, numpy as np, pandas as pd, matplotlib.pyplot as plt
from ml import config as C
print("data:", C.RAW, "| on Kaggle:", C.ON_KAGGLE)"""


def nb(cells):
    n = nbf.v4.new_notebook()
    n.cells = [nbf.v4.new_markdown_cell(c[3:]) if c.startswith("md:") else nbf.v4.new_code_cell(c) for c in cells]
    n.metadata["kernelspec"] = {"name": "python3", "display_name": "Python 3", "language": "python"}
    return n


adoption = nb([
    "md:# PawBoost 1/2: Adoption-speed model for Sponsor-a-Pet\n"
    "Predicts how long a pet will wait (PetFinder `AdoptionSpeed` 0–4) from **fields a shelter can type into a web form** "
    "plus the main photo. The prediction prices a cost-of-care sponsorship ask and ranks which pets need sponsors first.\n\n"
    "**Validation design**\n- `GroupKFold` by `RescuerID`: a rescuer's pets never sit in both train and validation (avoids "
    "memorising rescuer style).\n- QWK with **cross-fitted** thresholds: each fold's cut-points come from the *other* folds.\n"
    "- Baselines: majority class, then logistic regression, then LightGBM, plus ablations (no image; upper bound with Google NL/Vision features we cannot run in a browser).",
    SETUP,
    "md:## Data at a glance",
    "df = pd.read_csv(C.ADOPT_TRAIN_CSV)\nprint(df.shape, '| rescuers:', df.RescuerID.nunique())\n"
    "fig, ax = plt.subplots(1, 3, figsize=(14, 3.5))\n"
    "df.AdoptionSpeed.value_counts().sort_index().plot.bar(ax=ax[0], title='AdoptionSpeed')\n"
    "df.groupby('PhotoAmt').AdoptionSpeed.mean().loc[:15].plot(ax=ax[1], marker='o', title='mean speed vs photos')\n"
    "df.groupby(pd.cut(df.Age, [-1,3,12,36,300])).AdoptionSpeed.mean().plot.bar(ax=ax[2], title='mean speed vs age (months)')\n"
    "plt.tight_layout()",
    "md:## Embeddings (cached) and training\n`ml.embed` runs MobileNetV3-Large on each pet's first photo. The PCA to 32 dims is fitted on the *Pawpularity* photos, "
    "a different dataset, so it never sees adoption validation folds.",
    "from ml import embed\nembed.embed_pawpularity(); embed.embed_adoption_first_photo()",
    "from ml import train_adoption\nmeta = train_adoption.main()",
    "md:## Results",
    "res = pd.DataFrame(meta['results']).set_index('model'); res.round(4)",
    "cm = np.array(meta['confusion_matrix'])\nfig, ax = plt.subplots(figsize=(4.5, 4))\nax.imshow(cm / cm.sum(1, keepdims=True), cmap='Oranges')\n"
    "for i in range(5):\n    for j in range(5):\n        ax.text(j, i, cm[i, j], ha='center', va='center', fontsize=8)\n"
    "ax.set_xlabel('predicted'); ax.set_ylabel('true'); ax.set_title('Confusion (row-normalised colour)'); plt.show()",
    "pd.Series(meta['top_features']).head(20).iloc[::-1].plot.barh(figsize=(6, 6), title='LightGBM gain'); plt.show()",
    "md:## Error analysis by segment",
    "for g, rows in meta['groups'].items():\n    display(pd.DataFrame(rows).set_index(g))",
    "md:## From prediction to a sponsorship ask\nThe class score maps to expected days via class midpoints (`config.CLASS_DAYS`), multiplied by an assumed daily cost of care. "
    "**These are assumptions** (see `docs/cost_model.md`) and are shown in the UI.",
    "oof = np.load(C.ARTIFACTS / 'adoption_oof.npy')\ndays = np.interp(np.clip(oof, 0, 4), np.arange(5), C.CLASS_DAYS)\n"
    "pd.DataFrame({'true': df.AdoptionSpeed, 'pred_days': days}).groupby('true').pred_days.describe().round(1)",
    "md:## Limitations\n- Data is from Malaysia, 2018–2019. Drift is likely.\n- Profile tips in the app are *associations*, not causal effects.\n"
    "- QWK is moderate. The model is for prioritising and pricing asks, not for promising adoption dates.",
])

pawp = nb([
    "md:# PawBoost 2/2: Photo-appeal model for Photo Coach\n"
    "Photo Coach ranks a user's photos of the same pet and suggests crops. The model is trained on PetFinder **Pawpularity** (9,912 photos, score 1–100).\n\n"
    "Deployed: MobileNetV3-Large ImageNet embedding (960-d) fed into a ridge regression, all exported to one ONNX graph that runs in the browser.\n\n"
    "Because the product *ranks* photos, we report Spearman correlation and **pairwise ordering accuracy** alongside RMSE.",
    SETUP,
    "df = pd.read_csv(C.PAWP_TRAIN_CSV)\nprint(df.shape)\ndf.Pawpularity.hist(bins=50, figsize=(6, 3)); plt.title('Pawpularity'); plt.show()",
    "from ml import embed, train_pawpularity\nembed.embed_pawpularity()\nout = train_pawpularity.main()",
    "pd.DataFrame(out['results']).set_index('model').round(3)",
    "md:## Error analysis\nThe model regresses toward the mean. Extreme scores (especially those over 80) are under-predicted, which is a known property of noisy Pawpularity labels. "
    "For ranking, this matters less: ordering accuracy for pairs 40+ points apart is the number to watch.",
    "pd.DataFrame(out['error_by_bin'])",
    "oof = np.load(C.ARTIFACTS / 'pawp_oof.npy')\nplt.figure(figsize=(4.5, 4)); plt.scatter(df.Pawpularity, oof, s=3, alpha=0.3)\n"
    "plt.xlabel('true'); plt.ylabel('OOF prediction'); plt.plot([0, 100], [0, 100], 'k--', lw=1); plt.show()",
    "md:## Browser parity\n`ml.export_onnx` checks the ONNX graph against PyTorch (fp32 and int8) and LightGBM against ONNX. Its output is shown below.",
    "if not C.ON_KAGGLE:  # needs onnxmltools; the browser models in the repo come from this step\n    from ml import export_onnx\n    export_onnx.main()\nelse:\n    print('ONNX export + parity checks run in the repo: see README (python -I -m ml.export_onnx)')",
])

nbf.write(adoption, HERE / "01_adoption_speed.ipynb")
nbf.write(pawp, HERE / "02_pawpularity.ipynb")
print("wrote notebooks")
