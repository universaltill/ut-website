# The language update reuses its branch once main has it (ut-docs#6442)

**Shipped:** `sync-locales.yml` no longer refuses when the tip of
`sync-locales/auto` is a person's commit that `main` already contains.
PR #85 was merged on 2026-12-08 after a person's conflict merge and its branch
stayed behind, so the next real update failed (run 52751689087). The job now
asks GitHub how far the fetched commit is ahead of `main`; 0 means left over.
A person's unmerged commit is still refused.

**Review** (independent, another model than the author): approve.

| Severity | Finding | Result |
|---|---|---|
| nit | Compared by branch name, not by the fetched commit | fixed, the commit is compared |
| low | A squash-merged branch with a person's tip stays refused | accepted, the safe side; this repo merges with merge commits |
| low | Only the tip's author is checked (as before) | accepted, not changed here |

**Checked:** `actionlint` clean; the compare call returns 0 for the leftover
branch and more than 0 for an open branch; the reviewer simulated a failed call
(the step stops) and an empty answer (still refused).

**Not covered:** the job itself, run after the merge.

**Pre-flight:** walked; no user-facing text, no secret, no new permission.

**Verdict:** merge.
