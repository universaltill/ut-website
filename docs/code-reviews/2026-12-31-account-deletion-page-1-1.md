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

## Legal read 12
Row 1 said "Deleted", which was not true: the login service keeps a history of a deleted account. Now in: the interim rows, the approved sentence about records of decisions made as publisher, partner or staff (the ID only; ut-cloud clears the one name they held), and the sentence in the privacy policy.

**To be read:** the row and the privacy sentence name more than read 12 does (picture, scrambled password, IP address and browser of sign-ins, what Google, Microsoft or Apple told us). The local proof found these in the history too. The line "Your Universal Till ID ... is deleted after the 30 days" got "except the login service's history of it (see the table)". The phone number stays in: a Microsoft account can bring one.

**For later, not used now.** Once the clean-up (ut-docs ADR-0297) is live and checked once in production, row 1 becomes this; the second row, the end of the line above and the sentence in the privacy policy go:

> | Your Universal Till ID: name, email address, phone number, sign-in details, two-step sign-in | Deleted. The login service's own history of the account is cleared within 7 days after that | After 30 days | We do not need it |

## Before publishing
1. ut-cloud and my. `feat/account-deletion-registration` are live.
2. `kept_shop_records_only_enabled` and `account_deletion_enabled` are on.
3. Set the version date and `updated` in both files to the day of publishing. Nothing else changes.
4. The Apple sentence is true with the sign-in on and off. It goes only when we revoke the token ourselves.
5. The runbook step for a person who cannot sign in (ut-cloud `docs/operations.md`, support step (f)) is in use. The 6 years for the Merchant Terms are true only with ut-cloud `feat/account-deletion-registration`.

6. The clean-up of the login service's history is live within 90 days after the first erasure, better within 30 days after the switch. Otherwise the second row is not true.

Proof: `tests/legal-pages.spec.js`, block "account deletion page". `scripts/guard-legal-notes.mjs` and the build pass.
