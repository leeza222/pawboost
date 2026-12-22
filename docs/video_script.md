# Demo video script (target 2:45, hard limit 3:00)

**Setup before recording**
- Open https://leeza222.github.io/pawboost/ in Chrome. Use a clean profile, 1280×800 window, zoom 110%.
- Visit Photo Coach once beforehand so the 12 MB model is cached and nothing loads on camera.
- Have 4–5 photos of **one** pet ready in a folder: a mix of good and bad (dark, far away, blurry).
- Record the screen with OBS or the OS recorder, with a voice-over. No fancy editing: judges score clarity, not polish.

| Time | Screen | Say (roughly) |
|---|---|---|
| **0:00–0:15** | Home page | "Shelters already post thousands of pets online, but a lone 'Donate' button rarely converts. PawBoost turns the listing work rescuers already do into funding, with ML that runs entirely in the browser, so it costs a shelter close to nothing." |
| **0:15–0:25** | Click **Photo Coach** | "First, Photo Coach. It's a small paid feature that owners and rescuers actually want." |
| **0:25–0:50** | Upload the 4–5 photos and wait for the ranked grid | "I upload a few photos of one pet. A model trained on 9,912 PetFinder photos scores each one, here in the browser, with nothing uploaded. The best one gets the star. On held-out data it orders clearly better and worse photos correctly 78% of the time." |
| **0:50–1:10** | Scroll to **Your card**. Change the crop dropdown, type a pet name and shelter. | "It also tests crops of the best photo and builds a shareable adoption card." |
| **1:10–1:25** | Click **Unlock HD**, choose $3, **Pay (simulated)**, then **Download HD card** | "The free card is watermarked. Pay what you want unlocks the HD card, and in production that money goes straight to the shelter's own payment account. In this demo the payment is simulated." |
| **1:25–1:40** | Click **Sponsor a Pet**. Fill in: cat, 30 months, fee RM 50, 1 photo, a short description. | "Second, Sponsor a Pet. A shelter enters a profile, the same fields as a PetFinder listing." |
| **1:40–2:05** | Click **Predict and build ask**. Point at the days, the RM figure and the tips. | "A LightGBM model trained on about 15,000 past listings predicts the wait: about 94 days. That becomes a concrete ask, RM 468 of care. It also tests what-if edits: waiving the fee or adding photos should shorten the wait." |
| **2:05–2:20** | Click **Copy sponsor link** and paste it into a new tab to show the donor view | "One click gives a sponsor link. The profile lives inside the URL, so there's no server and no database. This is what a donor sees." |
| **2:20–2:35** | **Shelter view**, then **Load demo listings** | "For a whole shelter, upload a CSV and PawBoost ranks every animal by predicted wait. On held-out data, the top 20% of this list are real 100-plus-day stayers 58% of the time, against 28% at random." |
| **2:35–2:50** | **How it works** page | "Validation is grouped by rescuer to avoid leakage, and everything is in the attached Kaggle notebook. Hosting is static and inference runs on the user's device: about one dollar per thousand users, against an estimated 260 dollars raised." |
| **2:50–3:00** | Back to Home | "PawBoost: steady funding from everyday pet listings. Thanks!" |

**Checklist after recording:** under 3:00 · the audio is clear · upload to YouTube as *Unlisted* or *Public* · put the link in the writeup header and the media gallery.

**Media gallery** (`docs/media/`, not in git):
- `00_cover.png`: cover image
- `02_coach_ranked.png`, `03_coach_card.png`, `04_coach_checkout.png`: Photo Coach
- `05_sponsor_prediction.png`, `06_sponsor_donor_view.png`: Sponsor a Pet
- `07_shelter_priority.png`: Shelter view

Regenerate the screenshots with: `cd web && node e2e/screenshots.mjs https://leeza222.github.io/pawboost/ ../docs/media <photos…>`
