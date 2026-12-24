# Review record: report library terms v1.0 published (ut-docs#5385)

Date: 2026-12-24. Text: written by the `legal` role (`report-library-terms-v1.0`, effective 2026-12-24); this change publishes it unchanged and wires it in the same way as the marketplace pages (ut-docs#6400). AI review, not legal advice.

## What changed

- `src/content/legal/en-gb/report-library-terms.mdx`: the new page, as the Legal role wrote it. Not reworded. The committed text is the final one, after the Legal role's edits following its independent legal pass (clauses 1.2, 1.3, 1.4, 2.2, 3.2, 4.2-4.5, 5, 6.2, 8.2). The gate below was run again on that text. Frontmatter has the same three fields as its siblings (`title`, `summary`, `updated`); every internal link points at an existing English legal page (impressum, merchant-terms, marketplace-terms, marketplace-content-guidelines, privacy).
- `site/staticwebapp.config.json`: one 301, `/legal/report-library-terms` to `/en-gb/legal/report-library-terms/`, next to the two marketplace redirects. `node scripts/gen-locales.mjs --check` stays clean (non-locale routes are kept as written).
- `tests/legal-pages.spec.js`: three tests, mirroring the marketplace ones.

Nothing else names the marketplace slugs: the page itself, the in-app view (`/en-gb/app/legal/...`), the other locales' English fallback, `sitemap.xml` and `llms.txt` all come from the `legal` collection (`src/lib/legalPages.ts`). The built site has the page in all 12 locales, one en-gb `sitemap.xml` entry and one `llms.txt` line. No footer link, like the marketplace pages.

## Tests (red, then green)

- "report library terms are published, in force, with no draft marker": h1, version and effective date, the section headings, governing law, the support address, the five internal links, and the same no-draft/no-bracket checks as the marketplace test.
- "report library terms have a chrome-less in-app view and an English fallback in other locales": `/en-gb/app/legal/report-library-terms/` has no site navigation; `/de-de/legal/report-library-terms/` shows the English text with the "English is binding" note and canonicalises to en-gb.
- "the unprefixed report library terms path redirects to the English page": the 301 in the SWA config.

Red: with the `.mdx` moved out and before the route was added, all three failed ("Page not found" h1; `.nav-actions` count 1; route `undefined`). Green: all three pass with the page and the route.

## Gate

Every `run:` step of `.github/workflows/ci.yml` was run locally (51 steps: i18n, wording, brand, plan, mail, competitor, private-link and documented-path guards with their tests, SWA config and security.txt checks, `astro build`, the site/ pass-through check, postbuild, SEO inventory, IndexNow key, CSP, locale consistency, help guard): all pass. Full Playwright suite on the final text: 1361 passed, 3 skipped (two US-market tests until US billing is live, and the en-gb row of a per-locale fallback test; conditional skips written into those specs, unrelated to this change). Run on port 4187 with a copy of `playwright.config.js`, because port 4173 was held by another worktree's preview server.

## Independent review

A separate Fable agent reviewed the diff read-only, without the Dev's verdict. No High or Medium findings. It checked every place the marketplace slugs appear, that the 301 survives `gen-locales` (only locale-prefixed routes are generated), the SWA config size (13,740 bytes of 20 KB), and that the tests fail without the page or the route. Lows: (1) the `.mdx` was untracked: it is in this commit; (2) the test left out the section 7 heading: added, and `tests/legal-pages.spec.js` run again (40 passed); (3) the hard-coded effective date and the draft/bracket patterns will need updating on a new version: kept, the same as the marketplace test.
