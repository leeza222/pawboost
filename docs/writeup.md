# PawBoost: writeup skeleton (≤ 1,500 words)

> Fill in from artifacts/*.json once the models are final. Word budget is in brackets.

## 1. Problem (120)
A "Donate Now" button rarely converts. Shelters lack time and money for fundraising tooling.

## 2. What PawBoost does (200)
Photo Coach (paid feature), Sponsor-a-Pet (ML-priced asks), Shelter view (where to put sponsorship first). Screenshots go in the media gallery.

## 3. Who pays and how money reaches shelters (200)
- Pet owners and rescuers pay what they want for HD cards. Sponsors fund a specific pet's predicted stay.
- In production, funds go directly to the shelter's own Stripe or local gateway account. **Simulated in the demo:** the checkout and the ledger.
- Business sponsor hook (matching a pet's stay): simulated.

## 4. Data & models (350)
- Adoption speed: LightGBM on deployable features, GroupKFold by RescuerID, cross-fitted QWK thresholds. Table: majority vs logistic regression vs LightGBM vs no-image vs upper bound with Google NL/Vision.
- Photo appeal: MobileNetV3 embedding feeding ridge. Table: mean baseline vs metadata flags vs embedding. Ranking metrics (Spearman, pairwise accuracy).
- Browser parity: ONNX against Python outputs, plus the TS feature fixture.

## 5. Validation & error analysis (250)
By species, age, photo count and fee. Pawpularity extremes regress to the mean.

## 6. Cost vs funds per 1,000 users (150)
See docs/cost_model.md.

## 7. Abuse safeguards (100)
Turnstile, rate limits, no secrets in links, and payment-provider fraud tools.

## 8. Limitations & next steps (130)

Links: live demo · GitHub · Kaggle notebook · video (≤ 3 min)
