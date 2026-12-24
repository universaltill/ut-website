# Review record: "free", not "free forever" (ut-docs#8732)

Card: ut-docs#8732. Owner decision 2026-12-24: the website says "free" instead of "free forever" everywhere, in every locale; "never charged per till" stays. Follow-up of the legal text batch of 2026-12-23 (`docs/code-reviews/2026-12-23-legal-text-batch.md`, which left "free forever" open). Legal record: ut-docs `legal-reviews/2026-12-24-free-not-forever-8732.md`. Approved by AI legal reviewer on the owner's delegation 2026-12-24, ut-docs#8732. AI review, not legal advice.

## What changed

| Key / file | Before | After |
|---|---|---|
| `cta.lede` (`i18n/en.json`) | Free forever for a single till. Download it today. | Free for a single till. Download it today. |
| `faq.a2` (`i18n/en.json`, static fallback in `site/index.html`) | Yes. The till itself is free forever on your own hardware: ... | Yes. The till itself is free on your own hardware: ... (rest unchanged) |
| `faq.a2` (`i18n/held/en-us.json`, not live) | same, US spelling | same change |
| `pluginspage.desc` | ... free to download and install from GitHub, forever — Universal Till may also offer ... | ... free to download and install from GitHub. Universal Till may also offer ... |
| `pluginspage.intro` | ... no payment required, and that's not changing for any of these. The marketplace ... | ... no payment required. The marketplace ... |
| `i18n/en.meta.json` | translator notes of `cta.lede`, `faq.a2`, `pluginspage.desc`, `pluginspage.intro`, `pluginspage.free` described the "forever" promise | they now ask for "free" with no time promise |
| `site/i18n-data.js` | | regenerated with `node scripts/gen-locales.mjs` (never hand-edited) |

"Never charged per till" is unchanged in `why.hardware.d`, `pricing.lede`, `site/pricing.html` and `tour.astro`, and is pinned by the new test.

`cta.lede` keeps "for a single till": ADR-0251 section 5 (Accepted) makes the free plan one recording till plus satellites. No page renders the `cta.*` keys today; they still reach Weblate.

`scripts/guard-i18n-meta.mjs` `LEGAL_TEXT` still contains `\bfree forever\b`. It is harmless: `\bfree\b` in the same pattern already marks every "free" text as legal tier.

## Non-English locales

All five keys are `review: "legal"`. No `i18n/<locale>.json` and no ut-translations `published/website/*.json` carries them, so every locale renders the English (per-key fallback). README "English source for Weblate": a legal key publishes only a human-reviewed translation, until then the English shows. ut-translations README "Published locales": a `legal` key needs a `human_reviewers` approval on the current English, and a unit whose English changed is omitted as `stale_source`. So no old Weblate draft that says "forever" can be published. ut-translations needs no change: its `website/en.json` is the sync job's copy of this repo's English ("re-run the sync, never hand-edit English here"); the sync picks up this change after the merge.

## Tests (TDD)

`tests/free-not-forever.spec.js`, written first and seen failing:

- red 1 (before any wording change): `Error: en-gb cta.lede ... Received string: "Free forever for a single till. Download it today."`, plus `site/index.html` `... free forever on your own hardwar` and the exact-text test (4 failed, 1 passed);
- red 2 (after the legal pass widened the pattern): `Error: en-gb pluginspage.intro ... "that's not changing for any of these"` (4 failed, 1 passed);
- green: 5 passed.

The spec bans "forever" and "for life" phrases in English, German, French, Spanish, Italian, Portuguese, Turkish, Malay, Chinese, Persian, Arabic and Greek, plus "not changing" and "always free" phrases. It checks every published-locale dictionary, every string file under `i18n/` (held ones included), every `site/*.html`, the generated `site/i18n-data.js`, the Astro pages, the layout and the templates. Long-form content (blog, help, legal) is checked only for a "free ... forever" sentence, because there "forever" can mean something else. The spec also pins the new English and "never charged per till".

## Gate (run locally, all green)

Run on the final tree: all 52 locally runnable steps of `ci.yml` passed, and `npx playwright test` gave 1362 passed, 3 skipped. That covers every step of `ci.yml` (check-i18n, brand assets, compliance and wording guards, mail addresses, private repo links, documented paths, SWA config and security.txt, translate-posts, the build job with the publicDir byte check, postbuild, SEO inventory, CSP, locale consistency, fixture builds, partner gates, help guard) and `npx playwright test`.

## Independent review

A separate Fable agent did the legal pass on the diff, with the facts and the statute map. It found no High finding. Fixed: `pluginspage.intro` still made the same time promise in other words ("that's not changing"), so it was removed; the test pattern now covers "always free" and "not changing" phrases too. Left open with reasons (ut-docs record, findings 5 to 7): "Unlimited tills" and "as many tills as you like" contradict ADR-0251, but that copy waits for owner sign-off; the merchant and subscription terms still say the free plan stays free; the universal-till README and LICENSE preamble still say "free forever". None of these is this site's English source for this card. The orchestrator's independent code reviewer runs before the push.
