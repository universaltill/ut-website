# Review record: download links when a release lacks a file (ut-docs#8981)

**Cause.** Till v0.46.3 was published before its Mac file existed (on purpose,
ut-docs#2917). `download-redirects.sh` dropped the link of a missing file, and
the hourly job compared only version numbers. It would have published the site
without a Mac link and then counted it as current after the file arrived.

**Change.**

- `download-redirects.sh` takes the earlier releases as a fourth argument and
  keeps a missing file's link on the newest version that has it. `latest.json`
  gains `versions`: the version each link really gives (null: none).
- `downloads-stale.sh` decides for the hourly job. It also says "deploy" when a
  link on an older version, or a dead one, can now give the newest file. While
  the file is still missing it says no, so the site is not published every hour.
- Both read one table, `scripts/lib/download-entries.sh`.
- The page shows "Version: ..." under a button whose file is older than the
  newest release, and on the main card. The new text is English until Weblate
  delivers the other languages.

**Tests, red first.** The two script tests and the workflow test failed before
the code. The page test was run against the old page with its own security hash:
"Version: 9.9.7" missing (the other two new page tests guard existing behaviour).

**Tried on the real releases** (2026-12-27, v0.46.3 without its Mac file): the
Mac link goes to 0.46.2, every other link to 0.46.3; the check answers deploy
now, not again right after it, and deploy once the Mac file is listed.

**Limits.** Drafts and pre-releases are never used. The last 30 releases are
searched. The hourly check job now checks out the repository (read only).

## Follow-up (review of PR 136)

- **M1 (medium).** The "older" file could come from a newer release that was
  taken back. Only versions below the newest release are used now, highest
  first, whatever the order of the list.
- **L1, L2.** The hourly check compares the file each link gives with the file
  it would give after a deploy. That covers an Android file that arrives later
  and a manifest that does not name its links.
- **L3.** Only files whose upload is complete count, in both jobs.
- **L4.** When GitHub does not answer the visitor's browser, the page still
  marks the older file, from `latest.json`.
- **L5.** The comment in `deploy.yml` now says when the deploy stops.

Tests red first, L4 against the page of PR 136 with its own security hash.
