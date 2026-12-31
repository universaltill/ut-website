// ut-docs#4193 — the "Find your setup" wizard's rule table, as pure data.
// No browser: site/wizard-rules.js is a DOM-free classic script, loaded here
// into a bare vm context exactly the way a page would run it.
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { expect, test } from "@playwright/test";

const ROOT = path.resolve(import.meta.dirname, "..");
const read = (f) => fs.readFileSync(path.join(ROOT, f), "utf8");
const ctx = {};
for (const f of ["site/plan-prices.js", "site/plan-wizard-rules.js", "site/wizard-rules.js"]) vm.runInNewContext(read(f), ctx);
const R = ctx.UT_WIZARD_RULES;
const DATA = JSON.parse(read("data/plan-wizard-rules.json"));
// A fresh page with the rules data mutated before wizard-rules.js reads it (the load-time checks).
function loadWith(mutate) {
  const c = {};
  for (const f of ["site/plan-prices.js", "site/plan-wizard-rules.js"]) vm.runInNewContext(read(f), c);
  mutate(c.UT_PLAN_WIZARD_RULES);
  vm.runInNewContext(read("site/wizard-rules.js"), c);
  return c.UT_WIZARD_RULES;
}

const base = { biz: "cafe", country: "uk", sites: "one", needs: [], card: "none", hardware: "have" };
const rec = (over) => R.recommend({ ...base, ...over });

test("every business type with no special need lands on the free local app", () => {
  for (const biz of R.QUESTIONS.find((q) => q.id === "biz").options) {
    const r = rec({ biz });
    expect(r.plan, biz).toBe("local");
    expect(r.route, biz).toBe("download");
    expect(r.price.kind).toBe("free");
  }
});

test("a skipped (empty) wizard still gives the free app, never an error", () => {
  const r = R.recommend({});
  expect(r.plan).toBe("local");
  expect(r.route).toBe("download");
  expect(R.recommend(undefined).plan).toBe("local");
});

test("tables, kitchen and stock are free on every plan, so they never force a paid one", () => {
  expect(rec({ biz: "restaurant", needs: ["tables", "stock"] }).plan).toBe("local");
});

test("cloud needs route to my.universaltill.com with the right plan and real UK price", () => {
  const remote = rec({ needs: ["remote"] });
  expect(remote).toMatchObject({ plan: "plus", route: "cloud" });
  expect(remote.price).toMatchObject({ kind: "monthly", currency: "GBP", monthly: 10 });
});

test("features that do not exist yet never raise the plan or the price; they are listed as coming", () => {
  const NOT_YET = [["appointments", "wiz.gap.appointments"], ["online", "wiz.gap.online"], ["accountant", "wiz.gap.accountant"], ["phone", "wiz.gap.phone"], ["away", "wiz.gap.mobilesync"]];
  for (const [need, gap] of NOT_YET) {
    const r = rec({ needs: [need] });
    expect(r.plan, need).toBe("local");
    expect(r.price, need).toEqual({ kind: "free" });
    expect(r.reasons, need).toEqual(["wiz.r.local"]);
    expect(r.gaps, need).toContain(gap);
  }
  const all = rec({ biz: "salon", needs: NOT_YET.map((x) => x[0]) });
  expect(all.plan).toBe("local");
  // a real cloud need still decides the plan; the gaps just ride along
  const mixed = rec({ needs: ["remote", "online", "accountant"] });
  expect(mixed.plan).toBe("plus");
  expect(mixed.gaps).toEqual(expect.arrayContaining(["wiz.gap.online", "wiz.gap.accountant"]));
  expect(rec({ needs: ["online"], sites: "few" }).plan).toBe("multi");
});

test("no reason text claims a feature that is only a gap", () => {
  const reasons = R.PLAN_RULES.map((r) => r.id);
  for (const gone of ["team", "online", "appointments", "away", "accountant", "phone"]) expect(reasons).not.toContain(gone);
  const built = new Set(DATA.plan_rules.filter((r) => r.built === true).map((r) => r.id));
  for (const id of reasons) expect(built.has(id), id).toBe(true);
  for (const r of DATA.plan_rules.filter((x) => x.built === false)) expect(R.GAPS.filter((g) => g.rule === r.id), r.id).toHaveLength(1);
});

test("several locations: Multi-location, 3 included, extra locations priced", () => {
  const few = rec({ sites: "few" });
  expect(few).toMatchObject({ plan: "multi", route: "cloud" });
  expect(few.price).toMatchObject({ monthly: 120, annual: 100, includedLocations: 3, extraLocation: 33 });
  expect(rec({ sites: "many" }).price.extra).toBe(true);
  expect(few.price.extra).toBe(false);
});

test("more than 10 locations is Enterprise and chains: talk to us, no invented price", () => {
  const r = rec({ sites: "huge" });
  expect(r).toMatchObject({ plan: "enterprise", route: "talk" });
  expect(r.price).toEqual({ kind: "talk" });
});

// ut-docs#7299: a TSE is a separate product on every plan; a fiscal need never raises the plan.
test("Germany: a fiscal need alone stays on the free app, with the separate-TSE reason and the law note", () => {
  const r = rec({ country: "de", needs: ["fiscal"] });
  expect(r).toMatchObject({ plan: "local", route: "download" });
  expect(r.price).toEqual({ kind: "free" });
  expect(r.reasons).toContain("wiz.r.deowntse");
  expect(r.notes).toContain("wiz.n.detsemin");
  expect(r.plugins).not.toContain("language-de");
  // the reason is German only
  expect(rec({ country: "uk", needs: ["fiscal"] }).reasons).not.toContain("wiz.r.deowntse");
  expect(rec({ country: "eu", needs: ["fiscal"] }).reasons).not.toContain("wiz.r.deowntse");
  expect(rec({ country: "uk", needs: ["fiscal"] }).plan).toBe("local");
});

test("Germany: the fiscal tick never raises the plan or the price", () => {
  for (const over of [{}, { needs: ["remote"] }, { people: "upto2" }, { people: "upto5" }, { sites: "few" }]) {
    const without = rec({ country: "de", ...over });
    const withTick = rec({ country: "de", ...over, needs: [...(over.needs || []), "fiscal"] });
    expect(withTick.plan, JSON.stringify(over)).toBe(without.plan);
    expect(withTick.price, JSON.stringify(over)).toEqual(without.price);
  }
});

test("no price in any market carries a TSE amount or a TSE minimum term", () => {
  for (const country of ["uk", "de", "eu"]) for (const over of [{ needs: ["remote"] }, { people: "upto2" }, { people: "upto5" }, { sites: "few" }, { needs: ["fiscal"], people: "upto2" }]) {
    const p = rec({ country, ...over }).price;
    expect("tse" in p, country + JSON.stringify(over)).toBe(false);
    expect("tseMinMonths" in p, country + JSON.stringify(over)).toBe(false);
  }
  for (const m of ["uk", "de", "eu"]) {
    expect("tsePerMainTill" in R.PRICES[m], m).toBe(false);
    expect("tseMinMonths" in R.PRICES[m], m).toBe(false);
  }
  const de = JSON.parse(read("data/plan-prices.json")).countries.de;
  expect(de.tse_per_main_till).toBeNull();
  expect(de.tse_choice).toMatchObject({ bundled_in_plans: false, shop_selects_provider: true });
  expect(Object.keys(de.tse_choice).some((k) => /minor|price|vendor|provider_name/.test(k))).toBe(false);
  expect(ctx.UT_PLAN_PRICES.markets.de).toMatchObject({ tsePerMainTill: 0, ownTse: true });
  expect("tseFromPlan" in ctx.UT_PLAN_PRICES.markets.de).toBe(false);
  expect("tseMinMonths" in ctx.UT_PLAN_PRICES.markets.de).toBe(false);
  for (const m of ["uk", "eu"]) expect("ownTse" in ctx.UT_PLAN_PRICES.markets[m], m).toBe(false);
});

test("Germany: a TSE is required by law, so every German result carries the law note", () => {
  for (const needs of [[], ["remote"], ["tables"], ["fiscal"]]) expect(rec({ country: "de", needs }).notes, needs.join()).toContain("wiz.n.detsemin");
  expect(rec({ country: "de", sites: "few" }).notes).toContain("wiz.n.detsemin");
  expect(rec({ country: "de", needs: ["fiscal"], people: "upto5" }).notes).toContain("wiz.n.detsemin");
  expect(rec({ country: "uk" }).notes).not.toContain("wiz.n.detsemin");
  expect(rec({ country: "eu" }).notes).not.toContain("wiz.n.detsemin");
});

test("another euro country + fiscal: an honest gap, never a claim about the law", () => {
  const r = rec({ country: "eu", needs: ["fiscal"] });
  expect(r.gaps).toContain("wiz.gap.fiscalother");
  expect(r.notes).not.toContain("wiz.n.eufiscal");
  expect(R.allKeys()).not.toContain("wiz.n.eufiscal");
});

// ut-docs#7968, shipped dark: the United States is a wizard country only when the
// price data carries a US market. The committed data has none, so no visitor sees it.
function loadWithUs() {
  const c = {};
  for (const f of ["site/plan-prices.js", "site/plan-wizard-rules.js"]) vm.runInNewContext(read(f), c);
  c.UT_PLAN_PRICES.markets.us = { ...JSON.parse(JSON.stringify(c.UT_PLAN_PRICES.markets.uk)), currency: "USD", billingOpen: false };
  vm.runInNewContext(read("site/wizard-rules.js"), c);
  return c.UT_WIZARD_RULES;
}

test("dark: no US country option while the price data has no US market", () => {
  expect(R.QUESTIONS.find((q) => q.id === "country").options).not.toContain("us");
});

test("a US market with billing not open: the option appears, the price is 'soon' (shown, never sold)", () => {
  const U = loadWithUs();
  expect(U.QUESTIONS.find((q) => q.id === "country").options).toEqual(["uk", "us", "de", "eu", "tr", "other"]);
  const r = U.recommend({ ...base, country: "us", needs: ["remote"] });
  expect(r.route).toBe("cloud");
  expect(r.price.kind).toBe("soon");
  expect(r.price.currency).toBe("USD");
  expect(r.price.monthly).toBeGreaterThan(0);
  expect(U.recommend({ ...base, country: "uk", needs: ["remote"] }).price.kind).toBe("monthly");
  expect(U.recommend({ ...base, country: "us", needs: ["fiscal"] }).gaps).toContain("wiz.gap.fiscalother");
});

test("a paid plan with no country asks for the country instead of saying 'not published'", () => {
  const r = R.recommend({ needs: ["remote"] });
  expect(r.plan).toBe("plus");
  expect(r.price).toEqual({ kind: "pick" });
  expect(R.recommend({ country: "tr", needs: ["remote"] }).price).toEqual({ kind: "unpublished" });
  expect(R.recommend({}).price).toEqual({ kind: "free" });
});

test("no price is invented for countries without a published ladder", () => {
  for (const country of ["tr", "other"]) {
    const r = rec({ country, needs: ["remote"] });
    expect(r.plan).toBe("plus");
    expect(r.price).toEqual({ kind: "unpublished" });
  }
  expect(rec({ country: "tr" }).gaps).toContain("wiz.gap.tr");
  expect(rec({ country: "other", needs: ["fiscal"] }).gaps).toContain("wiz.gap.fiscalother");
});

test("honest gaps: appointments, online shop and unknown card providers say 'not yet'", () => {
  expect(rec({ needs: ["appointments"] }).gaps).toContain("wiz.gap.appointments");
  expect(rec({ needs: ["online"] }).gaps).toContain("wiz.gap.online");
  expect(rec({ card: "other" }).gaps).toContain("wiz.gap.cardother");
  expect(rec({}).gaps).toEqual([]);
});

// ---- ut-docs#4962: people who sign in to my., Pro-only needs, built:false never raises ----

test("people: the ladder is pinned independently of the data file (typed, like the prices)", () => {
  // subscription-plans.md "Team members on my., besides the owner": owner only / 2 / 5 / 50.
  const want = { none: "local", upto2: "shop", upto5: "pro", more: "multi" };
  for (const [people, plan] of Object.entries(want)) expect(rec({ people }).plan, people).toBe(plan);
  expect(rec({ needs: ["roles"] }).plan).toBe("pro");
  expect(rec({ needs: ["archive"] }).plan).toBe("pro");
  expect(rec({}).plan).toBe("local");
});

test("AC1: UK, 1 or 2 people besides the owner is Shop on the cloud, with its reason", () => {
  const r = rec({ people: "upto2" });
  expect(r).toMatchObject({ plan: "shop", route: "cloud" });
  expect(r.price).toEqual({ kind: "monthly", currency: "GBP", monthly: 29, annual: 24.17 });
  expect(r.reasons).toContain("wiz.r.members2");
});

test("AC2: euro countries and Germany, 1 or 2 people: Shop at the same price; Germany adds the law note only", () => {
  expect(rec({ country: "eu", people: "upto2" }).price).toEqual({ kind: "monthly", currency: "EUR", monthly: 29, annual: 24.17 });
  const de = rec({ country: "de", people: "upto2" });
  expect(de.plan).toBe("shop");
  expect(de.price).toEqual({ kind: "monthly", currency: "EUR", monthly: 29, annual: 24.17 });
  expect(de.notes).toContain("wiz.n.detsemin");
});

test("AC3: 3 to 5 people, custom roles or the cloud archive are Pro (49 / 40.83), in every priced market", () => {
  for (const country of ["uk", "eu", "de"]) {
    for (const [over, reason] of [[{ people: "upto5" }, "wiz.r.members5"], [{ needs: ["roles"] }, "wiz.r.roles"], [{ needs: ["archive"] }, "wiz.r.archive"]]) {
      const r = rec({ country, ...over });
      const label = country + " " + JSON.stringify(over);
      expect(r.plan, label).toBe("pro");
      expect(r.price, label).toMatchObject({ kind: "monthly", monthly: 49, annual: 40.83 });
      expect(r.reasons, label).toContain(reason);
    }
  }
});

test("AC4: more than 5 people is Multi-location even with one location, and says why", () => {
  const r = rec({ people: "more", sites: "one" });
  expect(r).toMatchObject({ plan: "multi", route: "cloud" });
  expect(r.reasons).toContain("wiz.r.membersmore");
  // Multi-location includes 20 team members, more is "talk to us" (owner, 2026-11-19, ut-docs#6713).
  const en = ALL_I18N["en-gb"];
  expect(en["wiz.r.membersmore"]).toContain("Multi-location up to 20. For more than 20, talk to us.");
  expect(en["pricing.f.multi.3"]).toContain("Up to 20 people besides you");
  expect(en["pricing.f.multi.3"]).toContain("For more than 20, talk to us.");
  for (const k of ["wiz.r.membersmore", "pricing.f.multi.3"]) expect(en[k], k).not.toMatch(/\b50\b/);
  expect(r.reasons).not.toContain("wiz.r.multi");
  expect(r.price.extra).toBe(false);
  expect(rec({ people: "none" })).toMatchObject({ plan: "local", reasons: ["wiz.r.local"] });
});

test("a reason that names a plan starts with 'From' so it stays true under a higher plan", () => {
  const en = ALL_I18N["en-gb"];
  const r = rec({ people: "upto2", needs: ["roles", "archive"] });
  expect(r.plan).toBe("pro");
  expect(r.reasons).toEqual(expect.arrayContaining(["wiz.r.members2", "wiz.r.roles", "wiz.r.archive"]));
  for (const k of ["wiz.r.members2", "wiz.r.members5", "wiz.r.roles", "wiz.r.archive"]) expect(en[k], k).toMatch(/^From (Shop|Pro),/);
  for (const k of ["wiz.r.members2", "wiz.r.members5", "wiz.r.membersmore", "wiz.r.roles", "wiz.r.archive", "wiz.gap.mobilesync", "wiz.gap.accountant", "wiz.gap.phone"]) {
    expect(en[k], k).not.toMatch(/legal|compliant|audit|certified|revisionssicher/i);
    expect(en[k], k).not.toMatch(/\b20\d\d\b/); // no date promised
  }
  for (const k of ["wiz.gap.mobilesync", "wiz.gap.accountant", "wiz.gap.phone"]) expect(en[k], k).toContain("we cannot give a date");
});

test("AC5: no till-count question; several tills on one network never change the plan", () => {
  expect(R.QUESTIONS.map((q) => q.id).filter((id) => /till/i.test(id))).toEqual([]);
  for (const r of DATA.plan_rules) expect(Object.keys(r.if).filter((k) => /till/i.test(k)), r.id).toEqual([]);
  expect(DATA.notes.join(" ")).toContain("never metered per till");
});

test("AC8: a built:false rule never raises the plan or the price, whatever else is answered", () => {
  expect(R.COMING_RULES.map((r) => r.id).sort()).toEqual(["accountant", "away", "phone"]);
  const opts = (id) => R.QUESTIONS.find((q) => q.id === id).options;
  const needsPool = opts("needs");
  const subsets = (pool) => { const out = [[]]; for (const a of pool) out.push([a]); for (let i = 0; i < pool.length; i++) for (let j = i + 1; j < pool.length; j++) out.push([pool[i], pool[j]]); return out; };
  for (const rule of R.COMING_RULES) {
    const opt = Object.values(rule.if)[0][0];
    const others = needsPool.filter((o) => o !== opt);
    for (const country of opts("country")) for (const sites of opts("sites")) for (const people of [undefined, ...opts("people")]) for (const needs of subsets(others)) {
      const a = { country, sites, people, needs };
      const without = R.recommend(a);
      const withIt = R.recommend({ ...a, needs: [...needs, opt] });
      expect(withIt.plan, rule.id + " " + JSON.stringify(a)).toBe(without.plan);
      expect(withIt.price, rule.id + " " + JSON.stringify(a)).toEqual(without.price);
    }
  }
});

test("the page refuses to load when the data and the reason / not-yet lines disagree", () => {
  const flip = (id, built) => (d) => { d.rules.find((r) => r.id === id).built = built; };
  expect(() => loadWith(() => {})).not.toThrow();
  expect(() => loadWith(flip("roles", false)), "built rule turned off: its gap line is missing").toThrow(/wizard-rules: /);
  expect(() => loadWith(flip("away", true)), "not-yet rule turned on: no reason key").toThrow(/wizard-rules: /);
  expect(() => loadWith((d) => d.rules.push({ id: "tills", plan: "pro", built: true, if: { tills: ["several"] } }))).toThrow(/wizard-rules: .*tills/);
  expect(() => loadWith((d) => { d.rules.find((r) => r.id === "members-5").if.people = ["six"]; })).toThrow(/wizard-rules: .*six/);
  expect(() => loadWith((d) => d.rules.push({ id: "extra", plan: "pro", built: false, if: { needs: ["phone"] } })), "not-yet rule without a gap line").toThrow(/wizard-rules: /);
  expect(() => loadWith((d) => { d.rules.find((r) => r.id === "stock").plan = "gold"; })).toThrow(/wizard-rules: /);
});

test("the German fiscal list comes from the data (a second market needs a market-neutral reason key)", () => {
  expect(R.MANAGED_FISCAL_MARKETS).toEqual(["de"]);
  // ut-docs#7299: the fiscal rule is a Local rule (the shop buys its own device on every plan).
  const rule = DATA.plan_rules.find((r) => r.id === "own-fiscal-device");
  expect(rule).toMatchObject({ plan: "local", built: true, if: { needs: ["fiscal"], country: "managed_fiscal_markets" } });
  expect(DATA.plan_rules.some((r) => r.id === "managed-fiscal")).toBe(false);
  expect(R.REASON_OF_RULE["own-fiscal-device"]).toBe("wiz.r.deowntse");
});

test("AC10: every plan is reachable in every priced market", () => {
  const subsets = (pool) => [[], ...pool.map((x) => [x])];
  const needsPool = R.QUESTIONS.find((q) => q.id === "needs").options;
  for (const country of ["uk", "de", "eu"]) {
    const seen = new Set();
    for (const sites of ["one", "few", "huge"]) for (const people of [undefined, "none", "upto2", "upto5", "more"]) for (const needs of subsets(needsPool)) seen.add(R.recommend({ country, sites, people, needs }).plan);
    expect([...seen].sort(), country).toEqual([...R.PLAN_ORDER].sort());
  }
});

test("data provenance: schema 1, the owner's decision of 2026-11-12, the card named", () => {
  expect(DATA.schema_version).toBe(1);
  expect(DATA.decided_on).toBe("2026-11-12");
  expect(DATA.decision_source).toContain("ut-docs#4962");
});

test("the needs list order groups by topic, and people comes right after sites", () => {
  expect(R.QUESTIONS.map((q) => q.id)).toEqual(["biz", "country", "sites", "people", "needs", "card", "hardware"]);
  expect(R.QUESTIONS.find((q) => q.id === "needs").options).toEqual(["tables", "stock", "fiscal", "away", "remote", "online", "appointments", "roles", "archive", "accountant", "phone"]);
  expect(R.QUESTIONS.find((q) => q.id === "people").options).toEqual(["none", "upto2", "upto5", "more"]);
});

test("plugins follow the card provider; hardware follows the last answer", () => {
  expect(rec({ card: "sumup" }).plugins).toEqual(["payment-sumup"]);
  expect(rec({ card: "stripe" }).plugins).toEqual(["payment-stripe"]);
  expect(rec({ card: "none" }).plugins).toEqual([]);
  expect(rec({ hardware: "need" }).hardware).toBe("need");
  expect(rec({ hardware: "have" }).hardware).toBe("have");
});

test("plan names are the current ones, never the retired Chain / Enterprise", () => {
  const names = R.PLAN_ORDER.map((p) => ctxName(p));
  for (const n of names) expect(n).not.toMatch(/^(Chain|Enterprise)$/);
  expect(names).toEqual(["Local", "Local Plus", "Shop", "Pro", "Multi-location", "Enterprise and chains"]);
});

test("prices match ut-docs/reference/subscription-plans.md (UK and euro ladders)", () => {
  // Owner decision 2026-10-24 (ut-docs#4193): typed out here on purpose, independent of the data file.
  const ladder = { plus: 10, shop: 29, pro: 49, multi: 120, extraLocation: 33 };
  const annual = { plus: 8.33, shop: 24.17, pro: 40.83, multi: 100 };
  expect(R.PRICES.uk).toMatchObject({ currency: "GBP", ...ladder, annual });
  expect(R.PRICES.de).toMatchObject({ currency: "EUR", ...ladder, annual });
  expect(R.PRICES.eu).toMatchObject({ currency: "EUR", ...ladder, annual });
  expect(R.MAX_LOCATIONS).toBe(10);
  expect(Object.keys(R.PRICES).sort()).toEqual(["de", "eu", "uk"]);
});

test("every price line says it excludes VAT, in every locale", () => {
  const dict = loadDict();
  const mark = { "en-gb": /excl\. VAT/, "de-de": /zzgl\. MwSt/, "tr-tr": /KDV hariç/, "zh-cn": /不含增值税/, "fa-ir": /بدون احتساب مالیات بر ارزش افزوده/, "ar-sa": /غير شامل ضريبة القيمة المضافة/ };
  // Price lines are legal-tier: a locale without a human approval shows the English line.
  for (const loc of Object.keys(dict)) for (const k of ["wiz.price.month", "wiz.price.multi"]) {
    const want = translated(loc, k) ? mark[loc] : mark["en-gb"];
    expect(want, `${loc}: add the VAT wording for this locale`).toBeTruthy();
    expect(dict[loc][k], `${loc} ${k}`).toMatch(want);
  }
});

test("every key the wizard can ask for exists in every locale, with placeholders intact", () => {
  const dict = ALL_I18N;
  const keys = [...R.allKeys(), "wiz.step", "wiz.price.month", "wiz.price.multi", "wiz.price.annual", "wiz.price.free", "wiz.price.talk", "wiz.price.unpub", "wiz.price.pick"];
  for (const loc of Object.keys(dict)) {
    for (const k of keys) {
      expect(dict[loc][k], `${loc} ${k}`).toBeTruthy();
    }
    for (const k of Object.keys(dict["en-gb"]).filter((x) => x.startsWith("wiz."))) {
      const ph = (s) => (s.match(/\{\w+\}/g) || []).sort().join();
      expect(ph(dict[loc][k]), `${loc} ${k} placeholders`).toBe(ph(dict["en-gb"][k]));
    }
  }
});

import { I18N as ALL_I18N, translated } from "./helpers/locales.js";
function loadDict() { return ALL_I18N; }

function ctxName(plan) { return ALL_I18N["en-gb"]["wiz.plan." + plan]; }

// ut-docs#4193: the "Talk to us" mailto body carries the answers to support.
test.describe("talkBody", () => {
  const en = () => { const d = loadDict()["en-gb"]; return (k) => (d[k] != null ? d[k] : k); };
  const full = { biz: "cafe", country: "de", sites: "one", needs: ["tables", "stock"], card: "sumup", hardware: "have" };

  test("full answers: intro, one line per question, plan line, blank line, ref line (CRLF)", () => {
    const t = en();
    const r = R.recommend({ ...full, needs: ["tables", "stock"] });
    const lines = R.talkBody(full, r, t).split("\r\n");
    expect(lines).toEqual([
      "My answers from the Find your setup wizard:",
      `${t("wiz.q.biz")}: ${t("wiz.o.biz.cafe")}`,
      `${t("wiz.q.country")}: ${t("wiz.o.country.de")}`,
      `${t("wiz.q.sites")}: ${t("wiz.o.sites.one")}`,
      `${t("wiz.q.needs")}: ${t("wiz.o.needs.tables")}, ${t("wiz.o.needs.stock")}`,
      `${t("wiz.q.card")}: ${t("wiz.o.card.sumup")}`,
      `${t("wiz.q.hardware")}: ${t("wiz.o.hardware.have")}`,
      `Suggested plan: ${t("wiz.plan." + r.plan)}`,
      "",
      `ref: biz=cafe; country=de; sites=one; needs=tables,stock; card=sumup; hardware=have; plan=${r.plan}`,
    ]);
    expect(R.talkBody(full, r, t)).not.toContain("\n\n");
  });

  test("the exact ref line, with plan last", () => {
    const r = R.recommend({ ...full, needs: ["tables", "stock", "fiscal"] });
    const body = R.talkBody({ ...full, needs: ["tables", "stock", "fiscal"] }, r, en());
    expect(body.split("\r\n").pop()).toBe("ref: biz=cafe; country=de; sites=one; needs=tables,stock,fiscal; card=sumup; hardware=have; plan=local"); // ut-docs#7299: the fiscal tick no longer raises the plan
  });

  test("skipped questions and empty needs are left out, everywhere", () => {
    const t = en();
    const a = { biz: "retail", needs: [] };
    const body = R.talkBody(a, R.recommend(a), t);
    const lines = body.split("\r\n");
    expect(lines).toEqual([
      "My answers from the Find your setup wizard:",
      `${t("wiz.q.biz")}: ${t("wiz.o.biz.retail")}`,
      "Suggested plan: Local",
      "",
      "ref: biz=retail; plan=local",
    ]);
    expect(body).not.toContain(t("wiz.q.needs"));
    expect(body).not.toContain("country=");
  });

  test("nothing answered at all still gives intro, plan and ref", () => {
    const t = en();
    const body = R.talkBody({ needs: [] }, R.recommend({ needs: [] }), t);
    expect(body.split("\r\n")).toEqual(["My answers from the Find your setup wizard:", "Suggested plan: Local", "", "ref: plan=local"]);
  });

  test("the ref line is language-neutral; the labels use the given translate function", () => {
    const dict = loadDict()["fa-ir"];
    const t = (k) => (dict[k] != null ? dict[k] : k);
    const r = R.recommend(full);
    const lines = R.talkBody(full, r, t).split("\r\n");
    expect(lines[0]).toBe(dict["wiz.talk.intro"]);
    expect(lines[1]).toBe(`${dict["wiz.q.biz"]}: ${dict["wiz.o.biz.cafe"]}`);
    expect(lines[lines.length - 1]).toMatch(/^ref: biz=cafe; country=de; .*; plan=\w+$/);
    expect(lines[lines.length - 1]).toMatch(/^[\x20-\x7e]+$/);
  });

  test("the people answer follows the sites line and is in the ref line (ut-docs#4962)", () => {
    const t = en();
    const a = { ...full, people: "upto5" };
    const r = R.recommend(a);
    const lines = R.talkBody(a, r, t).split("\r\n");
    expect(lines[3]).toBe(`${t("wiz.q.sites")}: ${t("wiz.o.sites.one")}`);
    expect(lines[4]).toBe(`${t("wiz.q.people")}: ${t("wiz.o.people.upto5")}`);
    expect(lines[lines.length - 1]).toBe("ref: biz=cafe; country=de; sites=one; people=upto5; needs=tables,stock; card=sumup; hardware=have; plan=pro");
    expect(lines[lines.length - 1]).toMatch(/^[\x20-\x7e]+$/);
  });

  test("the new keys are in allKeys()", () => {
    expect(R.allKeys()).toEqual(expect.arrayContaining(["wiz.talk.intro", "wiz.talk.plan", "wiz.talk.note"]));
  });
});

test.describe("talkHref", () => {
  const dictOf = (loc) => { const d = loadDict()[loc]; return (k) => (d[k] != null ? d[k] : k); };
  const BASE = "mailto:support@universaltill.com?subject=x";
  const NEEDS11 = ["tables", "stock", "fiscal", "away", "remote", "online", "appointments", "roles", "archive", "accountant", "phone"];
  const all = { biz: "cafe", country: "de", sites: "one", people: "upto5", needs: NEEDS11, card: "sumup", hardware: "have" };

  test("a short en case keeps the full body", () => {
    const t = dictOf("en-gb");
    const r = R.recommend(all);
    const href = R.talkHref(BASE, all, r, t);
    expect(href).toBe(BASE + "&body=" + encodeURIComponent(R.talkBody(all, r, t)));
    expect(href.length).toBeLessThanOrEqual(R.TALK_MAX);
  });

  test("an fa-ir all-needs case falls back to the short body, ref line kept, under the limit", () => {
    const t = dictOf("fa-ir");
    const r = R.recommend(all);
    const full = BASE + "&body=" + encodeURIComponent(R.talkBody(all, r, t));
    expect(full.length).toBeGreaterThan(R.TALK_MAX); // the case really is too long
    const href = R.talkHref(BASE, all, r, t);
    expect(href.length).toBeLessThanOrEqual(R.TALK_MAX);
    const body = decodeURIComponent(href.slice(href.indexOf("&body=") + 6)).split("\r\n");
    expect(body).toHaveLength(4);
    expect(body[0]).toBe(t("wiz.talk.intro"));
    expect(body[1]).toBe(`${t("wiz.talk.plan")}: ${t("wiz.plan." + r.plan)}`);
    expect(body[2]).toBe("");
    expect(body[3]).toBe(`ref: biz=cafe; country=de; sites=one; people=upto5; needs=${NEEDS11.join(",")}; card=sumup; hardware=have; plan=${r.plan}`);
  });

  test("talkBody: needs follow the options order, no duplicates, unknown values dropped", () => {
    const a = { needs: ["stock", "tables", "tables", "bogus"] };
    const body = R.talkBody(a, R.recommend(a), (k) => k);
    expect(body).toContain("needs=tables,stock;");
    expect(body).toContain("wiz.o.needs.tables, wiz.o.needs.stock");
    expect(() => R.talkBody({ needs: "tables" }, R.recommend({}), (k) => k)).not.toThrow();
  });
});
