# Review: public site must not link private repos (branch fix/public-site-private-repo-links)

Combined Tester + Reviewer pass (neither Dev nor orchestrator), 2026-12-04. Part of ut-docs#7841.

## What shipped

- `pluginspage.footer` linked the PRIVATE `universaltill/ut-docs`; it now links the public
  `https://github.com/universaltill/universal-till/blob/main/docs/plugin_guidelines.md` in all 12 locales
  (`i18n/*.json`), `site/i18n-data.js` regenerated.
- `scripts/guard-private-repo-links.mjs` (allow-list of public repos) + `_test.mjs` (6 tests).
- CI job `check-private-repo-links` in `.github/workflows/ci.yml`.

## Verification (run independently)

- `guard-private-repo-links.mjs` ok; `--verify` ok (every allow-listed repo PUBLIC); `node --test` 6/6 pass.
- `gen-locales.mjs --check` up to date; `check-i18n-keys.js` OK; `guard-i18n-meta.mjs` OK.
- Planted `github.com/universaltill/ut-docs` in a temp copy of de-de.json: guard exits 1 with `i18n/de-de.json:282`. Also
  fails for http, www., `%2F`-encoded, `git@github.com:` ssh, double slash, mixed case, `universaltill.github.io/ut-docs`.
  Temp copy not removed by script (under `$TMPDIR`, outside the repo).
- Allow-list vs `gh repo list universaltill`: all 38 allowed repos are PUBLIC; no public repo is missing from the list.
  The 15 PRIVATE repos (ut-docs, ut-cloud, ut-infra, ut-my-shop, ut-admin-app, ut-partner-app, ut-ticket-bot,
  ut-metrics, uc-infra, bug-reports, 5 ut-plugin-channel-* ones) are all absent.
- Non-English strings (11) read against English: same meaning (building your own plugin, any plugin here is a
  reference, see the development guidelines for how a plugin is built and what its manifest holds); each has one
  well-formed `<a href="...">…</a>` with the identical URL; no stray quotes.
- Sweep of i18n/, site/, src/, data/, cms/: no other private-repo link. Remaining github.com URLs are ut-website,
  universal-till, login/oauth, api.github.com (CSP), and `src/lib/plugins.ts` templates (see F3).
- CI job mirrors the others (checkout@v7, setup-node@v7, node 26, run steps).

## Findings

- F1 (low, not fixed): `ci.yml:84` writes `node-version: 26` unquoted; every other job quotes `"26"`. Works, but
  inconsistent (YAML int vs string).
- F2 (low, not fixed): `guard-private-repo-links.mjs` main-block test `process.argv[1] === fileURLToPath(import.meta.url)`
  compares non-realpath strings. If the script is invoked through a symlinked path (e.g. macOS `/var` -> `/private/var`
  temp dir, found while testing) the guard silently exits 0 without scanning. CI is unaffected (plain checkout path);
  hardening: compare `fs.realpathSync` of both.
- F3 (info): `src/lib/plugins.ts:108,185-189` build links from `${ORG}/${p.repo}` at build time; the guard cannot see
  those. Plugin discovery is the public org listing, so private plugin repos should not appear; not verified here.
- F4 (info): the guard only matches `github.com`, `raw.githubusercontent.com`, `api.github.com/repos` and
  `universaltill.github.io`-style forms found by the tests; relative `/universaltill/...` text without a host is not a link.

No blocker. No real shop names or secrets in the diff.

Pre-flight: not walked beyond the checks above (static site change, no Go).
Visual surface: not looked at in a browser (one footer sentence, anchor markup checked by reading); RTL (ar, fa) strings
read only as text.

## Verdict

Approve. F1/F2 are optional follow-ups.
