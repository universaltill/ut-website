# 2026-12-01 — App privacy notice section 1: the shipped till check-in (ut-docs#7634)

Reviewer: claude-fable-5-2 (independent; draft Sonnet, legal pass Opus, Tester 25/25). Uncommitted tree; nothing committed or pushed by this review.
Pre-flight: review record: updated (this file). Legal record: updated (ut-docs `legal-reviews/2026-12-01-app-privacy-checkin-7634.md`, addendum s.9). ut-docs inventory and store forms: updated (ut-docs `code-reviews/2026-12-01-app-privacy-checkin-7634.md`). Other locales: n/a (`src/content/legal/` has en-gb only; English is the operative text). i18n keys, CSP, scripts: n/a (content and one spec only). In-app notice and `web/help/`: deferred → owner Q3 on ut-docs#7634. Code gap: deferred → ut-docs#7657.

**Hold: this change must NOT merge before the owner approves the text on ut-docs#7634 (Skill(legal) s.6). It is live legal text; the legal record's sign-off is pending.**

## Scope

- `src/content/legal/en-gb/app-privacy.mdx`: section 1 rewritten from "planned" to the shipped check-in (v0.36.2); `updated:` 2026-12-01; section 2 "also" removed.
- `tests/legal-pages.spec.js`: app-privacy assertions.

## Findings

| # | Severity | Finding | Resolution |
|---|---|---|---|
| R1 | High | Section 1 said "We never send your sales, customers, staff or items, or anything you type" right after the claimed-shop sentence. A claimed or paired shop's check-in, with no paid plan, carries **staff accounts** (user name, display name, role), roles, menu categories, option groups, kitchen stations, guest tables and recent warnings and errors (universal-till `internal/pages/cloudsync_wire.go` `DeviceExtra`, `configReportGate.add`; `cloud_user_directives.go` 337-363). False promise about staff personal data. | **Fixed**: the claimed-shop sentence lists these; "never" is cut to sales, customers and items (true: an unpaid POST gets 402 and no snapshot follows); the balance in "Legal basis" is scoped to shops not claimed, paired or paid. Spec asserts the new sentence and the absence of the old one. |
| R2 | Medium | Section 5 says staff accounts go to the cloud "only if your shop has a paid plan", as processor. After R1, section 1 says they also go for a claimed, unpaid shop, under legitimate interests. The two sections now disagree on basis and role, and section 1's balance does not argue for staff data. | **Open, owner** (legal Q5): decide the home (section 5 and DPA, or section 1) before approving. Recommended before publishing. |
| R3 | Low | "about once an hour while a paid plan has just started or ended": the watch runs for 90 days (`sync_gate.go` 176-182). | Fixed: "for up to 90 days after a paid plan starts or ends". |
| R4 | Low | "How long": the address sentences read as applying to every shop; the last address is cleared only for unclaimed, unpaid shops, the history after 90 days for all. | Fixed: scoped. |
| R5 | Low | The short version ("keeps your ... staff ... on your own device") and the in-app `checkin-notice-v2` ("never ... staff") keep the flat wording. | Accepted for this card (the short version adds "only in the cases below"); in-app text → owner Q3. |
| R6 | Low | `updated: 2026-12-01` beside "Version 1.0 (draft) · 2026-11-17". | Open, owner Q1. |
| R7 | Low | "The till does not register on its own until setup is finished ..." relies on the carve-out sentence for plugin and TSE registers; true as worded while #7657 is open. | Accepted. |

## Verification (by the Reviewer)

- Code read for the riskiest claims: register body, allow-list, start-up gate, stop switch scope, retention sweep, v0.36.2. Details in the ut-docs record.
- Labels match `en.json`: "Privacy", "Cloud record", "Send usage facts".
- `npx astro build` ok; `npx playwright test tests/legal-pages.spec.js` 25/25 before and after the fixes.
- Mutation: staff-accounts phrase removed from the mdx → the app-privacy test red (1 of 25); restored byte-exact from a copy, 25/25.
- `guard-compliance-claims.sh`, `guard-mail-addresses.sh`, `guard-claude-claims.sh` ok.

## Verdict

**APPROVE WITH HOLD**: the text is true to the code after R1, R3 and R4. Merge only after the owner's explicit OK on ut-docs#7634, with R2 (Q5) and Q1 answered.

## Deferred

- ut-docs#7657 (`EnsureRegistered` guards); when it ships, the plugin and TSE carve-out in "When" can go.
- Owner questions Q1-Q6 in the legal record.

## Update 2026-12-04 (ut-docs#7716, legal record 2026-12-04 s.10)

- C1: folded in the owner-approved s.6c text (2026-12-03): shop name, till name, city sent; new Why; 13-month deletion; Stopping; new section 1A. The false "we do not send your shop name" sentence is removed.
- C2: `/privacy` now redirects (301) to `/en-gb/legal/app-privacy/` (shipped tills print `universaltill.com/privacy`).
- C3 (default, owner #7634 Q1 pending): "Version 1.2 · 2026-12-04"; the DRAFT banner now says only that sections marked "not in the released apps yet" are not in force. Owner may change the version line.
- C4 (default, owner #7634 Q5 pending): the set-up data of a claimed or paired shop, staff accounts included, is processor data (section 5, DPA).
- C6 (receipt sentence, `checkin-notice-v4`) is deliberately not here: it ships with the till release that carries the screen. No anchors needed now.
