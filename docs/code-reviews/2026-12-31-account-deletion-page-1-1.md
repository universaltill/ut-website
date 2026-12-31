# Account deletion page 1.1 and the privacy policy (ut-docs#6399)

**Date:** 2026-12-31. **Do not publish before the function is on**: until then the page describes something the reader cannot do.

- Words: the approved ones of the legal reads of 31 December, and the 14 rows of ut-cloud's `docs/account-deletion-table.md`. The website adds one row of its own (billing events).
- Privacy policy: acceptance of terms 6 years, invoices, kept shop records up to 10 years, the short record of a deletion.
- The in-app view is made from the same file.

## Legal read 10
Read as a whole and approved with changes, all built in: the row of the till addresses, "If you cannot sign in" and the Apple sentence.

Not taken over: its words for the acceptance of the Merchant Terms ("erased when the shop is erased"). The code now keeps that acceptance for 6 years after the shop ended and then clears it, so "kept for 6 years after the contract ends, then deleted" stays.

## Legal read 11
The 6 years for the Merchant Terms and the new end of its table row are approved. The sentence about the registration of a till has the day-one words, true with the dry run on and off. When `REGISTRATION_RETENTION_DRY_RUN` is `false`, the sentence of read 9 may come back.

`app-privacy.mdx` is not changed. It says that an unclaimed shop is deleted "within about 13 months"; that becomes true when `REGISTRATION_RETENTION_DRY_RUN` is `false`.

## Before publishing
1. ut-cloud and my. `feat/account-deletion-registration` are live.
2. `kept_shop_records_only_enabled` and `account_deletion_enabled` are on.
3. Set the version date and `updated` in both files to the day of publishing. Nothing else changes.
4. The Apple sentence is true with the sign-in on and off. It goes only when we revoke the token ourselves.
5. The runbook step for a person who cannot sign in (ut-cloud `docs/operations.md`, support step (f)) is in use. The 6 years for the Merchant Terms are true only with ut-cloud `feat/account-deletion-registration`.

Proof: `tests/legal-pages.spec.js`, block "account deletion page". `scripts/guard-legal-notes.mjs` and the build pass.
