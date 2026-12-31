# Review record: app privacy notice 1.7, drafting notes removed

The live notice (1.5) carried internal notes such as "[Owner to confirm ...]". This version replaces them with final text.

**Status: draft. Not legally approved. Do not merge or deploy before the approval and before the two 12-month deletions below are live.**

- **Owner answers of 2026-12-31:** problem reports 12 months after closing; diagnostic events 7 days; marketplace server logs 14 days; plugin status reports 12 months after the last report; usage statistics section removed; Tap to Pay off in the first App Store version; storage in France; transfer wording as in the privacy policy. Sections 3 to 10 are now 2 to 9.
- **Corrected against the code:** voice notes are gone since till v0.36.9 (screen recording and a contact email are in the report); diagnostic mode sends allow-listed events, not log text; the permission list; what GitHub and Slack receive.
- **Must be live first (ut-cloud):** deletion of problem reports, with their files, 12 months after closing; deletion of plugin status reports 12 months after the last report.
- **Version number:** 1.6 is taken by the open branch `legal/dpa-v1-2`, so this is 1.7. Both change the check-in paragraph in section 1; the second to merge must keep both changes and "(section 4)".
- **New check:** `scripts/guard-legal-notes.mjs` runs in CI and at the start of `npm run build`. It failed on the 1.5 text and passes on this one. No other legal page had a note.
