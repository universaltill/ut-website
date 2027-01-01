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

**For later, not used now.** Once the clean-up (ut-docs ADR-0297) is live and checked once in production, row 1 becomes this; the second row, the end of the line above and the sentence in the privacy policy go, and the sentence in the app privacy policy keeps only its half about backups. Words of read 13, first addition (they replace those of its part 8):

> | Your Universal Till ID: name, email address, phone number, sign-in details, two-step sign-in | Deleted. The login service's own history of the account is cleared within 7 days after that. Only technical entries stay: the account's number and the kind and date of each change, with no name, contact detail, IP address or browser | After 30 days | We do not need it |

German draft of the new part: „… wird innerhalb von 7 Tagen danach geleert. Es bleiben nur technische Einträge: die Nummer des Kontos sowie Art und Zeitpunkt jeder Änderung, ohne Namen, Kontaktdaten, IP-Adresse oder Browser“.

"Technical entries" also covers yes/no values, counts and the login service's own ids. Legal approved the row on the condition that none of them can be read as a name, contact detail, address or browser.

## Legal read 13
Its words are in: the Backups row, the two sentences in the privacy policy, and one sentence in the app privacy policy (now version 1.9). German drafts, not shown:

- Privacy policy: „Sicherungskopien können ihn bis zu 90 Tage länger enthalten. Rechtsgrundlage: unser berechtigtes Interesse, den Anmeldedienst zu betreiben, bis sein Verlauf geleert werden kann (Art. 6 Abs. 1 Buchst. f).“
- App privacy policy: „Nach der Löschung eines Kontos bewahrt unser Anmeldedienst dessen Verlauf (zum Beispiel Name, E-Mail-Adresse und Anmeldungen) bis zu 90 Tage auf, und Sicherungskopien können gelöschte Daten bis zu 90 Tage länger enthalten. Die Seite zur Kontolöschung nennt alles.“

**Second addition:** the history row and the privacy policy also name the language and the encrypted secret of the two-step sign-in. The sentence in the app privacy policy stays, since it says "for example". German draft of the list in the privacy policy: „(Name, E-Mail-Adresse, Telefonnummer, Benutzername, Sprache, Bild, Passwort in nicht lesbarer Form, der verschlüsselte Schlüssel Ihrer zweistufigen Anmeldung, IP-Adresse und Browser Ihrer Anmeldungen und was Google, Microsoft oder Apple uns über Sie mitgeteilt haben)“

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

6. **Condition of the switch-on (legal read 13):** the clean-up of the login service's history is live before the first account falls due, day 25 after `account_deletion_enabled` goes on. If not, tell the company owner that day.
7. **Also before the first account falls due** (day 25, or earlier with "erase sooner"), since the Backups row, the privacy policy and the app privacy policy say 90 days: the copy of the dumps on our own equipment keeps at most 80 days, and the old login database from before 25 October 2026 is confirmed gone, with the date and who checked (ut-docs ADR-0297, Backups). It does not hold back the publishing. If either is not done on that day, tell the company owner that day.
8. The app privacy policy gets the day of publishing as its date too.

**Independent review** (31 December, last read at `3e4e263da`): may be merged; publish only under the conditions above. The table is the same as in ut-cloud and my., with one extra row here. The reviewer ran the legal guard, not the build and its browser tests.

Proof: `tests/legal-pages.spec.js`, block "account deletion page". `scripts/guard-legal-notes.mjs` and the build pass.

## 1 January 2027: 25 days instead of 30

The owner decided that the undo time of a deleted shop or account is 25 days. Every "30 days" on this page was that undo time, so all of them are now "25 days" (number only, no other word). Legal asked for this in Addendum 2 of its read of 31 December 2026 ("the same 25-day window as deleting a shop yourself").

- **Publish only when the ut-cloud version with 25 days is live.** Before that the page would name a shorter time than my. does.
- Legal read 14 (1 January 2027) read the page as a whole: **approved as it stands**.
- `privacy.mdx` with 25 days, page 1.0.1 and app privacy 1.9 go out first, on branch `legal/release-day-0101`, which is merged here. This branch then brings page 1.1 and **app privacy 1.10**, with a day of its own. Fill in: `node scripts/fill-legal-days.mjs <25-day release> <GitHub change live> <this page goes out>`; the build fails until then. When main is merged here again, keep the lines of this branch where both changed and give the first two days as they went out.
- `report-library-terms.mdx` clause 4.2 still names 30 days; version 1.1 needs the owner's yes.
- **The page that is live now (1.0) names 30 days twice** ("erased 30 days later ... the same 30-day window" and the table row). From the cloud release until this page is published that is untrue for new deletions.
