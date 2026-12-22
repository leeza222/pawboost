# PawBoost: turning every pet listing into steady funding, at close to zero cost

**Live demo:** https://leeza222.github.io/pawboost/ · **Code:** https://github.com/leeza222/pawboost · **Notebooks:** PawBoost – Adoption-speed model, PawBoost – Photo-appeal model (attached) · **Video:** ⟨YouTube link⟩

## 1. The problem
Shelters and individual rescuers already post pets online every day, but a lone "Donate Now" button rarely converts, and they have no time or budget for fundraising tools. PawBoost plugs into what rescuers *already do* (photograph and list animals) and turns those moments into two revenue streams. It runs entirely in the visitor's browser, so a shelter can operate it for close to nothing.

## 2. What it does
**📸 Photo Coach (premium feature).** A rescuer or owner uploads up to 10 photos of a pet. A model trained on PetFinder's 9,912 Pawpularity photos scores each one, ranks them, tests six crops of the best photo and renders a shareable adoption card. The free card is watermarked. **Pay what you want ($1/$3/$5) unlocks the HD, watermark-free version**, and that money goes to the shelter.

**🏠 Sponsor a Pet.** A shelter fills in a pet's profile (the same fields as a PetFinder listing). A model trained on 14,993 past listings predicts how long the pet will wait. That becomes a concrete ask ("~72 days ≈ RM 360 of food and care") and a **sponsor link** that carries the profile inside the URL, so no backend is needed. The page also re-scores "what-if" edits (more photos, a longer description, sterilisation) and shows which ones the model expects to shorten the wait.

**📋 Shelter view.** Upload a CSV of listings, and PawBoost ranks every animal by predicted wait and total cost of care, so sponsorship campaigns go to the pets that need them most.

## 3. Who pays, and how money reaches shelters
| Payer | Why they pay | Flow |
|---|---|---|
| Rescuers / owners | A better photo and card get a pet noticed (an impulse buy of $1–5) | Pay what you want, sent to the shelter's account |
| Pet lovers | A named pet and a concrete, time-bound need are far more persuasive than "donate" | One-off sponsorship of a pet's predicted stay |
| Local businesses (planned) | Brand goodwill: "Kopi Café sponsors Luna's stay" | Recurring sponsorship of long-stayers |

In production, each shelter connects **its own** payment account (for example a Stripe Payment Link or a Malaysian gateway). PawBoost never holds money, so payment fees come out of each donation rather than the shelter's budget. **Simulated in this demo:** checkout, the payment ledger and the business-sponsor hook. No real money moves.

## 4. Data and models
All training data is the provided PetFinder starter data. Nothing is scraped from or queried on the live PetFinder.my site.

**Shared image backbone.** ImageNet MobileNetV3-Large (960-d pooled features) is exported to ONNX and runs in the browser through onnxruntime-web.

**Photo appeal (Photo Coach).** A ridge regression on the embedding, with 5-fold stratified CV and alpha chosen by CV:

| Model | RMSE | Spearman | Pairs ordered correctly (true gap ≥ 40) |
|---|---|---|---|
| Predict mean | 20.59 | 0.00 | 49% |
| Ridge on the 12 hand-labelled metadata flags | 20.59 | 0.02 | 51% |
| **Ridge on MobileNetV3 embedding (shipped)** | **18.83** | **0.34** | **78.5%** |

Because Photo Coach *ranks* a user's own photos, pairwise ordering is the metric that matters to the product. Here the model orders clearly better and worse photos correctly about 4 times out of 5.

**Adoption speed (Sponsor a Pet).** LightGBM regression on 0–4 with QWK cut-points. **It uses only inputs a browser can produce**: the form fields, 24 description statistics and keyword flags, and a 32-d PCA of the first photo's embedding. The PCA is fitted on the *Pawpularity* photos, so it never sees adoption validation data.

Validation is designed to be honest:
- **GroupKFold by RescuerID.** A rescuer's pets never appear in both train and validation. Large rescuers post near-identical listings, and random folds would leak that.
- **Cross-fitted thresholds.** Each fold's QWK cut-points come from the *other* folds' out-of-fold scores.

| Model | QWK (± fold std) |
|---|---|
| Majority class | 0.000 |
| Logistic regression, same features | 0.341 (± 0.007) |
| LightGBM without photo | 0.372 (± 0.022) |
| **LightGBM + photo embedding (shipped)** | **0.400 (± 0.027)** |
| + Google NL sentiment and Vision labels (cannot run client-side) | 0.399–0.404 |

The paid-API Google features add nothing beyond fold noise, so **client-side inference costs no accuracy.**

**Product-level validation.** If a shelter sponsors the **top 20% of pets ranked by predicted wait, 58% of them really were 100+ day stayers, against a 28% base rate (2.1× lift)**. At the top 10% it is 66% (2.35×).

**Browser parity.** ONNX against PyTorch gives max |Δ| of 3e-5. LightGBM against ONNX gives 2e-6, including rows with no photo. A shared fixture checks that the TypeScript feature builder matches the Python one exactly, including Chinese text, emoji and the "No Name" handling. An end-to-end Playwright test drives the live site.

## 5. Error analysis and limitations
- **Photo appeal regresses to the mean.** Photos with true scores of 80+ are predicted around 48. Pawpularity labels are noisy (the best Kaggle models reached about 17 RMSE). The UI therefore treats differences under 3 points as ties.
- **Adoption speed is weakest where data is thin:** pets with 0 photos (QWK 0.15, n=341) and very young animals (≤3 months: 0.31). It is strongest for 1–3-year-olds (0.43) and paid-fee listings (0.44). Dogs (0.41) score above cats (0.36).
- **Day estimates are compressed.** Across all pets, predicted total care-days are 21% *below* the truth, so asks err on the conservative side. The model is used to *rank and price* asks, never to promise adoption dates.
- **Tips are associations, not causal effects**, and the app says so.
- The data is from Malaysia in 2018–2019, so drift is likely. The int8-quantised image model (3 MB) was tested and **rejected** because ranking correlation fell to 0.84.

## 6. Cost compared with funds raised (per 1,000 monthly active users)
| Item | Cost |
|---|---|
| Static hosting + CDN (GitHub/Cloudflare Pages) | $0 |
| Model download (12.6 MB once, then cached; WASM runtime 3.9 MB gzipped) | $0 on the free tier. About $0.20 even at paid CDN rates. |
| Inference (on the user's device) | $0 |
| Domain (optional) | about $1 |
| **Total** | **about $0–1.50** |

Expected funds use a conservative funnel (⚠︎ to be validated in a pilot):
- 600 users make a card, 5% of them unlock it, at an average of $2, giving **$60**.
- Sponsor pages convert 2% at an average of $10, giving **$200**.
- That is **about $260 raised for every ~$1 of running cost.** Even if conversion is 10× lower, it still raises about 25× its cost.

Cost-of-care assumptions are RM 8/day for a dog and RM 5/day for a cat (⚠︎ to be confirmed with shelter partners), and they are shown in the UI.

## 7. Abuse and bot safeguards
- No server and no secrets, so there's nothing to drain. Inference costs the operator nothing, which makes the demo bot-proof by design.
- The demo enforces a payment rate limit (20 per hour per browser) and amount bounds ($1–500).
- In production, Cloudflare Turnstile runs before checkout, and payment-provider fraud tools and server-side limits apply.
- Sponsor links contain only the public pet profile. Funds always go to the shelter's own account.

## 8. What's next
- Pilot with one shelter to measure real conversion and replace the funnel assumptions.
- Business-sponsor matching.
- A stronger image backbone (a CLIP-class model, if the download size stays reasonable).
- A PetFinder.my widget that embeds a pet's sponsor link.
