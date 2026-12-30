// /<locale>/pricing (ut-docs#4963): every price comes from data/plan-prices.json,
// is in the raw HTML (no JavaScript needed), annual billing is shown before
// monthly, and nothing is claimed that is not live today.
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

import { FEATURE_GROUPS, differs, stepOf } from "../src/lib/planFeatures.ts";
import { LOCALES, LOCALE_INFO, ENGLISH, translated } from "./helpers/locales.js";

const ROOT = path.resolve(import.meta.dirname, "..");
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "plan-prices.json"), "utf8"));
const COUNTRY = { uk: "gb", us: "us", de: "de", eu: "eurozone" };
// ut-docs#6722: the URL locale is the country; ONE market per page, none for an unpriced locale.
// en-us -> us (ut-docs#7968) only once the data carries a US market (shipped dark: it does not).
const MARKET_OF = { "en-gb": "uk", "en-us": "us", "de-de": "de", "el-gr": "eu", "es-es": "eu", "fr-fr": "eu", "it-it": "eu", "pt-pt": "eu" };
const marketOf = (l) => (MARKET_OF[l] && DATA.countries[COUNTRY[MARKET_OF[l]]] ? MARKET_OF[l] : null);
const amountsOf = (key) => {
  const c = DATA.countries[key];
  return [...Object.values(PLAN).flatMap((code) => [c.annual_per_month_minor[code], c.monthly_minor[code], c.monthly_minor[code] * 10]), c.extra_location.monthly_minor, c.extra_location.annual_per_month_minor];
};
const PLAN = { plus: "local_plus", shop: "shop", pro: "pro", multi: "multi_location" };
const bcp47 = (l) => LOCALE_INFO.find((x) => x.url === l).bcp47;

// The same formatting rule as the page: digits per locale, no decimals for whole amounts.
const numLocale = (l) => (l === "fa-ir" ? bcp47(l) + "-u-nu-arabext" : bcp47(l) + "-u-nu-latn");
const money = (l, cur, minor) => {
  const v = minor / 100;
  const frac = Math.round(v) === v ? 0 : 2;
  return new Intl.NumberFormat(numLocale(l), { style: "currency", currency: cur, minimumFractionDigits: frac, maximumFractionDigits: frac }).format(v).replace(/[\u00a0\u202f]/g, " ");
};
const text = (html) => html.replace(/<script[\s\S]*?<\/script>/g, "").replace(/<style[\s\S]*?<\/style>/g, "").replace(/<[^>]+>/g, " ").replace(/&amp;/g, "&").replace(/\s+/g, " ");
const unescape = (s) => s.replace(/&nbsp;/g, " ");
// Intl uses no-break spaces; compare ignoring the difference.
const norm = (s) => unescape(s).replace(/[  ]/g, " ");

test.describe("/pricing: prices come from the data, in the raw HTML", () => {
  for (const locale of LOCALES) {
    test(`${locale}: 200, and every amount in the data appears exactly as computed`, async ({ request }) => {
      const res = await request.get(`/${locale}/pricing`);
      expect(res.status()).toBe(200);
      const html = await res.text();
      const body = norm(text(html));
      const mid = marketOf(locale);
      if (!mid) {
        expect(html, `${locale} has no priced market`).not.toContain("data-plan-price=\"plus\"");
        for (const key of Object.values(COUNTRY).filter((k) => DATA.countries[k])) for (const v of amountsOf(key)) expect(body, `${locale} must show no ${key} price`).not.toContain(money(locale, DATA.countries[key].currency, v));
        expect(body).not.toMatch(/[£€]\s?\d|\d\s?[£€]|\b(GBP|EUR)\b/);
        expect(html).not.toContain("data-tse");
        expect(html).not.toContain("data-effective-from");
        expect(html).toContain("mailto:hello@universaltill.com");
        expect(html).toContain('data-plan-price="local"');
        return;
      }
      // exactly ONE market panel, and it is this locale's
      expect([...html.matchAll(/data-market="([a-z]+)"/g)].map((m) => m[1]), locale).toEqual([mid]);
      const c = DATA.countries[COUNTRY[mid]];
      const panel = html.match(/<div class="price-market" data-market=[\s\S]*?(?=<p class="price-note" data-billing-note)/)[0];
      const ptext = norm(text(panel));
      for (const [p, code] of Object.entries(PLAN)) {
        expect(ptext, `${locale} ${mid} ${p} annual`).toContain(money(locale, c.currency, c.annual_per_month_minor[code]));
        expect(ptext, `${locale} ${mid} ${p} monthly`).toContain(money(locale, c.currency, c.monthly_minor[code]));
        expect(ptext, `${locale} ${mid} ${p} yearly total`).toContain(money(locale, c.currency, c.monthly_minor[code] * 10));
      }
      expect(ptext).toContain(money(locale, c.currency, c.extra_location.monthly_minor));
      expect(ptext).toContain(money(locale, c.currency, c.extra_location.annual_per_month_minor));
      // ut-docs#7299: no market has a plan-level TSE line; a market with tse_choice gets the
      // separate TSE price list under the plans; no amount until ut-docs records one.
      expect(c.tse_per_main_till, `${mid} must carry no plan-level TSE line`).toBeNull();
      if (c.tse_choice) {
        expect(panel).toContain("data-tse");
        const box = norm(text(panel.match(/<section class="price-tse" data-tse[^>]*>[\s\S]*?<\/section>/)[0]));
        expect(box).toContain("TSE");
        expect(box, "the TSE box names no amount").not.toMatch(/[£€]\s?\d|\d\s?[£€]|\b(GBP|EUR)\b/);
      } else {
        expect(html).not.toContain("data-tse");
      }
      // no other market's price is on the page (GBP vs EUR symbols never mix)
      const otherCur = c.currency === "GBP" ? "EUR" : "GBP";
      expect(body, `${locale} shows a ${otherCur} price`).not.toMatch(new RegExp(otherCur === "GBP" ? "£\\s?\\d|\\d\\s?£|GBP" : "€\\s?\\d|\\d\\s?€|EUR"));
      if (mid === "us") expect(body, "US page must not carry VAT wording").not.toMatch(/\bVAT\b/);
      if (mid === "eu") for (const v of amountsOf("de")) if (!amountsOf("eurozone").includes(v)) expect(body, `${locale} shows a German-only amount`).not.toContain(money(locale, "EUR", v));
      expect(body).toContain(new Intl.DateTimeFormat(numLocale(locale), { dateStyle: "long", timeZone: "UTC" }).format(new Date(DATA.effective_from + "T00:00:00Z")).replace(/[\u00a0\u202f]/g, " "));
    });
  }

  test("en-gb: the ladder, Enterprise talk-to-us, other countries not published", async ({ request }) => {
    const html = await (await request.get("/en-gb/pricing")).text();
    const t = norm(text(html));
    for (const n of ["Local", "Local Plus", "Shop", "Pro", "Multi-location", "Enterprise and chains"]) expect(t).toContain(n);
    expect(t).toContain("excl. VAT");
    expect(t).toContain("All prices exclude VAT");
    // ut-docs#8414 (PAngV 1: net prices only for an offer to businesses): said before the first price.
    expect(t).toContain("All prices exclude VAT. Our plans are sold to businesses only.");
    expect(t.indexOf("Our plans are sold to businesses only.")).toBeLessThan(t.indexOf("excl. VAT"));
    const de = norm(text(await (await request.get("/de-de/pricing")).text()));
    expect(de.indexOf("Our plans are sold to businesses only.")).toBeGreaterThan(-1);
    expect(de.indexOf("Our plans are sold to businesses only.")).toBeLessThan(de.indexOf("€"));
    expect(t).not.toContain("not published yet");
    expect(t).toContain("Not yet");
    expect(t).toContain("Free for one main till, with as many connected tills as you like.");
    expect(html).toContain('href="/en-gb/download"');
    expect(html).toContain('href="/en-gb/find-your-setup"');
    expect(html).toContain('href="/en-gb/legal/terms/"');
    expect(html).toContain('href="/en-gb/legal/privacy/"');
    expect(html).toContain("mailto:hello@universaltill.com");
  });

  test("en-gb: annual billing is shown before monthly on every paid plan, and the UK TSE line is absent", async ({ request }) => {
    const html = await (await request.get("/en-gb/pricing")).text();
    const uk = html.match(/<div class="price-market" data-market="uk"[\s\S]*?(?=<p class="price-note" data-billing-note)/)[0];
    const cards = uk.split('<article class="card price-card"').slice(1).filter((c) => /data-plan="(plus|shop|pro|multi)"/.test(c));
    expect(cards).toHaveLength(4);
    for (const c of cards) {
      expect(c.indexOf('data-billing="annual"')).toBeGreaterThan(-1);
      expect(c.indexOf('data-billing="annual"')).toBeLessThan(c.indexOf('data-billing="monthly"'));
    }
    expect(uk).not.toContain("data-tse");
    expect(uk).not.toMatch(/TSE/);
  });

  test("de-de: the TSE price list is separate from the plan cards: hardware, cloud, own TSE; no amount, no minimum term", async ({ request }) => {
    const html = await (await request.get("/de-de/pricing")).text();
    const de = html.match(/<div class="price-market" data-market="de"[\s\S]*?(?=<p class="price-note" data-billing-note)/)[0];
    const raw = de.match(/<section class="price-tse" data-tse[^>]*>[\s\S]*?<\/section>/)[0];
    const box = norm(text(raw));
    // Its own list after the plan grid, never inside a plan card.
    expect(de.indexOf('class="price-tse"')).toBeGreaterThan(de.lastIndexOf('data-plan="enterprise"'));
    expect([...raw.matchAll(/data-tse-kind="([a-z]+)"/g)].map((m) => m[1])).toEqual(["hw", "cloud", "own"]);
    expect(raw).toContain('href="mailto:hello@universaltill.com?subject=TSE%20prices%20(Germany)"');
    for (const card of de.match(/<article class="card price-card"[\s\S]*?<\/article>/g)) expect(card).not.toMatch(/TSE/);
    expect(box).toContain("TSE");
    // Legal-tier keys: English until a human approves the German text.
    if (!translated("de-de", "wiz.n.detsemin")) expect(box).toContain("A TSE is a separate product with its own prices: it is not part of any plan price. You can get a hardware TSE or a cloud TSE through us, or use your own TSE if it is one we support (ask us which). Fiscal use in Germany is not generally available yet: today it runs only for shops that have agreed it with us, so ask us before you rely on it.");
    if (!translated("de-de", "pricing.tse.hw")) expect(box).toContain("Hardware TSE (a USB or microSD device at your main till), a one-time purchase: price on request.");
    if (!translated("de-de", "pricing.tse.cloud")) expect(box).toContain("Cloud TSE (signs online, no device at the till), a yearly product: price on request.");
    if (!translated("de-de", "pricing.tse.own")) expect(box).toContain("Your own TSE, if it is one we support: no TSE price from us.");
    // Owner, 2026-12-08: never "we sell no TSE", never part of a plan, never free from us.
    expect(box).not.toMatch(/we (sell|charge) no|charge nothing|you buy your own|from a seller or provider|free TSE|TSE (is|for) free|kostenlose TSE/i);
    expect(box).not.toMatch(/managed|minimum term|Mindestlaufzeit|for each main till|[€]\s?\d|\d\s?[€]/i);
    expect(html).not.toMatch(/data-market="(uk|eu)"/);
  });
});

test.describe("/pricing: honesty", () => {
  test("no competitor names, no off-site backup claim, no certification claim, in any locale", async ({ request }) => {
    for (const locale of LOCALES) {
      const t = norm(text(await (await request.get(`/${locale}/pricing`)).text())).toLowerCase();
      for (const name of ["square", "lightspeed", "toast", "zettle", "epos now", "eposnow", "clover", "orderbird", "tillhub", "shopify pos", "revel", "vend", "booker"]) {
        expect(t, `${locale} mentions ${name}`).not.toMatch(new RegExp(`\\b${name}\\b`));
      }
      for (const m of t.matchAll(/backup/g)) expect(t.slice(m.index - 60, m.index + 80)).toContain("coming soon");
      expect(t).not.toMatch(/certified by|gobd-compliant|revisionssicher|audit-proof/);
    }
  });

  test("no amount is typed in the template or the pricing keys", async () => {
    const tpl = fs.readFileSync(path.join(ROOT, "site", "pricing.html"), "utf8");
    expect(tpl).not.toMatch(/[£€$]\s?\d/);
    expect(tpl).not.toMatch(/\d+[.,]\d\d\b/);
    for (const [k, v] of Object.entries(ENGLISH)) {
      if (!k.startsWith("pricing.") && !k.startsWith("meta.pricing.")) continue;
      expect(v, k).not.toMatch(/[£€$]\s?\d/);
      expect(v, k).not.toMatch(/\d+[.,]\d\d\b/);
    }
  });

  test("every pricing key is review: legal", async () => {
    const meta = JSON.parse(fs.readFileSync(path.join(ROOT, "i18n", "en.meta.json"), "utf8"));
    for (const k of Object.keys(meta)) {
      if (/^(meta\.)?pricing\./.test(k) && !/^pricing\.(market\.label|cta\.paid)$/.test(k)) expect(meta[k].review, k).toBe("legal");
    }
  });

  test("the only mailto is the allow-listed hello@ and no form or tracking script is on the page", async ({ request }) => {
    const html = await (await request.get("/en-gb/pricing")).text();
    const addrs = [...html.matchAll(/mailto:([^"?]+)/g)].map((m) => m[1]);
    expect(addrs.length).toBeGreaterThan(0);
    for (const a of addrs) expect(a).toBe("hello@universaltill.com");
    expect(html).not.toMatch(/<form|<input/);
  });
});

test.describe("/pricing: links and the picker", () => {
  test("every internal link on the page answers 200", async ({ request }) => {
    const html = await (await request.get("/en-gb/pricing")).text();
    const hrefs = new Set([...html.matchAll(/href="(\/[^"#?]*)"/g)].map((m) => m[1]).filter((h) => !/\.(css|svg|js)$/.test(h)));
    for (const h of hrefs) expect((await request.get(h)).status(), h).toBe(200);
  });

  test("no tabs or picker anywhere: one market per page, same with JavaScript on or off", async ({ page, browser }) => {
    for (const [locale, mid] of [["en-gb", "uk"], ["de-de", "de"], ["fr-fr", "eu"]]) {
      await page.goto(`/${locale}/pricing`);
      await expect(page.locator("[data-market]")).toHaveCount(1);
      await expect(page.locator(`[data-market="${mid}"]`)).toBeVisible();
      await expect(page.locator("[data-picker], button[data-for], .price-pick")).toHaveCount(0);
    }
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    const nojs = await ctx.newPage();
    await nojs.goto("/de-de/pricing");
    await expect(nojs.locator("[data-market]")).toHaveCount(1);
    await expect(nojs.locator('[data-market="de"]')).toBeVisible();
    await ctx.close();
  });

  // ut-docs#7968: runs once en-us is published AND the data has a US market (both dark today).
  test("en-us: prices are shown but there is no sign-up path and no UK-only claim (billing not live)", async ({ request }) => {
    test.skip(!LOCALES.includes("en-us") || !DATA.countries.us, "US market is dark (README: US market)");
    const html = await (await request.get("/en-us/pricing")).text();
    const body = text(html);
    expect(html).toContain("data-billing-soon-note");
    expect((html.match(/data-billing-soon(?!-)/g) || []).length).toBe(4);
    const grid = html.match(/<div class="grid price-grid">[\s\S]*?(?=<p class="price-note" data-billing-note)/)[0];
    expect(grid).not.toMatch(/find-your-setup|my\.universaltill\.com/);
    expect(grid).toMatch(/href="\/en-us\/download"/);
    expect(body).toMatch(/sales tax/);
    expect(body).not.toMatch(/Direct Debit|\bVAT\b|£/);
  });

  test("an unpriced locale shows free Local and Talk to us, no paid price", async ({ page }) => {
    for (const locale of LOCALES.filter((l) => !marketOf(l))) {
      await page.goto(`/${locale}/pricing`);
      await expect(page.locator('[data-market="none"]')).toBeVisible();
      await expect(page.locator('[data-plan-price="plus"], [data-plan-price="shop"], [data-plan-price="pro"], [data-plan-price="multi"]')).toHaveCount(0);
    }
  });

  test("Pricing is linked from the header and the footer of the home page in every locale", async ({ request }) => {
    for (const locale of LOCALES) {
      const html = await (await request.get(`/${locale}`)).text();
      expect(html).toContain(`href="/${locale}/pricing"`);
      expect((html.match(new RegExp(`href="/${locale}/pricing"`, "g")) || []).length).toBeGreaterThanOrEqual(2);
    }
  });
});

// Every width and engine-independent rule of the plan cards: one row = one line of buttons.
test.describe("/pricing: plan cards and comparison table", () => {
  const rowsOf = (page) => page.evaluate(() => {
    const rows = {};
    for (const card of document.querySelectorAll(".price-card")) {
      const c = card.getBoundingClientRect(), b = card.querySelector(".price-cta .btn").getBoundingClientRect();
      (rows[Math.round(c.top)] ??= []).push({ plan: card.dataset.plan, height: c.height, top: b.top, bottom: b.bottom });
    }
    return Object.values(rows);
  });
  for (const locale of ["en-gb", "de-de", ...LOCALES.filter((l) => LOCALE_INFO.find((x) => x.url === l).dir === "rtl")]) {
    for (const width of [1440, 1240, 1024, 768, 390]) {
      test(`${locale} ${width}px: equal cards, buttons on one line, no sideways scroll`, async ({ page }) => {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(`/${locale}/pricing`);
        const check = async () => {
          for (const row of await rowsOf(page)) for (const c of row) {
            expect(Math.abs(c.top - row[0].top), c.plan).toBeLessThan(1);
            expect(Math.abs(c.bottom - row[0].bottom), c.plan).toBeLessThan(1);
            expect(Math.abs(c.height - row[0].height), c.plan).toBeLessThan(1);
          }
          expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
        };
        await check();
        // A translation can be much longer than today's text: lengthen one card only.
        await page.evaluate(() => {
          const c = document.querySelector('.price-card');
          c.querySelector(".price-who").textContent = "Kassensystemverwaltung für Einzelhandelsgeschäfte mit Lagerverwaltung und Bestandsführung";
          c.querySelector(".btn").textContent = "Kostenlose Kassenanwendung jetzt herunterladen und ausprobieren";
        });
        await check();
      });
    }
  }

  for (const [width, sel] of [[1440, ".price-table thead th:nth-child(3)"], [390, ".price-table thead"]]) {
    test(`${width}px: the plan names stay at the top edge while the table scrolls`, async ({ page }) => {
      await page.setViewportSize({ width, height: 800 });
      await page.goto("/en-gb/pricing");
      await page.locator('[data-feature="phone"]').evaluate((e) => e.scrollIntoView({ block: "center", behavior: "instant" }));
      await expect.poll(async () => Math.round((await page.locator(sel).boundingBox()).y)).toBe(0);
    });
  }

  const ROWS = (market) => FEATURE_GROUPS.flatMap((g) => g.rows).filter((r) => !r.market || r.market === market);

  test("the table shows only rows where the plans differ, live ones first, one step up at a time", async ({ page }) => {
    await page.goto("/en-gb/pricing");
    const t = page.getByRole("table", { name: "What each plan adds" });
    await expect(t.getByRole("columnheader")).toHaveText(["Feature", "Local", "Local Plus", "Shop", "Pro", "Multi-location"]);
    await expect(t.locator(".pt-group")).toHaveText(["New with Local Plus", "New with Shop", "New with Pro", "New with Multi-location", "Coming"]);
    const rows = ROWS("uk").filter(differs);
    const shown = await t.locator("tr[data-feature]").evaluateAll((r) => r.map((x) => x.dataset.feature));
    expect([...shown].sort()).toEqual(rows.map((r) => r.id).sort());
    const order = shown.map((id) => rows.find((r) => r.id === id)).map((r) => (r.soon ? 10 : 0) + stepOf(r));
    expect(order).toEqual([...order].sort((a, b) => a - b));
    for (const r of rows) {
      const row = t.locator(`[data-feature="${r.id}"]`);
      await expect(row.locator('th[scope="row"]')).toHaveCount(1);
      const cells = await row.locator("td").allInnerTexts();
      expect(cells, r.id).toHaveLength(5);
      for (const [i, c] of cells.entries()) {
        expect(c.trim(), r.id).not.toBe("");
        if (r.soon && r.cells[i]) expect(c, r.id).toBe("Coming");
      }
    }
  });

  for (const width of [1440, 390]) {
    test(`${width}px: everything the plans share is in one box under a plain heading, each group closed; keyboard opens them`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      await page.goto("/en-gb/pricing");
      const same = ROWS("uk").filter((r) => !differs(r));
      const fold = page.locator(".price-same");
      await expect(fold.locator("> .same-head").getByRole("heading", { name: "Included in every plan" })).toBeVisible();
      await expect(page.locator("details.price-same, .price-same > summary")).toHaveCount(0);
      await expect(fold.locator("> .same-head")).toContainText(`${same.length} features`);
      expect((await fold.locator("li[data-feature]").evaluateAll((r) => r.map((x) => x.dataset.feature))).sort()).toEqual(same.map((r) => r.id).sort());
      await expect(fold.locator("details.same-group[open]")).toHaveCount(0);
      const group = fold.locator('[data-group="payments"]');
      await expect(fold.locator("details.same-group > summary")).toHaveCount(9);
      for (const s of await fold.locator("details.same-group > summary").all()) await expect(s).toBeVisible();
      await expect(page.locator('[data-feature="cash"]')).toBeHidden();
      await group.locator("> summary").focus();
      await page.keyboard.press("Space");
      await expect(page.locator('[data-feature="cash"]')).toBeVisible();
      expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);
    });
  }

  test("print opens every fold and closes it again after", async ({ page }) => {
    await page.goto("/en-gb/pricing");
    await page.evaluate(() => window.dispatchEvent(new Event("beforeprint")));
    await expect(page.locator('[data-feature="cash"]')).toBeVisible();
    await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
    await expect(page.locator('[data-feature="cash"]')).toBeHidden();
  });

  test("each card says what is new against the plan before it, in bold, and repeats nothing", async ({ page }) => {
    await page.goto("/en-gb/pricing");
    const seen = new Set();
    for (const [plan, lead, bold] of [
      ["plus", "Everything in Local.", ["Manage the shop from a browser", "Reports in your browser", "Cloud archive of day-end reports", "Online booking page"]],
      ["shop", "Everything in Local Plus.", ["Order tracking on the customer’s phone", "You + 2", "2 years", "One cloud catalogue for all tills", "Connect ChatGPT or Claude"]],
      ["pro", "Everything in Shop.", ["Your own website", "Online ordering", "Your own staff roles", "You + 5", "7 years"]],
      ["multi", "Everything in Pro.", ["Several locations in one account, each with its own catalogue", "20", "Shared catalogue for all locations", "Shared reports for all locations"]],
    ]) {
      const card = page.locator(`.price-card[data-plan="${plan}"]`);
      await expect(card.locator(".price-lead")).toHaveText(lead);
      expect((await card.locator(".price-feats strong").allInnerTexts()).sort(), plan).toEqual([...bold].sort());
      for (const li of await card.locator(".price-feats li").allInnerTexts()) { expect(seen.has(li), li).toBe(false); seen.add(li); }
    }
  });

  test("outside the UK the priced pages say paid plans are sold online in the UK only; the same pages link the merchant terms", async ({ page }) => {
    const NOTE = "Paid plans can be bought online in the United Kingdom only for now. Elsewhere, contact us.";
    for (const locale of LOCALES) {
      await page.goto(`/${locale}/pricing`);
      const note = page.locator("[data-uk-only]");
      if (!["de-de", "el-gr", "es-es", "fr-fr", "it-it", "pt-pt"].includes(locale)) { await expect(note, locale).toHaveCount(0); continue; }
      await expect(note, locale).toHaveText(NOTE);
      await expect(note.getByRole("link", { name: "contact us" })).toHaveAttribute("href", `/${locale}/contact`);
      expect(await note.evaluate((n) => !!(n.compareDocumentPosition(document.querySelector(".price-card")) & Node.DOCUMENT_POSITION_FOLLOWING))).toBe(true);
      for (const t of ["terms", "merchant-terms", "subscription-terms"]) await expect(page.locator(`.price-legal a[href="/${locale}/legal/${t}/"]`), locale).toHaveCount(1);
    }
  });

  test("no promise that we move the shop's data, and no hint of a public list of shops", async ({ request }) => {
    const main = text((await (await request.get("/en-gb/pricing")).text()).match(/<main>[\s\S]*<\/main>/)[0]);
    expect(main).not.toMatch(/we do it|we move|moving from|directory|get found|find(?:s)? your shop|listed/i);
  });

  test("what is coming is marked Coming on the cards, first on Pro", async ({ page }) => {
    await page.goto("/en-gb/pricing");
    const lines = (p) => page.locator(`.price-card[data-plan="${p}"] .price-feats li`).allInnerTexts();
    expect((await lines("pro")).slice(0, 2)).toEqual(["Your own website Coming", "Online ordering Coming"]);
    expect((await lines("multi")).filter((l) => /Coming$/.test(l))).toEqual(["Shared catalogue for all locations Coming", "Shared reports for all locations Coming"]);
    for (const p of ["local", "plus", "shop"]) expect((await lines(p)).join(" "), p).not.toContain("Coming");
  });

  test("no page or text offers Gemini: a shop's own Gemini cannot connect yet", async ({ request }) => {
    for (const locale of LOCALES) for (const page of ["pricing", "find-your-setup", "tour", ""]) {
      expect(await (await request.get(`/${locale}/${page}`)).text(), `${locale}/${page}`).not.toMatch(/gemini/i);
    }
    for (const dir of ["i18n", "i18n/held", "data"]) for (const f of fs.readdirSync(path.join(ROOT, dir)).filter((n) => n.endsWith(".json"))) {
      expect(fs.readFileSync(path.join(ROOT, dir, f), "utf8"), `${dir}/${f}`).not.toMatch(/gemini/i);
    }
  });

  test("the ? opens with the keyboard and has a name", async ({ page }) => {
    await page.goto("/en-gb/pricing");
    const row = page.locator('tr[data-feature="tracking"]');
    await expect(row.locator("summary")).toHaveAttribute("aria-label", "More about: Order tracking on the customer’s phone");
    await expect(row.locator("details p")).toBeHidden();
    await row.locator("summary").focus();
    await page.keyboard.press("Enter");
    await expect(row.locator("details p")).toBeVisible();
  });

  test("booking page from Local Plus, own website coming on Pro and up; UK VAT and Teya on the UK page only", async ({ page }) => {
    await page.goto("/en-gb/pricing");
    const cells = (id) => page.locator(`[data-feature="${id}"] td`).allInnerTexts();
    expect((await cells("bookingpage")).map((c) => /Not included/.test(c))).toEqual([true, false, false, false, false]);
    expect((await cells("website")).map((c) => c === "Coming")).toEqual([false, false, false, true, true]);
    await expect(page.locator('[data-feature="ukvat"], [data-feature="card"] img[alt="Teya"]')).toHaveCount(2);
    await page.goto("/de-de/pricing");
    await expect(page.locator('[data-feature="ukvat"], [data-feature="card"] img[alt="Teya"]')).toHaveCount(0);
  });

  test("a feature that is not live is only shown as Coming, and only where the Not yet list says so", () => {
    const soon = FEATURE_GROUPS.flatMap((g) => g.rows).filter((r) => r.soon).map((r) => r.id);
    expect(soon.sort()).toEqual(["bookingsync", "mobilesync", "ordering", "phone", "sharedcatalogue", "sharedreports", "webshop", "website"]);
    // Not served by the cloud, or switched off, on 2026-12-30: no row at all.
    const names = Object.entries(ENGLISH).filter(([k]) => k.startsWith("pricing.t.")).map(([, v]) => v).join("\n");
    expect(names).not.toMatch(/off-site|digital menu|allergen|loyalty|deliveroo|central catalogue|consolidated|purchase order|loyalty|rota\b/i);
  });

  test("German matters are on the German page only", async ({ request }) => {
    for (const locale of LOCALES) {
      const main = text((await (await request.get(`/${locale}/pricing`)).text()).match(/<main>[\s\S]*<\/main>/)[0]);
      if (locale === "de-de") { expect(main).toContain("TSE"); continue; }
      expect(main, locale).not.toMatch(/German|Deutschland|ألمانيا|\bTSE\b|DATEV|KassenSichV|DSFinV|Finanzamt|fiscal/i);
    }
    const uk = await (await request.get("/en-gb/pricing")).text();
    expect(uk.match(/<meta name="description"[^>]*>/)[0]).not.toMatch(/German/);
    expect(text(uk)).toMatch(/Cloud archive of day-end reports\s?:\s+7 years/);
    expect(text(await (await request.get("/de-de/pricing")).text())).toMatch(/Cloud archive of day-end reports\s?:\s+(?:10 years|10 Jahre)/);
  });
});
