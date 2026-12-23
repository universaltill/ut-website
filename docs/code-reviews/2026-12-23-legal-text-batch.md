# Review record: legal text batch of 2026-12-23

Cards: ut-docs#8317, #7634 (app privacy notice), #8418 and #8258 (fee wording), #8414 (net prices), #8415 (pilot wording). Legal record: ut-docs `legal-reviews/2026-12-23-legal-text-batch.md`. Accepted by Fable review on the owner's delegation, 2026-12-23. AI review, not legal advice.

## What changed

- `src/content/legal/en-gb/app-privacy.mdx`: Version 1.4 · 2026-12-23. Corrections N1-N8 of the counsel verdict of 2026-12-15. Three sentences of the live notice were false against the merchant: who sends the full set-up report, "never carries your ... items", and what the "Send usage facts" switch stops. The card says "v1.3"; 1.3 was taken on 2026-12-21, so this is 1.4.
- `i18n/en.json`, `site/index.html`, `site/pilot.html`, generated `site/i18n-data.js`:
  - `why.payments.d`: "We take no cut of your takings." and `faq.a5`: "Yes. We do not sit in your money flow: use any standalone card machine and any processor." Owner decision of 2026-12-23: no fee anywhere today, a region may get one later as a plugin service, so no "never".
  - `pricing.vat`: "All prices exclude VAT. Our plans are sold to businesses only." (net prices are for an offer to businesses).
  - `pilot.where.de`: "... which stays your legal till." (no assurance that the shop stays compliant).
- `i18n/de-de.json`, `tr-tr.json`, `fa-ir.json`, `zh-cn.json`: the old translation of `pilot.where.de` removed, so those pages show the English until a translation of the new text is approved.
- `i18n/en.meta.json`: the translator notes of the four keys rewritten; they still described the old promises.
- Subscription terms clause 3.4 is unchanged ("no fee on your card sales") and is now pinned by a test, with a check that the page names no platform fee.

## Tests

- `tests/legal-pages.spec.js`: the test used to assert the false sentence; it now asserts its absence and the new texts (written before the page text was final; red against the old page).
- `tests/home-copy.spec.js`: exact English of the fee, VAT and pilot keys; every locale shows the English for the legal-tier keys; the raw HTML carries none of the old sentences.
- `tests/pricing-page.spec.js`: the business-only sentence stands before the first price on the English and the German page.
- `tests/tour-page.spec.js`: the VAT line; the "only" claim check lets exactly that one sentence through.
- Full Playwright suite: 1354 passed, 3 skipped (before the review fixes); the four touched specs were run again after them. All CI guard scripts were run locally.

## Independent review

A separate Fable agent read the diff before the push. No High finding. Fixed before the push: the balancing-test sentence and the first Stopping sentence were wrong for a till the operator registered; the translator notes; the notices line said "which messages the till has shown" where the request carries a fingerprint; the fee test matched an English-only pattern. Left open, with reasons, in the ut-docs record: "never charged per till" and "free forever" are not card-fee promises and no decision covers them; the German pricing page shows the new sentence in English until a translation is approved.
