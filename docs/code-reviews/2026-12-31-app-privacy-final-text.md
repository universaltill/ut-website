# Review record: app privacy notice 1.7, drafting notes removed

The live notice (1.5) carried internal notes such as "[Owner to confirm ...]". This version replaces them with final text.

**Status: legal read done, see the addition below. Not published.**

- **Owner answers of 2026-12-31:** problem reports 12 months after closing; diagnostic events 7 days; marketplace server logs 14 days; plugin status reports 12 months after the last report; usage statistics section removed; Tap to Pay off in the first App Store version; storage in France; transfer wording as in the privacy policy. Sections 3 to 10 are now 2 to 9.
- **Corrected against the code:** voice notes are gone since till v0.36.9 (screen recording and a contact email are in the report); diagnostic mode sends allow-listed events, not log text; the permission list; what GitHub and Slack receive.
- **Must be live first (ut-cloud):** deletion of problem reports, with their files, 12 months after closing; deletion of plugin status reports 12 months after the last report.
- **Version number:** 1.6 is taken by the open branch `legal/dpa-v1-2`, so this is 1.7. Both change the check-in paragraph in section 1; the second to merge must keep both changes and "(section 4)".
- **New check:** `scripts/guard-legal-notes.mjs` runs in CI and at the start of `npm run build`. It failed on the 1.5 text and passes on this one. No other legal page had a note.

## Addition, same day: legal read applied (interim 1.7)

The legal read of 2026-12-31 (company legal record, `app-privacy-2026-12-31`) approved the text once its items 1 to 9 are in. They are in, for this page, the website privacy policy and the account deletion page (name only). This supersedes the status and the "must be live first" lines above.

- **1.7 is an interim text.** The cloud does not yet delete closed problem reports or plugin status reports by age, and prunes diagnostic events only when a till uploads or starts a session. So 1.7, and the matching lines of the privacy policy, say "for no longer than 12 months" and describe the diagnostic clean-up as it is. The final sentences are 1.8 on branch `legal/app-privacy-final`; publish them once the deletions are live and switched on.
- **Where the code or a provider's own page differs from the legal text, the page follows the fact:**
  - address search: it is a search box, not a "Find address" button; a till with "Send usage facts" off does not ask our cloud; our cloud passes the text to Photon; the till also asks the public services when our cloud has no answer; Photon gets the map position of a postcode;
  - language list: asked for when Settings opens, not only the list;
  - connecting a till also sends the shop's code, the language and the acceptance of the terms;
  - the GitHub entry also says where staff find the report; the audit log also notes when staff looked at or exported diagnostic events;
  - GitHub and Slack are not in the "data processing terms" sentence: GitHub's data protection agreement is part of its Customer Agreement, which an organisation must accept, and Slack's addendum must be signed. Neither is on record. Add the names back once done.
- **Before 1.7 is published:** the interim conditions of the legal record (production has no record past 12 months; the old GitHub entries and voice notes are cleaned; a date for the deletions).

## Condition met on the day of publication (31 December 2026)

- **Old work-list entries:** all seven were checked. Five came from our own test shop; one is our own smoke test and one an operations alert, neither with shop data. By the second legal read no extra sentence is needed in that case. Deleting the five is asked of the owner and follows.
- **12 months:** storage of problem reports and plugin status rows began in July 2026, so no record can be older than 12 months.
- **Data Privacy Framework:** GitHub and Salesforce (Slack) were active, including the UK Extension, on 31 December 2026.
