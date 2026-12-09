# Review — linked indexable pages must be in the sitemap (ut-docs#8027)

Date: 2026-12-09 · Lane: `lane:cloud-41` (routine `:41`) · Branch `fix/8027-sitemap-indexable-links`

## What the card claimed vs what was true

The card listed blog posts in ar/el/es/fr/it/ms/pt, non-English help topics
(e.g. `/de-de/help/card-readers/`) and `/xx/legal/*` / `/xx/language` as
"linked, indexable pages missing from the sitemap". Checked on a local build
of `main`: every one of them is an **English stand-in** whose canonical is its
`/en-gb/` original (ut-docs#3811, ADR-0177; marked `news.untranslated`,
`data-untranslated` or `data-legal-english`) or a `noindex` page (language
picker, `/en-gb/tour`). Listing them in `sitemap.xml` would be wrong (a
sitemap URL that canonicalises elsewhere). So no sitemap change; the gap was
that nothing **guaranteed** an indexable linked page is listed.

## What shipped

- `tests/internal-links.spec.js`: new test "every linked page that is its own
  canonical and not noindex is in sitemap.xml (ut-docs#8027)" — a 200 HTML
  target linked from a sitemap page that is its own canonical and not
  `noindex` (meta robots or `X-Robots-Tag`) must be in `sitemap.xml`; a linked
  HTML page with no canonical is reported too. The crawl is shared (memoised
  per worker) with the existing "links only to URLs that answer 200 directly"
  test, whose logic is unchanged.
- `README.md`: "Out of the sitemap on purpose (ut-docs#8027)" bullet — the
  decision record for AC(2).

## Phases

BA + Architect (Opus), Dev (Sonnet), Tester (Opus), Reviewer (Opus, ≠ author).

## Verification

- Tester: build 475 sitemap URLs; spec 13/13 (default workers, `--workers=1`,
  `--repeat-each=2`); full Playwright suite 1336 passed / 1 skipped. Mutations:
  dropping `/de-de/help/backups/` and `/de-de/blog/multiple-tills-one-shop/`
  from `sitemap.xml.ts` → new test fails naming both; a stand-in whose
  canonical points to en-gb without a marker → existing test fails; noindex
  page out of sitemap → not flagged; canonical removed → "has no canonical".
  Other CI guards (private-repo links, mail addresses, compliance claims, plan
  names, Claude claims, help, locale consistency, CSP) rc 0.
- Reviewer re-ran the TDD proof itself in a separate worktree: red with
  `/de-de/help/backups/` dropped, green after restore (13/13).

## Findings

| # | Severity | Finding | Outcome |
|---|---|---|---|
| 1 | minor | Shared crawl held every target's full HTML (~60 MB/worker) | fixed: keeps only canonical, markers, noindex |
| 2 | minor | Comment claimed one crawl for both tests; with `fullyParallel` each worker crawls once | fixed: comment corrected |
| 3 | nit | A failed crawl stays memoised | accepted: Playwright restarts the worker after a failure |
| 4 | nit | noindex regex expects `name=` before `content=` (reversed order → false flag, not a miss) | accepted: fails safe |
| 5 | nit | en-gb original of a stand-in is checked only if some sitemap page links it | accepted: true today |

Pre-flight: review record updated; README updated; help n/a (website test only); i18n n/a (no strings); ADR n/a (applies ADR-0211 §3.1 and #3811 as they stand); follow-up for the ut-cloud SEO Issues tab false positives deferred → epic #6884 checklist ("Follow-ups from #8027").

Verdict: **APPROVE**.
