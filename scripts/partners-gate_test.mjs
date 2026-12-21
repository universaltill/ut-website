// Publish gate for the partners page (ut-docs#7969), dark while the partner
// go-live gate ut-docs#6277 is open. The OFF state of the real build is pinned by
// tests/dark-launch.spec.js; this file pins the switch itself:
//   - the committed flag is false and env alone never switches production on;
//   - while OFF the page is in no route table (PAGES -> routes, sitemap);
//   - ON (fixture build: UT_PARTNERS_PAGE=on + UT_OUT_DIR) the page is built for
//     every locale from data/partners.json and the contact page links to it,
//     so turning it on is the one-line flip the README names.
// Run: node --test scripts/partners-gate_test.mjs   (one astro build)
import { test, before } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { ROOT, PAGES, localeRoutes, loadList, websiteLocales } from "./lib/locales.mjs";
import { PARTNERS_PAGE_LIVE, partnersPageEnabled } from "./lib/partners-gate.mjs";
import { darkKeys } from "./lib/dark-keys.mjs";

const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data/partners.json"), "utf8"));
const LOCALES = websiteLocales(loadList()).map((l) => l.url);

test("the committed flag is a boolean and OFF (gate ut-docs#6277 open)", () => {
  assert.equal(typeof PARTNERS_PAGE_LIVE, "boolean");
  assert.equal(PARTNERS_PAGE_LIVE, false);
});

test("partnersPageEnabled: env alone never switches the production build on", () => {
  const keep = { ...process.env };
  try {
    delete process.env.UT_OUT_DIR;
    process.env.UT_PARTNERS_PAGE = "on";
    assert.equal(partnersPageEnabled(), false, "env on, no UT_OUT_DIR");
    process.env.UT_OUT_DIR = "/tmp/x";
    assert.equal(partnersPageEnabled(), true, "env on + UT_OUT_DIR (fixture build)");
    process.env.UT_PARTNERS_PAGE = "yes";
    assert.equal(partnersPageEnabled(), false, "only the exact value on");
    delete process.env.UT_PARTNERS_PAGE;
    assert.equal(partnersPageEnabled(), false, "unset");
  } finally {
    for (const k of ["UT_OUT_DIR", "UT_PARTNERS_PAGE"]) keep[k] === undefined ? delete process.env[k] : (process.env[k] = keep[k]);
  }
});

test("OFF: no marketing page and no route for /partners", () => {
  assert.ok(!PAGES.some((p) => p.file === "partners.html"));
  const routes = localeRoutes(loadList());
  assert.deepEqual(routes.filter((r) => /\/partners/.test(r.route)), []);
});

test("dark partners keys are dropped from the client i18n data while the gate is off", () => {
  const dark = darkKeys();
  for (const k of ["partners.title", "partners.lede", "partners.services", "partners.web", "partners.more", "meta.partners.title", "meta.partners.desc", "contact.partners.see"]) assert.ok(dark.has(k), k);
  assert.equal(darkKeys({ usMarket: false, partnersPage: true }).has("partners.title"), false, "gate on: keys ship");
});

test("ON: the route table and so the sitemap get /<locale>/partners for every locale", () => {
  // The sitemap is built from site/staticwebapp.config.json's routes, which come from localeRoutes().
  const r = spawnSync(process.execPath, ["--input-type=module", "-e",
    `import { localeRoutes, loadList } from ${JSON.stringify(path.join(ROOT, "scripts/lib/locales.mjs"))}; console.log(JSON.stringify(localeRoutes(loadList()).map((x) => x.route)));`],
    { env: { ...process.env, UT_PARTNERS_PAGE: "on", UT_OUT_DIR: "/tmp/unused" }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stderr);
  const routes = JSON.parse(r.stdout);
  for (const l of LOCALES) assert.ok(routes.includes(`/${l}/partners`), l);
});

test("the data is a public business contact only: no personal name field, no street", () => {
  for (const p of DATA.partners) {
    assert.deepEqual(Object.keys(p).sort(), ["city", "country", "email", "id", "name", "text", "website"]);
    assert.match(p.website, /^https:\/\//);
    assert.match(p.email, /^(info|hello|kontakt|contact|office|sales|support)@/, `${p.id}: a role mailbox, not a person's`);
  }
});

let ON;
before(() => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ut-partners-"));
  process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));
  ON = path.join(tmp, "on");
  const r = spawnSync("npx", ["astro", "build"], { cwd: ROOT, env: { ...process.env, UT_PARTNERS_PAGE: "on", UT_OUT_DIR: ON }, encoding: "utf8" });
  assert.equal(r.status, 0, r.stdout.slice(-2000) + r.stderr.slice(-2000));
});

test("ON: the page is built for every locale from the data, and the contact page links to it", () => {
  for (const l of LOCALES) {
    const page = fs.readFileSync(path.join(ON, l, "partners.html"), "utf8");
    for (const p of DATA.partners) {
      assert.ok(page.includes(`data-partner="${p.id}"`), `${l}: ${p.id} card`);
      assert.ok(page.includes(`href="mailto:${p.email}`), `${l}: ${p.id} mailbox`);
      const own = p.text[l] ?? p.text["en-gb"];
      assert.ok(page.includes(own.role.replace(/&/g, "&amp;")), `${l}: ${p.id} role text`);
    }
    assert.match(page, new RegExp(`<link rel="canonical" id="canonical" href="https://www.universaltill.com/${l}/partners">`));
    const contact = fs.readFileSync(path.join(ON, l, "contact.html"), "utf8");
    assert.match(contact, new RegExp(`href="/${l}/partners"`), `${l}: contact links the partners page`);
  }
  assert.equal(fs.existsSync(path.join(ON, "partners.html")), false, "the template is not copied raw (it lives outside site/)");
});
