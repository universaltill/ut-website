# Review: German TSE as a separate price list (PR #115, branch docs/7299-own-tse-only)

Code review and legal read, 2026-12-08. Part of ut-docs#7299. Author model: Fable (wording, legal
read). Independent reviewer: Opus 5.5 subagent (read-only, different model). AI review, not legal
advice; residual risk is the owner's (ut-docs#7299).

## What shipped

- Merge of `origin/main` into the branch (merge commits only): conflict in
  `scripts/guard-i18n-meta_test.mjs` (legal-key count, now 119) and the generated
  `site/i18n-data.js` (regenerated).
- `data/plan-prices.json` and `data/plan-wizard-rules.json` re-copied from ut-docs `origin/main`
  (byte identical); `site/plan-prices.js`, `site/plan-wizard-rules.js` regenerated.
- Owner wording, 2026-12-08: in Germany the shop pays the plan price plus a TSE price, shown as
  two separate lists. The TSE is a hardware or a cloud TSE through us, or the shop's own
  supported TSE (then no TSE price from us). The site never says we sell no TSE, never puts a
  TSE in a plan price, never calls one free.
- `src/lib/pricing.ts`: the German panel gets a `section.price-tse` under the plan cards with
  three rows (`pricing.tse.hw`, `.cloud`, `.own`) and an "Ask us for TSE prices" mailto.
- `i18n/en.json` + `en.meta.json` (English only): `wiz.r.deowntse`, `wiz.n.detsemin`, `faq.a2`,
  `pricing.lede`, `pricing.tse.t`, `free.pay` reworded; four new `pricing.tse.*` keys.
- `scripts/gen-plan-prices.mjs`: enforces only "never bundled in a plan"; who sells the TSE is no
  longer a build failure.
- Specs: `pricing-page`, `wizard`, `wizard-rules`, `home-copy` follow the wording and add a
  "never said" check for the three forbidden statements.

## Facts (sources in ut-docs main unless noted)

| Fact | Source |
|---|---|
| No plan carries a TSE price | `reference/plan-prices.json` (`tse_per_main_till: null`, `bundled_in_plans: false`) |
| No customer price for any TSE product is recorded | `reference/plan-prices.json`, `reference/plan-prices.md` (no TSE price field); only a supplier's dealer and list prices exist, outside ut-docs |
| We are not a production dealer of a TSE supplier | ADR-0241 Decision 6 |
| Germany runs only for shops that opted in | ADR-0241 Decision 2; site `pilot.where.de` |
| The TSE duty is the shop's (the taxpayer's) | ADR-0241 context; §146a AO, KassenSichV (statute named, text not quoted: unverified here) |

## Legal read

- **No amount, no vendor name.** A price we have not set would be an invented price (UWG §5;
  UK Business Protection from Misleading Marketing Regulations 2008, unverified section). The
  rows say "price on request", which is allowed towards businesses (PAngV addresses consumers).
- **"Free" next to a mandatory German cost.** `wiz.n.detsemin` and `faq.a2` keep the sentence
  that the free app is not zero total cost in Germany; `free.pay` now says "our software".
- **Fiscal duty.** The note says the TSE is the shop's own duty and names the trigger (an
  electronic till), which is narrower and more accurate than the previous "every business".
- **No promise the product cannot keep.** The note says fiscal use in Germany is not generally
  available yet and to ask before relying on it; "one we support" says "ask us which" because
  no public list exists.

## Findings (independent review)

| # | Severity | Finding | Outcome |
|---|---|---|---|
| H1 | High | TSE offered without saying German fiscal use is not generally available; "one we support" pointed at no list | Fixed: sentence added to `wiz.n.detsemin` (wizard result and price box); "(ask us which)" |
| M1 | Medium | `free.pay` "If it runs in your shop, it costs nothing" contradicts a TSE device through us | Fixed: "Our software costs nothing when it runs in your shop." |
| M2 | Medium | ut-docs data still says `we_sell_or_resell_tse: false`; the public `site/plan-wizard-rules.js` carries "the shop buys its own fiscal device on every plan" (generated from ut-docs) | Not fixable here (generated, never hand-edited). Follow-up in ut-docs: ADR superseding the no-resale rule, price-file update, a TSE products price file. Noted on ut-docs#7299 |
| M3 | Medium | Merchant terms clause 2 describes the TSE as a third-party component "or on a paid plan where we include it" | Out of scope (live legal text needs its own review and owner sign-off). Noted on ut-docs#7299 |
| L1 | Low | Branch merged a stale main | Fixed: current `origin/main` merged again before push |
| L2 | Low | Heading said "price list" while rows say "price on request" | Fixed: "priced separately from the plans" |
| L3 | Low | `.price-tse-list` has no CSS | Accepted: default list padding is logical, RTL and long-locale safe |

## Verification

- i18n guards and their tests, plan-name, plan-price, compliance-claim, mail-address,
  Claude-claim, private-repo-link and documented-path guards, generator `--check`s: pass.
- `astro build`, `postbuild`, `seo-inventory`, CSP check, locale consistency, help guard: pass.
- Full Playwright (chromium) on the final tree: 1308 passed, 1 skipped, 0 failed.
- Not done: a revert-and-fail run of the wording specs (they assert the exact new sentences).

Pre-flight: identity checked before each commit; English + meta only (ADR-0160); no closing verb
on #7299; merge commit only, no rebase, no force-push.

## Missing prices (owner)

Customer price of the hardware TSE, of the card reader if sold with it, of the cloud TSE (per
year), and of any cash box / cloud cash box product. None is in ut-docs main; the rows show
"price on request" until a ut-docs price file records them.

## Verdict

Approve with the fixes above. Deferred: M2, M3.
