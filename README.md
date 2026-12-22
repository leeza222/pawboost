# PawBoost: PetFinder.my AI Fur Good

A digital fundraising toolkit for shelters and rescuers. It runs entirely in the browser, so hosting costs close to nothing.

**Live demo:** https://leeza222.github.io/pawboost/

- **Photo Coach** (premium feature): ranks a pet's photos by estimated appeal (a model trained on Pawpularity), suggests a crop and builds a shareable card. Pay what you want unlocks the HD card, and the money goes to the shelter.
- **Sponsor a Pet**: predicts adoption speed (a model trained on Adoption Prediction), turns it into a cost-of-care ask, suggests profile changes and creates a sponsor link that needs no backend.
- **Shelter view**: batch-scores a CSV of listings to decide which pets get sponsorship first.

All payments are **simulated** in the demo.

## Layout
```
ml/          Python package: features, embeddings, training, ONNX export
notebooks/   Kaggle notebooks (EDA, validation, error analysis)
web/         Vite + React + TS static site (onnxruntime-web)
tests/       fixtures shared by Python and TS (feature parity)
docs/        cost model, writeup draft
data/        raw Kaggle data + cached embeddings (gitignored)
artifacts/   trained models + CV reports
```

## Reproduce
```bash
# data: competition files unzipped into data/raw/
kaggle competitions download petfinder-ai-fur-good -p data/raw && unzip -q data/raw/petfinder-ai-fur-good.zip -d data/raw

python3 -m venv .venv && PYTHONNOUSERSITE=1 .venv/bin/pip install -r requirements.txt && .venv/bin/pip install -e .
.venv/bin/python -I -m ml.embed              # MobileNetV3 embeddings (CPU, ~10 min)
.venv/bin/python -I -m ml.train_pawpularity  # photo-appeal model + CV report
.venv/bin/python -I -m ml.train_adoption     # adoption-speed model + CV report
.venv/bin/python -I -m ml.export_onnx        # -> web/public/models (+ parity checks)
.venv/bin/python -I -m ml.features           # -> tests/fixtures (TS parity fixture)

cd web && npm install && npm test && npm run dev
```

## Competition rules we follow
- We never scrape or query the live PetFinder.my site. All data comes from the provided Kaggle datasets.
- Fundraising is purely digital. Payments are simulated (Stripe test mode in production).
- No secrets live in the repo or notebooks.
