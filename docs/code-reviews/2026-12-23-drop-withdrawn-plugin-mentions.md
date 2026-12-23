# Review record: mentions of a withdrawn plugin removed

Date: 2026-12-23. Owner order: the staff-records plugin of epic ut-docs#3691 is dropped and every mention goes.
Dev: Fable 5.2. Reviewer: Opus 5.5 (independent, read-only): approve.

- `tests/tour-page.spec.js`: its name leaves the forbidden-words list (accepted: the list no longer catches a claim for it; the feature does not exist and no page names it).
- `scripts/guard-private-repo-links.mjs`: the deleted repo leaves the public allow-list.
- One sentence in the 2026-12-02 tour-page record.

Checked: the source tree and the live pages `/en-gb/`, `/en-gb/tour`, `/en-gb/pricing`, `/de-de/` carry no claim for it. Guard and its test pass locally; the Playwright suite runs in CI.
