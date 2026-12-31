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

**For later, not used now.** Once the clean-up (ut-docs ADR-0297) is live and checked once in production, row 1 becomes this; the second row, the end of the line above and the sentence in the privacy policy go, and the sentence in the app privacy policy keeps only its half about backups. Words of read 13:

> | Your Universal Till ID: name, email address, phone number, sign-in details, two-step sign-in | Deleted. The login service's own history of the account is cleared within 7 days after that; only the account's number and the dates of changes stay, with no name or contact detail | After 30 days | We do not need it |

German draft of the new part: „… wird innerhalb von 7 Tagen danach geleert; es bleiben nur die Nummer des Kontos und die Zeitpunkte der Änderungen, ohne Namen und ohne Kontaktdaten“.

**To settle before this row is used:** "only the number and the dates" is not the whole list. The clean-up also keeps the kind of each change, yes/no values and counts, and the login service's own ids of sign-ins, apps and permissions. No name, email address, phone number, IP address or browser stays in the entries it reaches. Legal decides whether the words need "and the kind".

## Legal read 13
Its words are in: the Backups row, the two sentences in the privacy policy, and one sentence in the app privacy policy (now version 1.9). German drafts, not shown:

- Privacy policy: „Sicherungskopien können ihn bis zu 90 Tage länger enthalten. Rechtsgrundlage: unser berechtigtes Interesse, den Anmeldedienst zu betreiben, bis sein Verlauf geleert werden kann (Art. 6 Abs. 1 Buchst. f).“
- App privacy policy: „Nach der Löschung eines Kontos bewahrt unser Anmeldedienst dessen Verlauf (zum Beispiel Name, E-Mail-Adresse und Anmeldungen) bis zu 90 Tage auf, und Sicherungskopien können gelöschte Daten bis zu 90 Tage länger enthalten. Die Seite zur Kontolöschung nennt alles.“

**Google Play, Data safety form** (not opened; for whoever files it, with the labels the form shows then):
- A way to ask for deletion of data: **Yes**.
- People can create an account, and can ask for its deletion: **Yes**, with the link `https://www.universaltill.com/en-gb/legal/account-deletion/`.
- Do not claim that everything is deleted at once or within 90 days. If the form has a field for what is kept, use the sentence of the app privacy policy. If not, the page behind the link says it.
- File it only when this page and app privacy policy 1.9 are live.

## Before publishing
1. ut-cloud and my. `feat/account-deletion-registration` are live.
2. `kept_shop_records_only_enabled` and `account_deletion_enabled` are on.
3. Set the version date and `updated` in both files to the day of publishing. Nothing else changes.
4. The Apple sentence is true with the sign-in on and off. It goes only when we revoke the token ourselves.
5. The runbook step for a person who cannot sign in (ut-cloud `docs/operations.md`, support step (f)) is in use. The 6 years for the Merchant Terms are true only with ut-cloud `feat/account-deletion-registration`.

6. **Condition of the switch-on (legal read 13):** the clean-up of the login service's history is live before the first account falls due, day 30 after `account_deletion_enabled` goes on. If not, tell the company owner that day.
7. The Backups row, the privacy policy and the app privacy policy say 90 days. The files of our infrastructure do not prove that yet for the copy on our own equipment (ut-docs ADR-0297, Backups). Settle it first.
8. The app privacy policy gets the day of publishing as its date too.

Proof: `tests/legal-pages.spec.js`, block "account deletion page". `scripts/guard-legal-notes.mjs` and the build pass.
