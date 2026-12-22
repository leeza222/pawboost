# Cost model: per 1,000 monthly active users (DRAFT, assumptions marked ⚠︎)

## Running costs
| Item | How | Monthly cost |
|---|---|---|
| Static hosting + CDN | Cloudflare Pages / GitHub Pages free tier (unlimited static requests on CF) | $0 |
| Model download | image.onnx ~20 MB fp32 (int8 ~6 MB) + adoption.onnx <1 MB, fetched once then cached | $0 on free tier. Even at paid CDN rates ($0.01/GB × 1,000 users × 21 MB ≈ $0.21) |
| Inference | Runs on the user's device (onnxruntime-web WASM) | $0 |
| Payments | Stripe / local gateway fees are taken from each donation, about 3% + fixed fee ⚠︎ | Paid from donations, not the shelter |
| Domain (optional) | | about $1/month |
| **Total** | | **about $0–1.50 per 1,000 users** |

## Expected funds (conservative funnel ⚠︎ to validate)
| Step | Assumption | Per 1,000 users |
|---|---|---|
| Photo Coach users who create a card | 60% | 600 |
| … who pay for the HD unlock | 5% at a $2 average | 30 × $2 = **$60** |
| Sponsor-page visitors who sponsor | 2% at a $10 average | 20 × $10 = **$200** |
| **Gross raised** | | **about $260** |

Cost-to-raise ratio: under 1%. Even if conversion is 10× lower than assumed, the tool still raises about 25× its running cost.

## Cost-of-care assumptions (used by the Sponsor page) ⚠︎
- RM 8/day per dog and RM 5/day per cat (food, litter and basic vet care, amortised). Confirm with SPCA Selangor or PetFinder.my figures.
- AdoptionSpeed class to days: 0 → 0.5, 1 → 4, 2 → 19, 3 → 60, 4 → 120 (the class covers "not adopted after 100 days", and 120 is a conservative cap).
- USD/MYR: 4.4.
