// Two features are in the code but shipped DARK (README: "Shipped dark"):
//   US market (ut-docs#7968): owner to confirm the US prices and the /en redirect.
//   Partners page (ut-docs#7969): the partner go-live gate ut-docs#6277 is open.
// This spec pins what the BUILT site must not contain while they are dark. When
// a feature is switched on, change its half of this file in the same PR.
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";
import { LOCALES } from "./helpers/locales.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const DIST = path.join(ROOT, "dist");
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");
function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    e.isDirectory() ? walk(p, out) : out.push(p);
  }
  return out;
}
const distFiles = () => walk(DIST).map((f) => path.relative(DIST, f));
const textFiles = () => distFiles().filter((f) => /\.(html|xml|txt|js|json|css)$/.test(f));
const routes = () => JSON.parse(read("site/staticwebapp.config.json")).routes;

test.describe("US market is dark", () => {
  test("en-us is not in the published list", () => {
    const list = JSON.parse(read("i18n/published/locales.json"));
    expect(list.locales.map((l) => l.url)).not.toContain("en-us");
    expect(LOCALES).not.toContain("en-us");
    expect(fs.existsSync(path.join(ROOT, "i18n/en-us.json")), "i18n/en-us.json (the held copy lives in i18n/held/)").toBe(false);
  });

  test("no /en redirect and no /en-us route in staticwebapp.config.json", () => {
    const rs = routes();
    expect(rs.filter((r) => r.route === "/en" || r.route === "/en/" || r.route.startsWith("/en/")).map((r) => r.route)).toEqual([]);
    expect(rs.filter((r) => /^\/en-us(\/|$)/.test(r.route) || /\/en-us(\/|$)/.test(r.redirect || r.rewrite || "")).map((r) => r.route)).toEqual([]);
  });

  test("no US price or US market in the generated price data, wizard rules or i18n data", () => {
    const prices = read("site/plan-prices.js");
    expect(prices).not.toMatch(/USD|"us":/);
    expect(read("dist/plan-prices.js")).not.toMatch(/USD|"us":/);
    expect(read("dist/i18n-data.js")).not.toContain("en-us");
    // The dark US copy is not in the client dictionaries either (any locale).
    for (const f of ["site/i18n-data.js", "dist/i18n-data.js"]) expect(read(f), f).not.toMatch(/United States|US billing|"(pricing\.market\.us|pricing\.cta\.soon|pricing\.soon\.note|wiz\.price\.soon|wiz\.o\.country\.us)"/);
    const data = JSON.parse(read("data/plan-prices.json"));
    expect(Object.keys(data.countries)).not.toContain("us");
  });

  test("the built site has no /en-us page, sitemap entry, hreflang or USD amount", async ({ request }) => {
    expect(fs.existsSync(path.join(DIST, "en-us"))).toBe(false);
    expect(read("dist/sitemap.xml")).not.toContain("/en-us");
    const leaks = textFiles().filter((f) => {
      const t = fs.readFileSync(path.join(DIST, f), "utf8");
      if (/\/en-us\b|hreflang="en-US"/.test(t)) return true;
      // A US price would render as "$29" / "US$29" / "29 USD". The help pages (the
      // product manual, cloned at build) and the inventory that mirrors them may
      // name the currency or a "$0" line; they carry no plan price.
      if (/(^|\/)help\/|^seo\//.test(f)) return false;
      return /US\$\s?\d|(?<![A-Z])\$\s?\d|\d\s?USD\b/.test(t);
    });
    expect(leaks).toEqual([]);
    for (const p of ["/en-us", "/en-us/pricing", "/en"]) expect((await request.get(p, { maxRedirects: 0 })).status(), p).toBe(404);
  });

  test("the wizard offers no United States option", async ({ page }) => {
    await page.goto("/en-gb/find-your-setup");
    await page.locator(".wiz-actions button[type=submit]").click(); // skip the business question
    await expect(page.locator("#wiz-country-uk")).toBeVisible();
    await expect(page.locator("#wiz-country-us")).toHaveCount(0);
  });
});

test.describe("Partners page is dark (gate ut-docs#6277 open)", () => {
  test("no partners page is built, routed or listed", async ({ request }) => {
    expect(distFiles().filter((f) => /(^|\/)partners(\.html|\/)/.test(f))).toEqual([]);
    expect(fs.existsSync(path.join(ROOT, "site/partners.html")), "the template lives outside site/ (publicDir copies site/ verbatim)").toBe(false);
    expect(routes().filter((r) => /\/partners(\.html)?$/.test(r.route)).map((r) => r.route)).toEqual([]);
    expect(read("dist/sitemap.xml")).not.toMatch(/\/partners\b/);
    for (const l of ["en-gb", "de-de"]) expect((await request.get(`/${l}/partners`, { maxRedirects: 0 })).status(), l).toBe(404);
  });

  test("nothing links to it: no contact-page link, no nav link, in any locale", async ({ request }) => {
    for (const l of LOCALES) {
      const html = await (await request.get(`/${l}/contact`)).text();
      expect(html, `/${l}/contact`).not.toMatch(/href="[^"]*\/partners["/?#]/);
    }
    const linking = textFiles().filter((f) => f.endsWith(".html") && /href="[^"]*\/partners["/?#]/.test(fs.readFileSync(path.join(DIST, f), "utf8")));
    expect(linking).toEqual([]);
  });

  // The contact page already names the German distributor (ut-docs#7250); what must
  // not ship is the partners PAGE's own copy from data/partners.json.
  test("the partners page's labels are not in the client dictionaries", () => {
    for (const f of ["site/i18n-data.js", "dist/i18n-data.js"]) expect(read(f), f).not.toMatch(/Our partners|See our partners|Unsere Partner|"(partners\.[a-z]+|meta\.partners\.[a-z]+|contact\.partners\.see)"/);
  });

  test("none of the partners page's own copy reaches the built site", () => {
    const partners = JSON.parse(read("data/partners.json")).partners;
    for (const p of partners) {
      const needles = [p.email, p.website, ...Object.values(p.text).flatMap((t) => [t.role, ...t.services]).map((x) => x.replace(/&/g, "&amp;"))];
      const hits = textFiles().filter((f) => { const t = fs.readFileSync(path.join(DIST, f), "utf8"); return needles.some((n) => t.includes(n)); });
      expect(hits, p.id).toEqual([]);
    }
  });
});
