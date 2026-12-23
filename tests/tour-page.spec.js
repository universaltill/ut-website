// ut-docs#7748: /en-gb/tour, an unlisted, noindex, phone-first tour page that
// is shared by link (WhatsApp, iMessage). English only, never in the sitemap,
// never linked from another page; prices come from the pricing data, never
// typed; the share card (Open Graph / Twitter) points at a real 1200x630 PNG.
import { devices, expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const DIST = path.join(ROOT, "dist");
const ORIGIN = "https://www.universaltill.com";
const URL = "/en-gb/tour";
const VIDEO = path.join(ROOT, "site/tour-assets/tour-demo.mp4");

const phone = (name) => {
  const { defaultBrowserType, ...ctx } = devices[name];
  return ctx;
};
const PHONES = {
  "iPhone 13": phone("iPhone 13"),
  "iPhone 15": phone("iPhone 15"),
  "Pixel 7": phone("Pixel 7"),
  "360x640": { viewport: { width: 360, height: 640 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 },
};

// The cookie banner is a fixed bottom bar; a visitor who has answered it no
// longer sees it, which is the state the sticky CTA is designed for.
async function answeredConsent(context) {
  await context.addInitScript(() => {
    try { localStorage.setItem("ut_consent", "granted|" + Date.now()); } catch (e) { /* ignore */ }
  });
}

const pngSize = (buf) => ({ w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) });

test.describe("/en-gb/tour", () => {
  test("answers 200 with and without the slash, noindex, self canonical, no hreflang", async ({ request }) => {
    for (const u of [URL, URL + "/"]) {
      const res = await request.get(u);
      expect(res.status(), u).toBe(200);
      const html = await res.text();
      expect(html).toContain('<meta name="robots" content="noindex">');
      expect(html).toContain(`<link rel="canonical" href="${ORIGIN}/en-gb/tour/">`);
      expect(html).not.toMatch(/hreflang=/);
      expect(html).toContain("<title>Universal Till: a quick tour</title>");
    }
  });

  test("is English only", async ({ request }) => {
    expect((await request.get("/de-de/tour/")).status()).toBe(404);
  });

  // The header's language pill leads to /<lang>/tour, which is a 404 for every
  // language but English, so this page hides it (review 2026-12-02).
  test("offers no language switch to a page that does not exist", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator("main .tour h1")).toBeVisible();
    for (const link of await page.locator('a[href*="/language"]').all()) await expect(link).toBeHidden();
  });

  test("is not in the sitemap or the SEO inventory", async ({ request }) => {
    const xml = await (await request.get("/sitemap.xml")).text();
    expect(xml).not.toContain("/tour");
    const inv = fs.readFileSync(path.join(DIST, "seo/inventory.json"), "utf8");
    expect(inv).not.toMatch(/\/en-gb\/tour\b/);
  });

  test("no other built page or llms file links to it or its assets", () => {
    const own = path.join(DIST, "en-gb/tour/index.html");
    const files = fs.readdirSync(DIST, { recursive: true })
      .filter((f) => /\.html$|^llms.*\.txt$/.test(f))
      .map((f) => path.join(DIST, f))
      .filter((f) => f !== own);
    expect(files.length).toBeGreaterThan(50);
    const hits = files.filter((f) => /\/en-gb\/tour\b|tour-assets\//.test(fs.readFileSync(f, "utf8")));
    expect(hits).toEqual([]);
  });

  test("carries the share card tags, absolute URLs, and a real 1200x630 PNG", async ({ request }) => {
    const html = await (await request.get(URL)).text();
    const meta = (attr, key) => {
      const m = html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`));
      return m && m[1];
    };
    const want = {
      "og:type": "website",
      "og:site_name": "Universal Till",
      "og:title": "Universal Till: a quick tour",
      "og:description": "A till app that runs on a device you already have. Free plan on your own hardware.",
      "og:url": `${ORIGIN}/en-gb/tour/`,
      "og:image": `${ORIGIN}/tour-assets/og.png`,
      "og:image:width": "1200",
      "og:image:height": "630",
      "og:image:alt": "The Universal Till sale screen on a phone, with a basket of demo items.",
      "og:locale": "en_GB",
    };
    for (const [k, v] of Object.entries(want)) expect(meta("property", k), k).toBe(v);
    expect(meta("name", "twitter:card")).toBe("summary_large_image");
    expect(meta("name", "twitter:title")).toBe(want["og:title"]);
    expect(meta("name", "twitter:description")).toBe(want["og:description"]);
    expect(meta("name", "twitter:image")).toBe(want["og:image"]);
    const og = await request.get("/tour-assets/og.png");
    expect(og.status()).toBe(200);
    expect(og.headers()["content-type"]).toBe("image/png");
    const body = await og.body();
    expect(pngSize(body)).toEqual({ w: 1200, h: 630 });
    expect(body.length).toBeLessThan(300_000);
  });

  test("the PDF and the page-1 PNG are served, noindex, and the link shows the real size", async ({ request, page }) => {
    const pdf = await request.get("/tour-assets/universal-till-tour.pdf");
    expect(pdf.status()).toBe(200);
    expect(pdf.headers()["content-type"]).toBe("application/pdf");
    expect(pdf.headers()["x-robots-tag"]).toBe("noindex");
    const bytes = (await pdf.body()).length;
    expect(bytes).toBeLessThan(3 * 1024 * 1024);
    const png = await request.get("/tour-assets/universal-till-tour.png");
    expect(png.status()).toBe(200);
    expect(pngSize(await png.body())).toEqual({ w: 1080, h: 1920 });
    await page.goto(URL);
    const links = page.locator('main a[href="/tour-assets/universal-till-tour.pdf"]');
    expect(await links.count()).toBeGreaterThan(0);
    for (const text of await links.allInnerTexts()) {
      const m = text.match(/PDF, ([\d.]+) MB/);
      expect(m, text).toBeTruthy();
      const shown = Number(m[1]) * 1024 * 1024;
      expect(Math.abs(shown - bytes) / bytes, text).toBeLessThan(0.1);
    }
  });

  for (const [name, ctx] of Object.entries(PHONES)) {
    test(`reads on a phone (${name}): no sideways scroll, no table, 16px text, 22px headings, 48px targets`, async ({ browser }, testInfo) => {
      const context = await browser.newContext(ctx);
      await answeredConsent(context);
      const page = await context.newPage();
      await page.goto(URL);
      // Phone Chromium widens the layout viewport to fit overflowing content, so
      // innerWidth alone can never catch sideways scroll: compare scrollWidth with
      // clientWidth AND the configured device width.
      const vw = page.viewportSize().width;
      const w = await page.evaluate(() => ({ scroll: document.documentElement.scrollWidth, client: document.documentElement.clientWidth }));
      expect(w.scroll, "scrollWidth vs clientWidth").toBeLessThanOrEqual(w.client);
      expect(w.scroll, "scrollWidth vs device width").toBeLessThanOrEqual(vw);
      await expect(page.locator("main table")).toHaveCount(0);
      const small = await page.evaluate(() => {
        const out = [];
        for (const el of document.querySelectorAll("main .tour *")) {
          const own = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
          if (!own || !el.getClientRects().length) continue;
          const fs = parseFloat(getComputedStyle(el).fontSize);
          if (fs < 16) out.push(`${el.tagName} ${fs}px "${el.textContent.trim().slice(0, 40)}"`);
        }
        return out;
      });
      expect(small).toEqual([]);
      const heads = await page.locator("main .tour h1, main .tour h2").evaluateAll((els) => els.map((e) => parseFloat(getComputedStyle(e).fontSize)));
      expect(heads.length).toBeGreaterThan(5);
      for (const h of heads) expect(h).toBeGreaterThanOrEqual(22);
      const tiny = await page.locator("main .tour a, main .tour button").evaluateAll((els) =>
        els.filter((e) => e.getClientRects().length).map((e) => ({ t: e.textContent.trim().slice(0, 30), r: e.getBoundingClientRect() }))
          .filter(({ r }) => r.width < 48 || r.height < 48).map(({ t, r }) => `${t} ${Math.round(r.width)}x${Math.round(r.height)}`));
      expect(tiny).toEqual([]);
      await page.screenshot({ path: testInfo.outputPath(`tour-${name.replace(/\W+/g, "-")}.png`), fullPage: true });
      await context.close();
    });
  }

  test("a Join the pilot button is always in view, and the resting bar never covers text", async ({ browser }) => {
    const context = await browser.newContext(PHONES["iPhone 13"]);
    await answeredConsent(context);
    const page = await context.newPage();
    await page.goto(URL);
    const cta = page.locator(".tour-cta a");
    await expect(cta).toHaveAttribute("href", "/en-gb/pilot");
    const inView = async (loc) => page.evaluate((el) => { const r = el.getBoundingClientRect(); return r.height > 0 && r.top >= 0 && r.bottom <= innerHeight; }, await loc.elementHandle());
    for (const y of [0, 0.5]) {
      await page.evaluate((f) => window.scrollTo({ top: (document.documentElement.scrollHeight - innerHeight) * f, behavior: "instant" }), y);
      expect(await inView(cta), `scroll ${y}`).toBe(true);
    }
    // Bar at rest (end of the wrapper): S7's last line ends above it.
    await page.evaluate(() => { const s8 = document.querySelector("#s8"); window.scrollTo({ top: s8.getBoundingClientRect().top + scrollY - innerHeight + 1, behavior: "instant" }); });
    const gap = await page.evaluate(() => {
      const last = [...document.querySelectorAll("#s7 li, #s7 p")].pop().getBoundingClientRect();
      return document.querySelector(".tour-cta").getBoundingClientRect().top - last.bottom;
    });
    expect(gap).toBeGreaterThanOrEqual(0);
    // At the very end the last section's own button is the one in view.
    await page.evaluate(() => window.scrollTo({ top: document.documentElement.scrollHeight, behavior: "instant" }));
    const s8cta = page.locator('#s8 a[href="/en-gb/pilot"]');
    await s8cta.scrollIntoViewIfNeeded();
    expect(await inView(s8cta)).toBe(true);
    await context.close();
  });

  test("images: webp, alt, width/height, lazy except the first", async ({ page }) => {
    await page.goto(URL);
    const imgs = await page.locator("main img").evaluateAll((els) => els.map((e) => ({ src: e.getAttribute("src"), alt: e.getAttribute("alt"), w: e.getAttribute("width"), h: e.getAttribute("height"), loading: e.getAttribute("loading") })));
    expect(imgs.length).toBe(7);
    imgs.forEach((i, n) => {
      expect(i.src).toMatch(/^\/tour-assets\/tour-[a-z-]+-phone\.webp$/);
      expect(i.alt?.trim().length).toBeGreaterThan(10);
      expect(Number(i.w)).toBeGreaterThan(0);
      expect(Number(i.h)).toBeGreaterThan(0);
      expect(i.loading).toBe(n === 0 ? "eager" : "lazy");
    });
  });

  test("first load on a phone is under 1 MB", async ({ browser }) => {
    const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 3 });
    const page = await context.newPage();
    await page.goto(URL, { waitUntil: "load" });
    await page.waitForTimeout(300);
    const total = await page.evaluate(() => [...performance.getEntriesByType("navigation"), ...performance.getEntriesByType("resource")].reduce((s, e) => s + (e.encodedBodySize || 0), 0));
    expect(total).toBeGreaterThan(10_000);
    expect(total).toBeLessThan(1_000_000);
    await context.close();
  });

  test("plan prices are the pricing page's own strings (no amount typed)", async ({ page }) => {
    await page.goto("/en-gb/pricing");
    const plans = ["local", "plus", "shop", "pro", "multi"];
    const live = {};
    for (const p of plans) {
      const card = page.locator(`.price-market[data-market="uk"] article[data-plan="${p}"]`);
      live[p] = {
        main: (await card.locator(`[data-plan-price="${p}"]`).innerText()).trim(),
        total: p === "local" ? null : (await card.locator('[data-billing="annual-total"]').innerText()).trim(),
        monthly: p === "local" ? null : (await card.locator('[data-billing="monthly"]').innerText()).trim(),
      };
    }
    const vat = (await page.locator(".price-intro").nth(1).innerText()).trim();
    const effective = (await page.locator(".price-eff").innerText()).trim();
    await page.goto(URL);
    const s5 = page.locator("#s5");
    await expect(s5).toContainText(vat);
    expect(vat).toBe("All prices exclude VAT. Our plans are sold to businesses only.");
    await expect(s5).toContainText(effective);
    for (const p of plans) {
      const card = s5.locator(`[data-tour-plan="${p}"]`);
      await expect(card).toHaveCount(1);
      expect((await card.locator("[data-tour-price=main]").innerText()).trim()).toBe(live[p].main);
      if (p === "local") continue;
      expect((await card.locator("[data-tour-price=monthly]").innerText()).trim()).toBe(live[p].monthly);
      // "(two months free)" is split off on the tour (legal copy), never reworded.
      const total = (await card.locator("[data-tour-price=total]").innerText()).trim();
      expect([live[p].total, live[p].total.replace(/ \(two months free\)$/, "")]).toContain(total);
      expect(total).toContain("excl. VAT");
    }
  });

  test("no forbidden claim words in the page text", async ({ page }) => {
    await page.goto(URL);
    const text = await page.locator("main").innerText();
    const head = await page.evaluate(() => [...document.querySelectorAll('meta[content], img[alt]')].map((e) => e.getAttribute("content") ?? e.getAttribute("alt")).join(" "));
    const words = [/\bbest\b/i, /\bfastest\b/i, /\bcheapest\b/i, /\beasiest\b/i, /\bunlimited\b/i, /\bforever\b/i, /no contract/i, /no fees/i, /commission/i, /never take a cut/i, /\bAI\b/, /appointment/i, /logbook/i, /Epos Now/i, /email receipt/i, /iPhone/, /iPad/, /App Store/, /Play Store/, /certified/i, /compliant/i, /HMRC-approved/i, /recommended by/i, /partner of/i, /trusted by/i];
    for (const w of words) {
      expect(text, String(w)).not.toMatch(w);
      expect(head, String(w)).not.toMatch(w);
    }
    // "only" is forbidden as a claim; the legal small print's own "only to say what works" is one allowed use,
    // and the VAT line's "sold to businesses only" (ut-docs#8414, who the net prices are for) is the other.
    const claims = await page.locator("main .tour > :not(.tour-smallprint)").allInnerTexts();
    expect(claims.join(" ").replace("Our plans are sold to businesses only.", "")).not.toMatch(/\bonly\b/i);
  });

  test("keeps the qualifiers next to their claims", async ({ page }) => {
    await page.goto(URL);
    await expect(page.locator("#s2")).toContainText("You provide the device, printer and scanner.");
    await expect(page.locator("#s2")).toContainText("Annual billing is paid up front. Plans renew automatically until you cancel.");
    await expect(page.locator("#s4")).toContainText("Card payments need a connection.");
    await expect(page.locator("#s4")).toContainText("A card machine that is not connected to the till works on its own connection; you record the payment on the till.");
    await expect(page.locator(".tour-smallprint")).toContainText("company number 11442274");
  });

  test("video slot renders only when the video file exists", async ({ page }) => {
    await page.goto(URL);
    if (fs.existsSync(VIDEO)) {
      const v = page.locator("main video");
      await expect(v).toHaveCount(1);
      await expect(v).toHaveAttribute("poster", /tour-demo-poster\.webp$/);
      expect(await v.getAttribute("autoplay")).toBeNull();
    } else {
      await expect(page.locator("main video")).toHaveCount(0);
      await expect(page.locator("main")).not.toContainText("Watch the");
    }
  });

  test("zero CSP violations", async ({ page }) => {
    await page.addInitScript(() => {
      window.__v = [];
      document.addEventListener("securitypolicyviolation", (e) => window.__v.push(e.violatedDirective + " " + e.blockedURI));
    });
    await page.goto(URL, { waitUntil: "load" });
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(500);
    expect(await page.evaluate(() => window.__v)).toEqual([]);
  });
});
