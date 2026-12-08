# Review and counsel record: "Our distributor in Germany" card on /contact (ut-docs#7250), ut-website PR #114

Date 2026-12-08. Part of ut-docs#7250 (stays open, tracked there). Follows `2026-11-28-partner-de-card-7250.md`.
Counsel and orchestrator: Fable 5.2 (`legal` and `reviewer` role skills). Independent pass, code and legal text: Opus 5.5, read-only, on the working tree vs origin/main.
AI review, not legal advice; residual risk accepted by the owner on #7250. Owner order 2026-12-08: counsel's approval counts as the owner's OK to publish this change.

## What changed since the draft
- Owner statement 2026-12-08 (binding): HAAFT-IT is our distributor in Germany, not only a partner, and looks after our German legal matters there.
- Heading: "Our distributor in Germany" / "Unser Distributor in Deutschland".
- The independence line ("cannot make contracts or commitments in our name") contradicted that role and is gone. Two lines replace it: `contact.partnerde.role` (what the distributor does, and that Germany is pilot-only) and `contact.partnerde.contract` (who the customer's contract is with). Key `contact.partnerde.indep` no longer exists.
- The proprietor's personal name is no longer on the card: business name, address, country and USt-IdNr. only.
- New paragraph in the privacy policy, "Distributors and partners we name on this website."
- origin/main merged in (one conflict, the generated `site/i18n-data.js`, regenerated). `scripts/guard-i18n-meta_test.mjs` legal count 119 -> 121.

## Facts the wording rests on
| Fact | Source |
|---|---|
| The service contract is between the business and Task Runner Technology Ltd; terms, plan and price list are the whole agreement | `src/content/legal/en-gb/merchant-terms.mdx` (intro, "The whole agreement") |
| Germany is not generally available: no fiscal certification, pilots run next to the shop's current till | `pilot.where.de` in `i18n/en.json`; owner 2026-10-26, 2026-11-17 |
| A TSE is a separate product, through us or the shop's own | `pricing.tse.*` (PR #115). The card says nothing about TSE |
| HAAFT-IT is a sole trader in Trier; VAT ID DE370378150 was valid in VIES | owner; earlier record |
| No signed distributor agreement and no written OK from the distributor are on file; the owner relays his details and his role | #7250 |

## Publish gates, closed by counsel
1. **VAT ID and full address: shown.** A distributor's business identity is customer-facing (a German shop must be able to identify who it orders installation or hardware from), the owner supplied both, and a German trader has to publish the same data on his own site (DDG section 5).
2. **Personal name: not shown.** Not needed to identify or reach the business (GDPR Art. 5(1)(c)); one line to restore if the distributor asks for it.
3. **Phone and email: not shown**, not supplied yet. Follow-up on #7250.
4. **Privacy paragraph: added** in this PR. Basis Art. 6(1)(f). It promises correction or removal "without undue delay", with no fixed day count we would have to track.
5. **Review tier:** `contact.partnerde.role` and `contact.partnerde.contract` are `review: "legal"`. README: anything that looks legal is `legal`; `contract` states the contracting party, `role` describes a regulatory role and carries the not-ready-for-fiscal-use statement, and a wrong machine translation of either ("legal representative", "certified") would be a misleading claim. Other locales show the English until a human approves. The heading and country line stay `standard`. German is counsel-drafted hand text in `de-de.json` (survives `sync-locales` while de-de is not human-reviewed; 7 other legal keys already do the same).
6. **The distributor's own written OK is not on file.** The owner relays his details and role, and publishing the business name, address and VAT ID is the owner's stated intent. Statute does not demand consent (Art. 6(1)(f)); the reply is still wanted as evidence. Follow-up on #7250.

## Findings of the independent pass
| Sev | Finding | Outcome |
|---|---|---|
| High | "handles sales ... for shops there" suggested Universal Till is on general sale in Germany (UWG section 5a) | Fixed: the role line now ends "not yet ready for fiscal use in Germany: shops there use it only as a pilot next to their current till" (en and de), asserted in the spec |
| Medium | "local contact for German requirements, such as the fiscal rules" read as an offer of tax or legal guidance to shops (StBerG, RDG) | Fixed: the line now says the distributor "looks after German regulatory matters for Universal Till", which is the owner's statement, not advice to shops. Denylist gained `steuerberat`, `rechtsberat`, "legal advice", "tax advice" |
| Medium | German "Distributor" usually means a wholesaler who resells; German text added "Ihr" and a second "vor Ort" | Fixed in part: body says "Distributor (Vertriebspartner)", duplicates removed. Heading keeps "Distributor", the owner's word; the contract line says who contracts with whom |
| Medium | Contract line did not say what governs the plan (apparent authority) | Fixed: "our terms and price list set what they include" / "was sie umfassen, regeln unsere Bedingungen und unsere Preisliste" |
| Medium | The personal name was still in the spec's denylist and in the old record | Fixed in the tree: the spec asserts the shape of the address block instead; the old record no longer spells it. It remains in the branch history (commit 8cfbcb7, pushed 2026-11-28): the repo rule forbids rebase and force-push, accepted |
| Medium | Distributor's written OK not on file | Accepted on the owner's order; gate 6 |
| Low | Denylist stems (`certif`, `approv`, `authori[sz]`, `zulass`, `lizen`) | Fixed |
| Low | Fallback test covered only `contract` | Fixed: `role` too |
| Low | A later Weblate string could replace the counsel German | Accepted; the de-de spec test would fail on that sync PR |

## Verification (local, 2026-12-08)
- Guards and unit tests: check-i18n-keys, guard-i18n-meta (562 keys, 121 legal) and its self-test, sync-locales, required-locales, gen-locales --check, brand assets, compliance-claims (+ self-test), plan names, plan prices, claude-claims, mail addresses (+ self-test), private-repo links, documented paths, swa config, security.txt, plugins, help, seo-inventory tests.
- Build: `astro build`, site/ pass-through byte check, postbuild, seo-inventory, generate-csp --check, check-locale-consistency, partner-privacy-gate, guard-help.
- Playwright: full suite after the final wording (result in the PR body).
- Rendered card read back from `dist/` for en-gb, de-de and fr-fr (fr-fr shows the two legal lines in English inside the fallback span).

Pre-flight: price n/a (no amount; "price list" names the existing one); capability claim: none, and the card states Germany is pilot-only; till behaviour n/a; new en.json keys: `en.meta.json` updated, German hand text in `de-de.json` only; help topic n/a (public marketing page); ADR n/a (follows the Germany-is-pilot-only wording already on main; the superseding ADR for the TSE decision is tracked on #7299); plugin n/a; privacy policy: updated in this PR; review record: this file.

## Verdict
Approved to merge and publish.

## Follow-ups (on #7250)
- Distributor's written OK to the exact entry, and his phone and email for the card.
- Art. 13/14 information to the distributor (message drafted 2026-11-28; update it to the distributor wording).
- A signed distributor agreement, including the commercial-agent question (HGB section 84, 89b) from `reference/country-partner-agreement-draft.md`.
- Enter the German strings in Weblate so they survive a later human-review flip of de-de.
