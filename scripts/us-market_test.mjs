// US market support (ut-docs#7968), shipped DARK. Unit tests, no build:
//   - an English variant locale (`variant_of: "en-gb"`, the held en-us entry) is
//     handled as English (no fallback marks, no machine label, core keys may
//     come from English) and gets no automatic /en short alias;
//   - the held en-us strings stay valid against en.json, so the switch-on works;
//   - a market whose billing is not open yet is generated with billingOpen:false,
//     a placeholder price row can never be generated, and the US market is
//     optional (absent from the committed data = not on the site).
// Run: node --test scripts/us-market_test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { ROOT, buildDict, hasMachineLabel, isVariant, loadDicts, localeRoutes } from "./lib/locales.mjs";
import { HELP_UNPUBLISHED } from "./lib/help-locales.mjs";
import { renderData, validate } from "./gen-locales.mjs";
import { buildPlanPrices } from "./gen-plan-prices.mjs";
import { DARK_US_KEYS, darkKeys } from "./lib/dark-keys.mjs";
import { spawnSync } from "node:child_process";

const readJson = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), "utf8"));
const HELD_ENTRY = readJson("i18n/held/en-us.locale.json");
const HELD_STRINGS = readJson("i18n/held/en-us.json");
const PRICES = readJson("data/plan-prices.json");

// A copy of i18n/ with the held en-us locale switched on (what the README's switch does).
function switchedOn() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ut-en-us-"));
  fs.cpSync(path.join(ROOT, "i18n"), dir, { recursive: true });
  const listPath = path.join(dir, "published", "locales.json");
  const list = JSON.parse(fs.readFileSync(listPath, "utf8"));
  list.locales.push(HELD_ENTRY);
  fs.writeFileSync(listPath, JSON.stringify(list, null, 2));
  fs.copyFileSync(path.join(dir, "held", "en-us.json"), path.join(dir, "en-us.json"));
  return dir;
}

test("isVariant: only an entry with a non-empty variant_of", () => {
  assert.equal(isVariant(HELD_ENTRY), true);
  assert.equal(isVariant({ url: "de-de" }), false);
  assert.equal(isVariant({ url: "de-de", variant_of: "" }), false);
});

test("a variant shows no machine label and marks no key as an English fallback", () => {
  assert.equal(hasMachineLabel(HELD_ENTRY), false);
  assert.equal(hasMachineLabel({ url: "de-de", machine_label: true }), true, "a translated locale keeps the rule");
  const english = { a: "colour", b: "VAT" };
  const d = buildDict(HELD_ENTRY, english, { a: "color" });
  assert.equal(d.a, "color");
  assert.equal(d.b, "VAT");
  assert.deepEqual(d._fb, []);
  assert.deepEqual(buildDict({ url: "de-de" }, english, { a: "Farbe" })._fb, ["b"], "a translated locale still marks fallbacks");
});

test("the held en-us strings are valid once switched on (no stray key, core keys from English)", () => {
  const dir = switchedOn();
  try {
    const data = loadDicts(dir);
    assert.ok(data.locales.some((l) => l.url === "en-us"));
    assert.deepEqual(validate(data, dir), []);
    for (const k of Object.keys(HELD_STRINGS)) assert.ok(k in data.english, `${k} is an English key`);
    assert.equal(data.dicts["en-us"]["pricing.vat"], HELD_STRINGS["pricing.vat"]);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test("a variant gets no automatic short alias: /en is never generated (an owner decision, hand-kept)", () => {
  const base = readJson("i18n/published/locales.json");
  const routes = localeRoutes({ ...base, locales: [...base.locales, HELD_ENTRY] });
  assert.ok(routes.some((r) => r.route === "/en-us/pricing"), "switched on: the en-us pages are routed");
  assert.ok(!routes.some((r) => r.route === "/en"), "no /en alias");
  for (const r of ["/en-us/help", "/en-us/help/*"]) assert.deepEqual(routes.find((x) => x.route === r), { route: r, redirect: "/en-gb/help/", statusCode: 301 });
});

test("en-us has no help pages, and the i18n data names only served locales in noHelp (dark: no en-us)", () => {
  assert.ok(HELP_UNPUBLISHED.includes("en-us"));
  const data = loadDicts();
  const body = renderData(data);
  assert.ok(!/en-us/.test(body), "en-us appears in the generated i18n data while unpublished");
  const served = new Set(data.locales.map((l) => l.url));
  assert.ok(body.includes(`"noHelp":${JSON.stringify(HELP_UNPUBLISHED.filter((u) => served.has(u)))}`));
});

const US = {
  name: "United States", currency: "USD", billing_open: false,
  monthly_minor: { local: 0, local_plus: 1000, shop: 2900, pro: 4900, multi_location: 12000 },
  annual_per_month_minor: { local: 0, local_plus: 833, shop: 2417, pro: 4083, multi_location: 10000 },
  extra_location: { monthly_minor: 3300, annual_per_month_minor: 2750, max_locations: 10 },
  tse_per_main_till: null,
};
const withUs = (us) => ({ ...PRICES, countries: { ...PRICES.countries, us } });

test("plan prices: the committed data has no US market, so the site shows none", () => {
  const out = buildPlanPrices(PRICES);
  assert.deepEqual(Object.keys(out.markets).sort(), ["de", "eu", "uk"]);
  assert.ok(!JSON.stringify(out).includes("USD"));
});

test("plan prices: a market with billing_open false is generated with billingOpen:false; others carry no flag", () => {
  const out = buildPlanPrices(withUs(US));
  assert.equal(out.markets.us.currency, "USD");
  assert.equal(out.markets.us.billingOpen, false);
  assert.equal(out.markets.us.plans.shop.monthly, 29);
  assert.ok(!("billingOpen" in out.markets.uk));
});

test("plan prices: a placeholder price row is never generated (owner must confirm first)", () => {
  assert.throws(() => buildPlanPrices(withUs({ ...US, placeholder_owner_to_confirm: true })), /placeholder/);
});

test("dark US keys are dropped from the client i18n data while there is no US market", () => {
  assert.ok(!PRICES.countries.us, "committed data has no US row");
  const dark = darkKeys();
  for (const k of DARK_US_KEYS) assert.ok(dark.has(k), k);
  const body = renderData(loadDicts());
  for (const k of DARK_US_KEYS) assert.ok(!body.includes(`"${k}"`), `${k} in i18n-data`);
  assert.ok(!/United States|US billing/.test(body));
  assert.equal(darkKeys({ usMarket: true, partnersPage: false }).has("pricing.cta.soon"), false, "US market on: keys ship");
});

test("the US price row and the en-us locale switch on together (no dollar price before the US pages exist)", () => {
  const list = readJson("i18n/published/locales.json");
  const enUs = list.locales.some((l) => l.url === "en-us");
  assert.equal(!!PRICES.countries.us, enUs, "data/plan-prices.json has a us row iff en-us is published (README: US market switch)");
});

test("gen-plan-prices runs its main() from a path with a space in it", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "ut prices "));
  try {
    for (const rel of ["scripts/gen-plan-prices.mjs", "data/plan-prices.json", "site/plan-prices.js"]) {
      fs.mkdirSync(path.join(dir, path.dirname(rel)), { recursive: true });
      fs.copyFileSync(path.join(ROOT, rel), path.join(dir, rel));
    }
    const r = spawnSync(process.execPath, [path.join(dir, "scripts/gen-plan-prices.mjs"), "--check"], { encoding: "utf8" });
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /OK: site\/plan-prices.js matches/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
