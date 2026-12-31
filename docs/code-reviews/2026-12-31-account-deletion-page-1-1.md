# Account deletion page 1.1 and the privacy policy (ut-docs#6399)

**Date:** 2026-12-31. **Do not publish before the function is on**: until then the page describes something the reader cannot do.

- Words: the approved ones of the legal reads of 31 December, and the 13 rows of ut-cloud's `docs/account-deletion-table.md`. The website adds its own two rows (billing events, till addresses).
- Privacy policy: acceptance of terms 6 years, invoices, kept shop records up to 10 years, the short record of a deletion.
- The in-app view is made from the same file.

## Not read by legal as they stand here
- The "Why" cells of the website's own two rows ("So each payment is applied once", "To prevent fraud"): today's page and privacy policy say the same in other places.
- "After the data is erased we cannot give it back." is the sentence of version 1.0, kept.

## Before publishing
1. ut-cloud and my. `feat/account-deletion-registration` are live. The 13 months for a registration are true only with them.
2. `kept_shop_records_only_enabled` and `account_deletion_enabled` are on.
3. Set the version date and `updated` in both files to the day of publishing. Nothing else changes.
4. The sentence "We cannot do that for you yet" about Apple goes when Sign in with Apple is off or its token is revoked by us.

Proof: `tests/legal-pages.spec.js`, block "account deletion page". `scripts/guard-legal-notes.mjs` and the build pass.
