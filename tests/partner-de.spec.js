// ut-docs#7250: the card naming our distributor in Germany on /<locale>/contact.
// Exact data only: no phone, no email, no link, no placeholder element.
import { expect, test } from "@playwright/test";

import { LOCALES, RTL, I18N } from "./helpers/locales.js";

// Business identity only: the address block has exactly these three lines plus country and VAT ID, no personal name (counsel 2026-12-08, data minimisation).
const LINES = ["HAAFT-IT", "Eisvogelweg 15", "54296 Trier"];
const card = (html) => {
  const m = html.match(/<article class="card" id="partner-de">([\s\S]*?)<\/article>/);
  return m ? m[1] : null;
};
const text = (h) => h.replace(/<[^>]+>/g, "|").replace(/\|+/g, "|").replace(/^\||\|$/g, "");

test.describe("#partner-de on /contact", () => {
  for (const locale of LOCALES) {
    test(`${locale}: card has the exact data, no link, no raw keys`, async ({ request }) => {
      const html = await (await request.get(`/${locale}/contact`)).text();
      const c = card(html);
      expect(c, "card exists").not.toBeNull();
      const t = text(c).split("|").map((s) => s.trim()).filter(Boolean);
      for (const l of LINES) expect(t).toContain(l);
      expect(t).toContain("USt-IdNr.:");
      expect(t).toContain("DE370378150");
      expect(c.match(/DE370378150/g)).toHaveLength(1);
      expect(c.match(/<p dir="ltr">HAAFT-IT<\/p>/g)).toHaveLength(1);
      expect(c.match(/<p[\s>]/g), "address block: 3 data lines, country, VAT ID; then the 2 text lines").toHaveLength(7);
      // two text lines under the address: what the distributor does, and who the contract is with
      expect(c).toMatch(/<\/address>\s*<p data-i18n="contact\.partnerde\.role">[\s\S]+?<\/p>\s*<p data-i18n="contact\.partnerde\.contract">[\s\S]+?<\/p>\s*$/);
      expect(c).toContain(locale === "de-de" ? "<p data-i18n=\"contact.partnerde.country\">Deutschland</p>" : "<p data-i18n=\"contact.partnerde.country\"");
      // no phone, no email, and no certification, approval, exclusivity, availability, agency or price claim (Germany is pilot-only; 2026-12-08 counsel record)
      expect(text(c)).not.toMatch(/\+\d|\d{3,}[ -]\d{3,}|@|zertifiz|certif|authori[sz]|autorisi|offiziell|official|exclusiv|exklusiv|approv|zulass|zugelassen|lizen|licen[cs]|steuerberat|rechtsberat|legal advice|tax advice|compliant|konform|available|verfügbar|\bTSE\b|KassenSichV|representative|Vertreter|Vertretung|in our name|in unserem Namen|Preis(?!liste)|price(?! list)|[€£$]\s?\d/i);
      expect(c).not.toMatch(/tel:|mailto:|<a[\s>]|<img|hidden|<!--/);
      expect(c).not.toMatch(/<p[^>]*>\s*<\/p>/);
      expect(text(c)).not.toMatch(/contact\.partnerde/);
      for (const l of LINES) expect(c).toContain(`<p dir="ltr">${l}</p>`);
      // card sits after #partners and before #security
      expect(html.indexOf('id="partners"')).toBeLessThan(html.indexOf('id="partner-de"'));
      expect(html.indexOf('id="partner-de"')).toBeLessThan(html.indexOf('id="security"'));
    });
  }

  test("en-gb: distributor heading, role line and contract line", async ({ request }) => {
    const c = card(await (await request.get("/en-gb/contact")).text());
    expect(c).toContain('<h3 data-i18n="contact.partnerde.t">Our distributor in Germany</h3>');
    expect(c).not.toMatch(/Our partner in Germany|cannot make contracts/);
    expect(c).toContain("not yet ready for fiscal use in Germany");
    expect(c).toContain("HAAFT-IT is our distributor for Germany. It handles sales, setup and local support for shops there, and looks after German regulatory matters for Universal Till, such as the fiscal requirements for tills. Universal Till is not yet ready for fiscal use in Germany: shops there use it only as a pilot next to their current till.");
    expect(c).toContain("HAAFT-IT is an independent business, not a branch of Task Runner Technology Ltd. Your Universal Till account and any paid plan are a contract with Task Runner Technology Ltd, and our terms and price list set what they include. Anything you order from HAAFT-IT itself, such as installation, hardware or on-site service, is a contract with HAAFT-IT.");
  });

  test("every locale without its own text shows the two lines in English, marked as fallback", async ({ request }) => {
    for (const l of LOCALES.filter((x) => x !== "en-gb" && x !== "de-de")) {
      const c = card(await (await request.get(`/${l}/contact`)).text());
      for (const [k, start] of [["role", "HAAFT-IT is our distributor for Germany\\."], ["contract", "HAAFT-IT is an independent business"]]) {
        if (!I18N[l]._fb.includes(`contact.partnerde.${k}`)) continue; // a human-reviewed translation has landed
        expect(c, `${l} ${k}`).toMatch(new RegExp(`<p data-i18n="contact\\.partnerde\\.${k}"><span lang="en" dir="ltr" data-i18n-fallback(="")?>${start}`));
      }
    }
  });

  test("de-de: German text, not wrapped in the English fallback span", async ({ request }) => {
    const c = card(await (await request.get("/de-de/contact")).text());
    expect(c).toContain('<h3 data-i18n="contact.partnerde.t">Unser Distributor in Deutschland</h3>');
    expect(c).toContain("HAAFT-IT ist unser Distributor (Vertriebspartner) für Deutschland. Das Unternehmen übernimmt dort Vertrieb, Einrichtung und Support vor Ort und kümmert sich für Universal Till um die regulatorischen Themen in Deutschland, zum Beispiel die steuerlichen Anforderungen an Kassensysteme. Universal Till ist in Deutschland noch nicht für den steuerlich relevanten Einsatz bereit: Geschäfte nutzen es dort nur im Pilotbetrieb neben ihrer bisherigen Kasse.");
    expect(c).toContain("HAAFT-IT ist ein eigenständiges Unternehmen und keine Niederlassung der Task Runner Technology Ltd. Ihr Universal-Till-Konto und ein kostenpflichtiger Tarif sind ein Vertrag mit der Task Runner Technology Ltd; was sie umfassen, regeln unsere Bedingungen und unsere Preisliste. Was Sie bei HAAFT-IT selbst beauftragen, zum Beispiel Installation, Hardware oder Service vor Ort, ist ein Vertrag mit HAAFT-IT.");
    expect(c).not.toMatch(/Unser Partner in Deutschland|weder Verträge/);
    expect(c).toContain("noch nicht für den steuerlich relevanten Einsatz bereit");
    expect(c).not.toContain("data-i18n-fallback");
    for (const k of ["t", "country", "role", "contract"]) expect(I18N["de-de"]._fb).not.toContain(`contact.partnerde.${k}`);
  });

  test("the statutory label keeps lang=de and the value is ltr", async ({ request }) => {
    for (const l of ["en-gb", "fr-fr"]) {
      const c = card(await (await request.get(`/${l}/contact`)).text());
      expect(c).toContain('<span lang="de" dir="ltr">USt-IdNr.:</span>');
      expect(c).toContain('<bdi dir="ltr">DE370378150</bdi>');
    }
  });

  for (const locale of RTL) {
    test(`${locale}: data lines are dir=ltr in the browser`, async ({ page }) => {
      await page.goto(`/${locale}/contact`);
      const ps = page.locator("#partner-de address p[dir=ltr]");
      await expect(ps).toHaveCount(3);
      for (const i of [0, 1, 2]) expect(await ps.nth(i).evaluate((e) => getComputedStyle(e).direction)).toBe("ltr");
    });
  }

  test("anchor lands below the sticky header (scroll-margin-top)", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/de-de/contact#partner-de");
    await page.waitForTimeout(300);
    const r = await page.evaluate(() => ({
      top: document.querySelector("#partner-de").getBoundingClientRect().top,
      header: document.querySelector("header").getBoundingClientRect().bottom,
    }));
    expect(r.top).toBeGreaterThanOrEqual(r.header);
  });

  for (const width of [320, 390]) {
    for (const locale of ["en-gb", "de-de", "ar-sa"]) {
      test(`${locale} at ${width}px: card content does not overflow, address not italic`, async ({ page }) => {
        await page.setViewportSize({ width, height: 800 });
        await page.goto(`/${locale}/contact`);
        const r = await page.evaluate(() => ({
          // this card's own content must fit its box (a wider grid column can come from other cards' mail buttons, not from this card)
          over: Math.max(0, ...[...document.querySelectorAll("#partner-de, #partner-de *")].map((e) => e.scrollWidth - e.clientWidth)),
          style: getComputedStyle(document.querySelector("#partner-de address")).fontStyle,
        }));
        expect(r.over).toBeLessThanOrEqual(0);
        expect(r.style).toBe("normal");
      });
    }
  }

  test("the privacy policy says what we publish about a named distributor, and why (legal Q3)", async ({ page }) => {
    await page.goto("/en-gb/legal/privacy/");
    const t = (await page.locator("article").innerText()).replace(/\s+/g, " ");
    expect(t).toContain("Distributors and partners we name on this website.");
    expect(t).toContain("business name, business address and VAT identification number");
    expect(t).toContain("Art. 6(1)(f) UK GDPR and EU GDPR");
    expect(t).toContain("We correct or remove it without undue delay");
  });
});
