# Legal review and publication: marketplace publisher terms v1.0 + content guidelines v1.0 (ut-docs#6400, PR #102)

Date: 2026-12-08. Drafter and counsel stand-in: the `legal` role (Fable). Independent reviewer: a different model (Opus), read-only, given the scope and a checklist, not the drafter's verdict. No lawyer (#4668). **AI review, not legal advice; residual risk accepted by the owner on #6400** (owner order 2026-12-08, relayed by the session orchestrator: Fable's approval counts as the owner's approval for this publish gate, and Fable settles the open wording).

## 1. Scope

`src/content/legal/en-gb/marketplace-terms.mdx`, `marketplace-content-guidelines.mdx` (both v1.0, effective 2026-12-08), one new bullet in `privacy.mdx` (listing reports), two 301 routes, tests. Supersedes the v0.1 drafts and the first verdict of this date (CHANGES NEEDED, PR comment): draft banner, the 6.1 placeholder, every bracket and both public "open questions" lists are gone. Markets: UK first, DE next.

## 2. Facts

| # | Fact | Source |
|---|---|---|
| F1 | No self-service publisher sign-up and no acceptance record in the product; publishers are approved by hand | ut-cloud ent schema (no publisher entity) |
| F2 | Every release is staff-reviewed before it can be installed; badges Official / Verified / Unverified | ut-cloud `internal/catalog/trust.go`; ADR-0183 |
| F3 | A revoked release is refused at install; an installed copy is not re-verified | ADR-0165; universal-till `internal/plugins/importer.go` |
| F4 | Report row: listing, reason (closed list), text, optional email, date; no IP in the row; service logs 14 days; staff reader exists (#6635); retention sweep not on in production | ut-docs `legal-reviews/2026-11-30-store-clauses-7483.md`; ut-cloud `internal/listingreports/` |
| F5 | The report link exists only on the cloud storefront page, not on the website plugin pages or in the till | reviewer check V1 |
| F6 | No paid listing can be bought; no payout to publishers | merchant terms 16; ADR-0197 |
| F7 | AI: the shop's own provider and key; no Universal Till paid AI account | ADR-0126 |

## 3. Statute and policy map (primary pages fetched 2026-12-08)

| Duty | Source | Result |
|---|---|---|
| Storefront: publish publisher terms + content guidelines, report means, review and enforce, no higher-rated content for minors | Microsoft Store Policies v7.20, 11.13 (learn.microsoft.com) | terms + guidelines published; report by link or email; 3.1, 5.3; guidelines age-rating rule |
| Written standard terms B2B: exclusions only if reasonable; caps judged on resources and insurance; burden on us | UCTA 1977 s.3, s.11(1), (4), (5) (legislation.gov.uk) | 8.3 cap GBP 250 or 12 months paid, reason stated; 8.1 carve-outs |
| Death or personal injury by negligence cannot be excluded | UCTA 1977 s.2(1) | 8.1 |
| Terms must be storable and reproducible | E-Commerce Regs 2002 reg 9(3), in force | 2.2 (emailed link, page can be saved) |
| Hosting: act expeditiously on knowledge | E-Commerce Regs 2002 reg 19, in force | 5.2 hide at once |
| P2B rules | Reg (EU) 2019/1150 as retained, Art. 1(2), 2(1)-(2): business users who offer to consumers | not applicable: listings are offered to shops; an appeal route is given anyway |
| Third-party rights | Contracts (Rights of Third Parties) Act 1999 s.1 | 10.3 |
| Information to the reporter at collection | UK GDPR Art. 13(1), (2) | guidelines "Your details when you report"; privacy policy bullet |
| EU, when DE opens: confirm receipt and notify decision without undue delay; statement of reasons with redress | DSA (Reg. 2022/2065) Art. 16(4)-(6), 17 (publications.europa.eu) | 5.2, 5.4 |
| EU: internal complaint system (6 months) and trader traceability | DSA Art. 20, 30; excluded for micro and small enterprises by Art. 19, 29 | not required; 30-day appeal kept |
| DE standard terms control in B2B | BGB §307, §310(1) (gesetze-im-internet.de) | 8.1 gross negligence and wilful misconduct carved out; 8.4 fault-based |

## 4. Comparators (fetched 2026-12-08)

| Topic | Shopify Partner Program Agreement (27 Feb 2026) | Square Developer Terms (UK) | Ours | Decision |
|---|---|---|---|---|
| Acceptance | click "I agree" or use | must accept to access tools | confirm by email reply, email is the record (2.1, 2.2) | adapt: no sign-up flow exists |
| Liability cap | fees paid in 6 months (8.1) | GBP 500, tools are free (9.3) | greater of 12 months paid or GBP 250, reason stated | adapt: matches merchant terms 18.4 |
| Indemnity by publisher | broad, fault-free (8.2) | broad (10) | only where the listing breaks the law, infringes rights or the publisher broke the terms; not for what we caused | reject theirs as too wide |
| Law and forum | Ontario, exclusive | England and Wales, LCIA arbitration | England and Wales courts, mandatory local law kept | adopt courts, reject arbitration |
| Changes | effective on posting | on posting, "reasonable" notice | 30 days' notice for a change not in the publisher's favour | keep ours |
| Removal and appeal | without notice or recourse | suspension, no appeal | reasons given, 30-day appeal | keep ours |
| Licence over publisher content | worldwide, sub-licensable, promotional | perpetual, irrevocable | host, show, scan, sign, make available; no other advertising without asking | keep ours |

## 5. Decisions taken on the open points

1. **Liability cap:** the greater of sums paid to the publisher in the previous 12 months or GBP 250, mutual exclusion of indirect loss, carve-outs as merchant terms 18.1.
2. **Individuals may publish** in their own name, only when acting for a business, trade or profession.
3. **Report targets:** confirm within 5 working days, decide within 30 days, as aims (wording reviewed on #7483).
4. **Appeals:** 30 days from the notice, we look again and reply with reasons, aim 30 days; no promise of a separate reviewer; reporters may ask too.
5. Publishers may charge a shop directly if the listing says so before install (4.3). No retention number for reports until the sweep runs in production. Sanctions section removed, not drafted: clause 3.2 already binds the publisher to the law that applies.

## 6. Independent review (Opus) and outcome

First verdict CHANGES NEEDED: 2 High, 9 Medium, 12 Low. All High and Medium fixed with the reviewer's wording unless noted:

- H1 report link promised on every listing page but present only on the cloud storefront: **fixed**, link at cloud.universaltill.com or email.
- H2 acceptance rested on a process that does not exist: **fixed**, email confirmation is the acceptance and the record; 2.3 for listings already there.
- M1 liability carve-outs: **fixed**. M2 indemnity narrowed to fault: **fixed**.
- M3 payment rule read as a ban on payment plugins: **fixed** (4.2, 4.3, guidelines bullet).
- M4 AI paragraph misstated ADR-0126: **fixed**.
- M5 age-rating rule explicit: **fixed**.
- M6 reporter data: **fixed** without the 12-month figure (criteria given instead; a number waits for the sweep), service-log sentence added, privacy policy bullet added.
- M7 badges explained (1.5): **fixed**; default status for checked publishers is a product follow-up.
- M8 publisher duties for personal data, security incidents, support contact: **fixed** (3.6 to 3.8).
- M9 termination ground and survival list: **fixed**.
- Low adopted: L2, L4, L5, L6, L8, L9, L12, reporter look-again from L1. Not adopted: L1 six-month window (decision 4), L3 (first-party fast lane makes "a person decides every refusal" unsafe to promise), L7, L10 (follow-ups).
- Tests: case-insensitive marker regex, effective date, acceptance and carve-out assertions added.

Reviewer's closing position: approve publication once the High and Medium fixes are made. Orchestrator re-verified each fix in the text.

## 7. Residual risk

- Medium: acceptance and its record are a manual mailbox habit until the product records them.
- Medium: no in-app report link in the Store build (11.13 bullet 2 is met by the cloud link and email only).
- Low: the DE position on 8.2/8.3 rests on the carve-outs; re-check with the IHK before Germany opens.
- Low: report retention has no fixed period yet.

Follow-ups filed on ut-docs (see #6400).

## 8. Verification

Merged origin/main (two conflicts: generated `site/staticwebapp.config.json`, `tests/legal-pages.spec.js`). Local gate: i18n, locale generation, compliance, plan-name, plan-price, Claude-claim, mail-address, private-link, SWA and security.txt guards, `astro build`, postbuild, SEO inventory, CSP check, locale consistency, help guard: all pass. Full Playwright suite: 1308 passed, 1 skipped, 2 failed (a stale test string, fixed; an internal-links timeout under load); both specs re-run: 41 passed.

**Verdict: APPROVE for publication.**
