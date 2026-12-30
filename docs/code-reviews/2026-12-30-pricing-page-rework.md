# Review record: pricing page rework

Date: 2026-12-30. Scope: `/pricing` in every locale, plus three wordings on the home page, the tour page and in the setup guide. No price changed; prices still come from `data/plan-prices.json`.

## What changed

- **Cards:** equal height, buttons on one line. Each paid card names in bold what is new against the plan before it, taken from the table rows (`src/lib/planFeatures.ts`), so card and table cannot disagree.
- **Table "What each plan adds":** only rows where the plans differ, live ones first, one group per step up, then "Coming".
- **"Included in every plan":** a plain heading with the number of features and closed groups (native `<details>`; `site/pricing.js` opens them for printing).
- **One country per page:** German matters show on de-de only.

## Who approved the wording

The product owner approved these on 2026-12-30:

1. "Free for one main till, with as many connected tills as you like." replaces "never charged per till" (`pricing.lede`, `why.hardware.d`, tour page, held en-us). It follows ADR-0251 section 5.
2. Multi-location: "Several locations in one account, each with its own catalogue". The shared catalogue and shared reports are marked "Coming": the cloud does not serve them yet.
3. Pro names the own website and online ordering first, both marked "Coming".

## Legal check of 2026-12-30: the four must-fixes

AI review, not legal advice. All four are in the final text.

| Must-fix | Where |
|---|---|
| "Cloud archive of day-end reports", not "receipts and reports" | `pricing.t.archive` (table and cards), `wiz.o.needs.archive`, `wiz.r.archive` |
| Free plan "on one main till and as many connected tills as you like" | `free.body` |
| "Several locations in one account." | `wiz.r.multi` |
| "Paid plans can be bought online in the United Kingdom only for now. Elsewhere, contact us.", and the Merchant Terms link | `pricing.ukonly`, `pricing.legal.merchant`, on the German and eurozone pages |

The first draft had a row "Moving from your old till: We do it". It was removed: neither the live pricing page nor the live terms make that promise.

## Left as it is, on purpose

- The home page still says "On Pro, we move you over for you." (`switch.pro`, live before this change).
- Subscription Terms 3.4 and 10.1 (no fee per till) and the Merchant Terms ("on as many tills as you like") are unchanged. ADR-0251 asks for a terms update before a second recording till is limited to paid plans.
- No row for a second main till: the cloud accepts one main till per shop on every plan.

## Translations

Every new `pricing.*` key is `review: "legal"`, so other languages show English until a person approves a translation. Translations of claims the English no longer makes were removed here and in ut-translations (own pull request, merge it first, or `sync-locales` brings the old Arabic texts back).

## Tests

`tests/pricing-page.spec.js` and `tests/free-not-forever.spec.js` were adapted first. Final tree: 50 local steps of `ci.yml` pass, `npx playwright test` 1404 passed, 4 skipped. Screenshots at 1440 and 390 px in Chromium and WebKit: no sideways scrolling, buttons aligned.
