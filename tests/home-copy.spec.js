// ut-docs#4203 — homepage copy, slice 1. Hero, "Why shops switch", "Free means
// free", "Switch this afternoon" and the closing call to action, in every
// locale: checked on the raw prerendered response (what a crawler sees) and in
// the rendered page. Expectations come from site/i18n.js, not typed twice.
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
// A TSE line of ours, in English or German (ut-docs#7299: none exists).
const MANAGED_TSE = /managed (fiscal device|TSE)|TSE line|verwaltete[rn]? TSE|TSE-Zeile|per month[^.]*for each main till|Monate Mindestlaufzeit|-month minimum per activated/i;
import { I18N, translated } from "./helpers/locales.js";
const LOCALES = Object.keys(I18N);
const ORDER = ["hero", "why", "free", "switch", "solutions", "tour", "payments", "manage", "hardware", "plugins", "get-started", "about", "faq", "close"];
const decode = (s) => s.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">");

test("no hero promises a cancel-any-month term without 'monthly billing'", () => {
  expect(I18N["en-gb"]["hero.lede"]).toContain("on monthly billing");
  for (const l of LOCALES) expect(I18N[l]["hero.lede"], l).not.toMatch(/Cancel any month|Jeden Monat kündbar|İstediğiniz ay iptal|任意一个月都可取消|هر ماه که خواستید لغو/);
});

// Translations of these promises that a person approved, word for word. A changed
// translation fails here until its new text is approved and pinned.
const APPROVED = {
  // Owner, 2026-12-30 (ut-docs#8895; ut-docs legal-reviews/2026-12-30-arabic-website-legal-texts-8895.md)
  "ar-sa": {
    "why.payments.d": "SumUp أو Stripe أو أي جهاز بطاقات مستقل: استخدم من يقدّم لك أفضل سعر. لا نأخذ أي نسبة من إيراداتك.",
    "wiz.q.card.hint": "لا نأخذ أي نسبة من مدفوعات بطاقاتك.",
    "faq.a5": "نعم. نحن لا ندخل في مسار أموالك: استخدم أي جهاز بطاقات مستقل وأي معالج مدفوعات.",
    "pilot.where.de": "ألمانيا: Universal Till غير معتمد بعد للاستخدام الضريبي في ألمانيا (لا يوجد TSE). التجربة هناك تشغيل موازٍ إلى جانب نقطة بيعك الحالية، التي تبقى نقطة بيعك القانونية.",
    "pricing.vat": "جميع الأسعار لا تشمل ضريبة القيمة المضافة. خططنا تُباع للأنشطة التجارية فقط.",
  },
};

// Legal string set of 2026-12-23 (ut-docs#8418 owner decision (b), #8258, #8414, #8415;
// Fable review 2026-12-16 E4, E7, E10). No "never" about a cut or fee: a regional
// card service may carry one later, so the promise is present tense only. No
// assurance that a shadow run keeps a shop compliant. Net prices say who they are for.
test("fee, VAT and pilot wording: present tense, business-only, no compliance assurance", () => {
  const en = I18N["en-gb"];
  expect(en["why.payments.d"]).toBe("SumUp, Stripe or any standalone card machine: use whoever gives you the best rate. We take no cut of your takings.");
  expect(en["wiz.q.card.hint"]).toBe("We take no cut of your card payments.");
  expect(en["faq.a5"]).toBe("Yes. We do not sit in your money flow: use any standalone card machine and any processor.");
  expect(en["pricing.vat"]).toBe("All prices exclude VAT. Our plans are sold to businesses only.");
  expect(en["pilot.where.de"]).toMatch(/next to your current till, which stays your legal till\.$/);
  for (const l of LOCALES) {
    // Legal-tier keys ship in English until a human reviewer approves a translation against this
    // English. Until then every locale must show exactly the English, so an old translated promise
    // ("nie", "asla", ...) cannot survive. When an approved translation arrives, pin it in APPROVED.
    const want = (k) => (translated(l, k) ? APPROVED[l]?.[k] : undefined) ?? en[k];
    for (const k of ["why.payments.d", "wiz.q.card.hint", "faq.a5", "pilot.where.de"]) expect(I18N[l][k], `${l} ${k}`).toBe(want(k));
    expect(I18N[l]["pilot.where.de"], `${l} pilot.where.de`).not.toMatch(/keeps your shop compliant|rechtskonform/i);
    if (!/sales tax/i.test(I18N[l]["pricing.vat"])) expect(I18N[l]["pricing.vat"], `${l} pricing.vat`).toBe(want("pricing.vat"));
  }
  for (const f of ["site/index.html", "site/pilot.html"]) {
    const html = fs.readFileSync(path.join(ROOT, f), "utf8");
    expect(html, f).not.toMatch(/We never take a cut|We never sit in your money flow|keeps your shop compliant/);
  }
});

test("the dict has the new keys and none of the retired ones", () => {
  for (const l of LOCALES) {
    for (const k of ["free.title", "free.body", "free.pay", "free.cta", "switch.title", "switch.body", "switch.side", "switch.pro", "close.title", "close.cta", "close.talk", "why.hardware.t", "why.exit.d"]) {
      expect(I18N[l][k], `${l} ${k}`).toBeTruthy();
    }
    for (const k of ["why.contracts.t", "why.contracts.d", "why.data.t", "why.data.d"]) expect(I18N[l][k], `${l} ${k}`).toBeUndefined();
  }
});

for (const locale of LOCALES) {
  const D = I18N[locale];

  test(`${locale}: raw response carries the new home copy in order`, async ({ request }) => {
    const html = await (await request.get(`/${locale}`)).text();
    const h1 = decode(html.match(/<h1[^>]*>([\s\S]*?)<\/h1>/)[1]);
    expect(h1).toBe(D["hero.title"]);
    const ids = [...html.matchAll(/<section\s+(?:id="([\w-]+)"\s+)?class="([^"]*)"/g)].map((m) => m[1] || (m[2].includes("hero") ? "hero" : ""));
    expect(ids.filter((i) => ORDER.includes(i))).toEqual(ORDER);
    // Scoped to the new CTAs themselves: the header's nav link alone would satisfy a bare href match.
    for (const k of ["hero.cta1", "free.cta", "close.cta"]) {
      expect(html, k).toMatch(new RegExp(`<a\\b(?=[^>]*data-i18n="${k.replace(".", "\\.")}")(?=[^>]*href="/${locale}/find-your-setup")`));
    }
    const close = html.slice(html.indexOf('<section id="close"'));
    expect(close.slice(0, close.indexOf("</section>"))).toContain('href="mailto:support@universaltill.com"');
  });

  test(`${locale}: page structure, links and wording`, async ({ page }) => {
    await page.goto(`/${locale}`);
    await expect(page.locator("h1")).toHaveText(D["hero.title"]);
    await expect(page.locator("#why .card")).toHaveCount(4);
    for (const id of ["free", "switch", "close"]) await expect(page.locator(`#${id}`)).toHaveCount(1);
    const ids = await page.locator("main > section").evaluateAll((ss) => ss.map((s) => s.id || "hero"));
    expect(ids).toEqual(ORDER);
    for (const sel of ['a[data-i18n="free.cta"]', 'a[data-i18n="close.cta"]']) {
      await expect(page.locator(sel)).toHaveAttribute("href", `/${locale}/find-your-setup`);
    }
    await expect(page.locator('#close a[href="mailto:support@universaltill.com"]')).toHaveCount(1);
    await expect(page.locator("#close .btn.primary.big")).toHaveCount(1);
    if (locale === "de-de") {
      // ut-docs#7299: no plan carries a TSE line, so no published German copy may state one.
      for (const k of ["why.hardware.d", "why.exit.d"]) if (translated(locale, k)) expect(D[k], k).not.toMatch(MANAGED_TSE);
      // A free claim in Germany must name the legally required TSE (UWG §5).
      if (translated(locale, "free.pay")) expect(D["free.pay"]).toContain("TSE");
    }
    // no horizontal overflow at phone width
    await page.setViewportSize({ width: 360, height: 740 });
    const over = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
    expect(over).toBeLessThanOrEqual(0);
  });
}

// ut-docs#5253 — a subscription is a contract (CAP code / UWG); the only term
// promise is "no minimum term on monthly billing". No key may say "no contract".
test("no dict value in any locale claims 'no contract'", () => {
  const re = /no[- ]contracts?\b|contract[- ]free|without (a )?contract|kein(e|en)? Vertr|ohne Vertrag|vertragsfrei|sözleşme(siz| yok| gerekm)|(无|没有|无需|免|不签)合同|بدون (نیاز به )?قرارداد|قرارداد(ی)? ندارد(?!ن)/i;
  for (const l of LOCALES) for (const [k, v] of Object.entries(I18N[l])) expect(String(v), `${l} ${k}`).not.toMatch(re);
});

test("en-gb and de-de carry the monthly-billing wording; the FAQ says a German shop also needs a TSE, separate from the plans", () => {
  const en = I18N["en-gb"];
  for (const k of ["faq.a2", "meta.home.desc", "start.lede"]) expect(en[k], k).toContain("no minimum term on monthly billing");
  // ut-docs#7299: the "is it really free" answer names the TSE a German shop needs besides its plan (UWG §5).
  expect(en["faq.a2"]).toContain("In Germany you also need a TSE (certified fiscal security device): a separate product, not part of any plan price.");
  // These German claims are legal-tier keys: they are checked whenever the German text is
  // published (a human approved it); until then the page shows the English text.
  if (translated("de-de", "faq.a2")) {
    expect(I18N["de-de"]["faq.a2"]).toContain("TSE");
    expect(I18N["de-de"]["faq.a2"]).not.toMatch(MANAGED_TSE);
  }
});

// ut-docs#7299: no plan carries a TSE line, so there is no Germany exception to "no minimum
// term". Owner, 2026-12-08: a TSE is a separate product (ours or the shop's own supported one);
// no key may say we sell none, that a plan includes one, or that we supply one free.
test("no English key states a managed TSE, a TSE price or a TSE minimum term", () => {
  const en = I18N["en-gb"];
  expect(en["hero.lede"]).toContain("No minimum term on monthly billing. No card-machine tie-in.");
  expect(en["start.lede"]).toMatch(/no minimum term on monthly billing\.$/);
  expect(en["meta.home.desc"]).toMatch(/no minimum term on monthly billing\.$/);
  expect(en["why.exit.d"]).toBe("No minimum term on monthly billing: cancel any month and take all your data with you, free.");
  for (const k of ["hero.lede", "why.exit.d", "start.lede", "meta.home.desc"]) expect(en[k], k).not.toMatch(/certified|compliant|TSE|Germany/i);
  for (const [k, v] of Object.entries(en)) expect(String(v), k).not.toMatch(MANAGED_TSE);
  for (const [k, v] of Object.entries(en)) expect(String(v), k).not.toMatch(/we (sell|charge) no|charge nothing for|you buy your own|from a seller or provider|includes? a TSE|free TSE|TSE (is|for) free/i);
  for (const k of ["wiz.price.tse", "wiz.price.tsemin", "wiz.r.defiscal", "wiz.n.deowndevice"]) expect(k in en, k).toBe(false);
  // The plan data (a byte copy of ut-docs) carries no plan-level TSE line.
  const de = JSON.parse(fs.readFileSync(path.join(ROOT, "data/plan-prices.json"), "utf8")).countries.de;
  expect(de.tse_per_main_till).toBeNull();
  expect(de.tse_choice).toMatchObject({ bundled_in_plans: false });
  expect(en["why.exit.t"]).toBe("No tie-in on your plan.");
});

test("the English fallback text in index.html and start.html equals the en-gb dict", () => {
  const en = I18N["en-gb"];
  const index = fs.readFileSync(path.join(ROOT, "site/index.html"), "utf8");
  const start = fs.readFileSync(path.join(ROOT, "site/start.html"), "utf8");
  expect(decode(index.match(/<meta name="description"[^>]*content="([^"]*)"/)[1])).toBe(en["meta.home.desc"]);
  expect(decode(index.match(/data-i18n="hero\.lede">([\s\S]*?)<\/p>/)[1])).toBe(en["hero.lede"]);
  expect(decode(index.match(/data-i18n="why\.exit\.t">([\s\S]*?)<\/h3>/)[1])).toBe(en["why.exit.t"]);
  expect(decode(index.match(/data-i18n="why\.exit\.d">([\s\S]*?)<\/p>/)[1])).toBe(en["why.exit.d"]);
  expect(decode(index.match(/data-i18n="faq\.a2">([\s\S]*?)<\/p>/)[1])).toBe(en["faq.a2"]);
  expect(decode(start.match(/data-i18n="start\.lede">([\s\S]*?)<\/p>/)[1])).toBe(en["start.lede"]);
});
