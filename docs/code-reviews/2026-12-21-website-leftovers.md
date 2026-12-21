# Review record: website leftovers (ut-docs#6399, #7968, #7969)

Reviewer: independent subagent (Fable), read-only. Legal wording of the #6399 sentences: Legal role (AI review, not legal advice).

## A. Account deletion links (#6399)

- Legal: CHANGES. Sentences no longer imply everything kept is kept by law (terms acceptance is kept as evidence of the contract); app-privacy.mdx Version 1.3 · 2026-12-21, privacy.mdx `updated` bumped. Applied.
- Fable: no BLOCKING / SHOULD-FIX. NIT: plugin-pages test pinned to live SumUp manifest wording; made structural. Applied.
- TDD: "privacy/app-privacy links to the account deletion page" red on main (2 failed, element not found), green (legal-pages 33 passed).

## B. US market (#7968) and partners page (#7969), shipped dark

Fable: no BLOCKING. Verified dark in dist/: no en-us, no /en or /en-us route, no USD price, no partners page/route/sitemap/link.

| # | Severity | Finding | Fix |
|---|----------|---------|-----|
| 1 | SHOULD-FIX | Dark US/partners strings shipped in i18n-data.js for every locale. | scripts/lib/dark-keys.mjs: gen-locales leaves the dark keys out of i18n-data.js (and every fallback list) while each switch is off; 0 matches in site/ and dist/. |
| 2 | SHOULD-FIX | dark-launch spec could not see that leak. | Spec asserts none of the dark strings / partner email / website appear. |
| 3 | SHOULD-FIX | Wizard would offer "us" in every locale once a US price row exists. | A test fails when a US price row exists without en-us published (or the reverse); README requires both in the same PR. |
| - | NIT | Invented coverage figures in held en-us list entry; fileURLToPath; partner mailbox note; ON-build route/sitemap assertions. | Applied. |

Switches are documented in README "Shipped dark": US needs the owner to confirm prices and the /en redirect; partners needs ut-docs#6277 closed.

TDD (B): dark-launch 2 failed -> 9/9; us-market_test red at import and on a path with a space -> 11/11; partners-gate_test red at import -> 7/7. Gate: 52/52 non-Playwright CI steps; Playwright 1349 passed, 3 skipped (en-us, by design).
