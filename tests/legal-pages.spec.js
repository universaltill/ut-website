import { I18N } from "./helpers/locales.js";
// ut-docs#1552: Impressum, privacy policy and terms of use pages, and the
// footer links to them from every page. Only en-gb has real page content
// right now (the pipeline's own-model translation workflow only targets
// src/content/blog/ so far, not this collection — same accepted degraded
// state as ut-docs#1292), so the other locales are checked for the
// honest-fallback state instead of a translated one. The footer LINK LABEL
// is a narrower exception: "foot.
// impressum" uses the bare term "Impressum" in every locale (not a
// translation — the DDG obligation's own name), so that one is checked for
// real content everywhere.
import fs from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

const SLUGS = ["impressum", "privacy", "terms"];
const HOME_PAGES = ["/en-gb", "/en-gb/download", "/en-gb/start", "/en-gb/pilot", "/en-gb/language"];

test.describe("footer legal links", () => {
  for (const path of HOME_PAGES) {
    test(`${path} footer links to Impressum, privacy and terms`, async ({ page }) => {
      await page.goto(path);
      for (const slug of SLUGS) {
        await expect(page.locator(`.foot-legal a[href="/en-gb/legal/${slug}/"]`)).toHaveCount(1);
      }
    });
  }

  test("/en-gb/blog (Astro-rendered) carries the same three footer links", async ({ page }) => {
    await page.goto("/en-gb/blog");
    // Locale-prefixed here (unlike the static site/*.html pages above),
    // because BaseLayout.astro routes every internal link through L() —
    // see the "stays in that locale" test below for why that matters.
    for (const slug of SLUGS) {
      await expect(page.locator(`.foot-legal a[href="/en-gb/legal/${slug}/"]`)).toHaveCount(1);
    }
  });

  // Regression test for a real review finding: an earlier draft hardcoded
  // these three links unprefixed on Astro pages, so clicking "Impressum"
  // from a German or Persian page silently ejected the reader into
  // en-gb (and, on fa-ir, out of RTL) via the /legal/* 301. Every other
  // link on this page already goes through BaseLayout's L() helper for
  // exactly this reason — these three must too.
  test("on a non-English Astro page, the footer legal links stay in that locale", async ({ page }) => {
    await page.goto("/de-de/blog");
    await expect(page.locator('.foot-legal a[href="/de-de/legal/impressum/"]')).toHaveCount(1);
    await expect(page.locator('.foot-legal a[href="/de-de/legal/privacy/"]')).toHaveCount(1);
    await expect(page.locator('.foot-legal a[href="/de-de/legal/terms/"]')).toHaveCount(1);
    // The label is the published list's text (legal-tier: English until a human approves it).
    await expect(page.locator('.foot-legal a[href="/de-de/legal/impressum/"]')).toHaveText(I18N["de-de"]["foot.impressum"]);
  });
});

test.describe("legal pages render", () => {
  for (const slug of SLUGS) {
    test(`/en-gb/legal/${slug} renders real content, not a fallback banner`, async ({ page }) => {
      await page.goto(`/en-gb/legal/${slug}`);
      await expect(page.locator("h1")).toBeVisible();
      // English is the source locale — it must never show the "isn't
      // translated yet" banner about itself.
      await expect(page.locator('[data-i18n="news.untranslated"]')).toHaveCount(0);
    });
  }

  test("/de-de/legal/impressum falls back to English content, honestly labelled", async ({ page }) => {
    await page.goto("/de-de/legal/impressum");
    await expect(page.locator("h1")).toBeVisible();
    // In the visitor's language: English is the binding version (ADR-0177 section 7).
    await expect(page.locator("[data-legal-english]")).toBeVisible();
    await expect(page.locator("[data-legal-english]")).toHaveText(I18N["de-de"]["site.legal_english_binding"]);
    await expect(page.locator("[data-legal-english]")).toHaveAttribute("role", "note");
    // The fallback body is forced ltr/en even though the page chrome
    // around it is de-de — same rule blog/[slug].astro already applies.
    const bodyLang = await page.locator("article div[lang]").getAttribute("lang");
    expect(bodyLang).toBe("en");
    // ut-docs#3268: the fallback must carry the same fix as en-gb, not a
    // stale pre-fallback copy.
    const body = await page.locator("article").innerText();
    expect(body).toContain("Farsid Mirza");
  });

  test("the Impressum names the current registered office and company number", async ({ page }) => {
    await page.goto("/en-gb/legal/impressum");
    const body = await page.locator("article").innerText();
    expect(body).toContain("82 A James Carter Road");
    expect(body).toContain("11442274");
    expect(body).toContain("support@universaltill.com");
    // ut-docs#1553 item 4 / ut-docs#3268: the owner-approved authorised
    // representative name, correctly spelled (a prior pass shipped
    // "Farsid", missing the h).
    expect(body).toContain("Farsid Mirza");
  });
});

// ut-docs#6063: the live-payments legal pack (Fable 5.2 review record, section 6).
test.describe("live-payments legal pages", () => {
  test("/en-gb/legal/subscription-terms/ loads with the registered office and version", async ({ page }) => {
    await page.goto("/en-gb/legal/subscription-terms/");
    await expect(page.locator("h1")).toHaveText("Subscription Terms (United Kingdom)");
    const body = await page.locator("article").innerText();
    expect(body).toContain("Version 1.0");
    expect(body).toContain("82 A James Carter Road");
    expect(body).toContain("11442274");
    expect(body).not.toContain("we email you a copy");
    // ut-docs#8258 / #8418 (owner 2026-12-23): no fee anywhere today, so 3.4 stays and the fee
    // delta (v1.1 edits to 3.1/3.4/10.1/14.4) is not published. Present tense, no "never".
    expect(body).toContain("3.4 There is no set-up fee, no fee per till and no fee on your card sales.");
    expect(body).not.toMatch(/platform fee|application fee|0\.2\s?%/i);
    expect(body).not.toMatch(/\[(VERSION|DATE|REGISTERED OFFICE|OWNER DECISION)/);
  });

  test("/en-gb/legal/refunds/ loads, with no yearly-renewal refund window", async ({ page }) => {
    await page.goto("/en-gb/legal/refunds/");
    await expect(page.locator("h1")).toHaveText("Refund and Cancellation Policy (United Kingdom)");
    await expect(page.locator("h2", { hasText: "14-day money-back on your first payment" })).toBeVisible();
    const body = await page.locator("article").innerText();
    expect(body).toMatch(/t refund renewals/);
    expect(body).not.toMatch(/after (each|every) (yearly )?renewal/i);
  });

  test("the terms and privacy pages point at them, and privacy has the billing section", async ({ page }) => {
    await page.goto("/en-gb/legal/terms/");
    await expect(page.locator('article a[href="/en-gb/legal/subscription-terms/"]')).toHaveCount(1);
    await expect(page.locator('article a[href="/en-gb/legal/refunds/"]')).toHaveCount(1);
    await page.goto("/en-gb/legal/privacy/");
    await expect(page.locator("h2", { hasText: "Billing and payments" })).toBeVisible();
    const privacy = await page.locator("article").innerText();
    expect(privacy).toContain("IP address");
    // UK GDPR Art. 13(2)(ca), in force 2026-06-19: the right to complain to the controller (ut-docs#6063).
    expect(privacy).toMatch(/right to complain to us/);
    expect(privacy).toMatch(/acknowledge it within 30 days/);
  });

  test("/en-gb/legal/app-privacy/ covers every app data flow with version, company and ICO (ut-docs#6398)", async ({ page }) => {
    await page.goto("/en-gb/legal/app-privacy/");
    await expect(page.locator("h1")).toHaveText("Privacy policy for the Universal Till apps");
    const body = (await page.locator("article").innerText()).replaceAll("\u2019", "'");
    expect(body).toMatch(/Version 1\.10 · 20\d\d-\d\d-\d\d/);
    // Legal read 14 and its addendum: what GitHub and Slack get, and that they do not work for us.
    expect(body).toContain("It holds only the report's own code, the till's software version, if one was chosen, one word from a fixed list for the area of the problem (such as “printing”), and where our staff find the report in our cloud.");
    expect(body).toContain("Neither GitHub nor Slack gets the code of your shop or your till, your text, your email address, the logs, the screenshots or the recording.");
    expect(body).toMatch(/Entries opened before \d{1,2} [A-Z][a-z]+ 20\d\d also hold the codes of the shop and the till, the time, the till's language and a short summary by our staff\./);
    expect(body).toContain("GitHub and Slack do not process it for us: they get only the details described in section 2, which name no shop, no till and no person.");
    expect(body).not.toContain("It holds the codes of the shop, the till and the report");
    // legal read 13: the policy the stores link says what stays after an account is deleted
    expect(body).toContain("for up to 90 days, and backups can hold deleted data for up to 90 days more. The account deletion page lists all of it.");
    // Conditional, only where the shop has it (ut-docs#8713, DPA v1.2).
    expect(body).toContain("only where printer set-up on my.universaltill.com is switched on for your shop");
    expect(body).toContain("Where the settings record is switched on for a shop, we also keep a record of each change");
    expect(body).toContain("For the shop data these features sync, your shop is the controller and we are the processor");
    // Owner answers 2026-12-31: every retention period is set, no drafting note is left.
    for (const kept of [
      "for no longer than 12 months after it is closed",
      "Today older ones are removed the next time any till sends diagnostic data or starts a session",
      "We keep the server logs for 14 days",
      "keep a till's reports for no longer than 12 months after that till last sent one",
      "We are the controller of a problem report.",
      "for up to 12 months, and the entry on GitHub, which holds none of the report's content",
      "Both are certified under the UK Extension to the EU-US Data Privacy Framework",
      "Nominatim (run by the OpenStreetMap Foundation)",
      "translate.universaltill.com",
      "delivered for us by Brevo",
      "Other plugins you install",
      "including problem reports with their files and diagnostic data, is stored by Microsoft Azure in France",
      "It is switched off in the app we publish.",
    ]) expect(body).toContain(kept);
    expect(body).not.toMatch(/[\[\]]|owner to confirm|set by the owner/i);
    // A problem report also carries the last steps, ticked by default (ut-docs#8757).
    expect(body).toContain("and, unless you untick it, the last steps taken on the till (the last 50 pages and buttons used, by anyone, never typed text)");
    // Interim wording: the cloud does not delete by itself yet, so the page must not say it does.
    expect(body).not.toMatch(/We delete a report, with|We delete the technical events 7 days|delete a till.s reports 12 months/);
    await expect(page.locator("h2", { hasText: "How we protect it" })).toHaveCount(1);
    expect(body).toContain("11442274");
    expect(body).toContain("ZC263752");
    await expect(page.locator('article a[href*="ico.org.uk"]').first()).toBeVisible();
    for (const flow of ["Till check-in", "Problem reports", "Diagnostic mode", "Paid-plan cloud sync", "Plugin marketplace", "Update checks", "Barcode lookup", "Address search", "Language list", "Payment providers and other plugins", "The app stores"]) {
      await expect(page.locator("h3", { hasText: flow })).toHaveCount(1);
    }
    // Usage statistics was never built: section removed, the rest renumbered with no gap.
    expect(body).not.toMatch(/usage statistics/i);
    const numbers = (await page.locator("article h3").allInnerTexts()).map((h) => h.match(/^(\d+A?)\./)?.[1]).filter(Boolean);
    expect(numbers).toEqual(["1", "1A", "2", "3", "4", "5", "6", "7", "8", "9"]);
    // The check-in shipped in 0.36.2 (ut-docs#6559, #7634): the notice states the shipped
    // facts, the exact switch label, and no longer claims the shop name is sent.
    expect(body).toContain("0.36.2");
    expect(body).toContain("Send usage facts");
    expect(body).not.toContain("planned: not in the released apps");
    expect(body).not.toContain("the shop name you chose");
    // v0.36.8 sends the shop name, till name and city (ut-docs#7716, legal record 2026-12-04 s.10 C1/C7):
    // the false "not sent" sentence must be gone and the facts, section 1A and the switch effect stated.
    expect(body).not.toContain("We do not send your shop name or the till");
    expect(body).toMatch(/shop name, the till.s name, your country and city/);
    // v1.4 corrections N1-N8 (ut-docs#8317, #7634; counsel record 2026-12-15): the three false
    // sentences are gone. The switch does NOT stop the names of a shop that is in an account,
    // has a paid plan or was registered by its operator; a full report carries quick-button
    // item names and barcodes; an operator-registered till sends the full report too.
    expect(body).not.toContain("The tills then stop sending your shop name, till name and city");
    expect(body).toContain("A till that registered on its own, in a shop that is not in an account and has no paid plan, also stops sending your shop name, till name and city.");
    // The balancing test must not say "not your staff" for a till the operator registered (it sends staff accounts).
    expect(body).toContain("for a till that registered on its own, in a shop that is not in an account and has no paid plan, the facts are about the till");
    expect(body).toContain("keeps sending the shop name and till name, because your account needs them; it stops sending the city and shop details");
    expect(body).toContain("For up to 30 days after you switch it off, a till may still check in when it starts, only to tell us you stopped.");
    expect(body).toContain("or you registered the till with us yourself (Reconnect, or Register as a new shop)");
    expect(body).toContain("your quick buttons (item names and barcodes)");
    expect(body).toContain("whether each account has a PIN (never the PIN)");
    expect(body).toMatch(/the till.s address on your local network/);
    expect(body).toContain("company name, the type of shop, its address (street, postcode and region)");
    expect(body).toContain("a fingerprint of the messages the till holds (not their text), and which of them were acknowledged");
    expect(body).toContain("A shop that is in a Universal Till account, or whose till you registered with us yourself, but has no paid plan sends only the set-up data listed in section 1; we hold it as your processor in the same way.");
    await expect(page.locator("h3", { hasText: "1A. Shop details you share" })).toHaveCount(1);
    expect(body).toContain("Share these details with Universal Till");
    // The location button ships with #7722 (legal record 2026-12-04 s.11 item 5): the old
    // "never sends us your position" sentence must be gone and the s.11.5 wording present.
    expect(body).not.toContain("Your till never sends us your position");
    expect(body).not.toContain("the till does not read your location.");
    expect(body).toMatch(/Your till sends us your position only if you press .Use my current location. \(in Settings > Shop details\)/);
    expect(body).toContain("once, to look up the address, and we do not keep it");
    expect(body).toContain("We keep only the address you confirm");
    // The notice-read receipt sentence (legal C6, checkin-notice-v4).
    expect(body).toMatch(/If a manager presses .I have read this. on the till.s notice, the till also tells us which version was read, in which language, on which screen, when, and that a manager pressed it\. It does not tell us who\./);
    expect(body).toContain("your shop is the controller and we are the processor (section 4)");
    expect(body).not.toContain("DRAFT: needs owner approval");
    // A claimed or paired shop's check-in carries staff accounts (ut-docs#7634 review R1):
    // the notice must say so and must not keep the flat "never ... staff" promise in section 1.
    expect(body).toContain("staff accounts (user names, display names and roles, never PINs or passwords)");
    expect(body).not.toContain("The check-in never carries your sales, customers or items");
    expect(body).toContain("The check-in never carries your sales or customers. Your sales, customers and full item list go to our cloud only on a paid plan (section 4).");
    expect(body).not.toContain("We never send your sales, customers, staff or items");
    expect(body).not.toContain("Press Stop sending");
    await page.goto("/en-gb/legal/privacy/");
    await expect(page.locator('article a[href="/en-gb/legal/app-privacy/"]')).toHaveCount(2);
    // The website policy says the same about reports, plugin status and GitHub/Slack as the app policy.
    const site = (await page.locator("article").innerText()).replaceAll("\u2019", "'");
    for (const t of ["We keep a problem report for no longer than 12 months after it is closed.", "keep a till's reports for no longer than 12 months after that till last sent one", "Legal basis: the shop's consent (Art. 6(1)(a))", "GitHub and Slack, in the United States, receive a few technical details about a problem report, such as its own code and the software version. They do not receive its content. Since 1 January 2027 they do not receive the code of a shop or a till either; a few older entries still hold them, as the privacy policy for the apps describes.", "Our cloud's own alerts to our staff about one shop, for example that a day's record is missing, go to GitHub with a scrambled reference in place of the shop's code. Only our staff can turn it back into the shop, inside our own system. The details are in the privacy policy for the apps."]) expect(site).toContain(t);
    // Legal read 14: 25 days to undo; who deleted a shop before the release keeps 30.
    expect(site).toMatch(/When a shop is deleted, we erase its data 25 days later \(30 days later if it was deleted before \d{1,2} [A-Z][a-z]+ 20\d\d\), except its sales reports, sales totals and fiscal records, which we keep for up to 10 years so that the shop can meet its record-keeping duties, and the acceptance and billing records above\./);
    expect(site).not.toMatch(/on\/off state|is held for the shop under the Data Processing Agreement/);
  });

  test("marketplace publisher terms and content guidelines are published, in force, with no draft marker (ut-docs#6400)", async ({ page }) => {
    await page.goto("/en-gb/legal/marketplace-terms/");
    await expect(page.locator("h1")).toHaveText("Marketplace publisher terms");
    let body = await page.locator("article").innerText();
    expect(body).toContain("Version 1.0 (marketplace-terms-v1.0)");
    for (const h of ["Who may publish", "Accepting these terms", "Reports and what we do with them", "Appeals", "Liability", "Law and disputes"]) {
      await expect(page.locator("h2", { hasText: h })).toBeVisible();
    }
    expect(body).toContain("law of England and Wales");
    expect(body).toContain("\u00a3250");
    expect(body).toContain("support@universaltill.com");
    await expect(page.locator('article a[href="/en-gb/legal/marketplace-content-guidelines/"]').first()).toBeVisible();

    await page.goto("/en-gb/legal/marketplace-content-guidelines/");
    await expect(page.locator("h1")).toHaveText("Marketplace content guidelines");
    const guide = await page.locator("article").innerText();
    expect(guide).toContain("Version 1.0 (marketplace-content-guidelines-v1.0)");
    for (const w of ["Malware", "Deception", "Illegal content", "Adult, gambling", "Harvesting personal data", "Bypassing app store billing or age rules", "Report this listing"]) {
      expect(guide).toContain(w);
    }
    await expect(page.locator("h2", { hasText: "Artificial intelligence" })).toBeVisible();
    await expect(page.locator('article a[href="/en-gb/legal/marketplace-terms/"]').first()).toBeVisible();

    expect(body).toContain("effective 2026-12-08");
    expect(guide).toContain("effective 2026-12-08");
    expect(body).toContain("confirm by reply that you accept");
    expect(body).toContain("gross negligence");
    // A published legal page carries no draft marker, placeholder, open point or bracket (ut-docs#6400).
    for (const text of [body, guide]) {
      for (const re of [/draft/i, /placeholder/i, /owner to (confirm|decide)/i, /open (legal )?question/i, /\bTODO\b|\bTBD\b|\bTBC\b|\bXX+\b/, /[\[\]{}<>]/]) {
        expect(text, `must not match ${re}`).not.toMatch(re);
      }
    }
  });

  test("the marketplace pages have a chrome-less in-app view", async ({ page }) => {
    for (const slug of ["marketplace-terms", "marketplace-content-guidelines"]) {
      await page.goto(`/en-gb/app/legal/${slug}/`);
      await expect(page.locator("h1")).toBeVisible();
      await expect(page.locator(".nav-actions")).toHaveCount(0);
    }
  });

  test("the unprefixed marketplace legal paths redirect to the English pages (ut-docs#6400)", async () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "site/staticwebapp.config.json"), "utf8"));
    for (const slug of ["marketplace-terms", "marketplace-content-guidelines"]) {
      const r = cfg.routes.find((x) => x.route === `/legal/${slug}`);
      expect(r).toMatchObject({ redirect: `/en-gb/legal/${slug}/`, statusCode: 301 });
    }
  });

  test("report library terms are published, in force, with no draft marker (ut-docs#5385)", async ({ page }) => {
    await page.goto("/en-gb/legal/report-library-terms/");
    await expect(page.locator("h1")).toHaveText("Report library terms");
    const body = await page.locator("article").innerText();
    expect(body).toContain("Version 1.1 (report-library-terms-v1.1)");
    expect(body).toContain("effective 2027-01-01");
    expect(body.replaceAll("\u2019", "'")).toContain("When we erase your shop's data, its shared reports are removed from the library.");
    expect(body).not.toContain("30 days after the shop is deleted");
    for (const h of ["What sharing does", "What you confirm", "Your rights and the licence you give", "Taking a report back, and removal by us", "What we record about you", "Liability and claims", "If you add a report from the library", "Changes, law and disputes"]) {
      await expect(page.locator("h2", { hasText: h })).toBeVisible();
    }
    expect(body).toContain("law of England and Wales");
    expect(body).toContain("support@universaltill.com");
    for (const slug of ["impressum", "merchant-terms", "marketplace-terms", "marketplace-content-guidelines", "privacy"]) {
      await expect(page.locator(`article a[href="/en-gb/legal/${slug}/"]`).first()).toBeVisible();
    }
    for (const re of [/draft/i, /placeholder/i, /owner to (confirm|decide)/i, /open (legal )?question/i, /\bTODO\b|\bTBD\b|\bTBC\b|\bXX+\b/, /[\[\]{}<>]/]) {
      expect(body, `must not match ${re}`).not.toMatch(re);
    }
  });

  test("report library terms have a chrome-less in-app view and an English fallback in other locales (ut-docs#5385)", async ({ page }) => {
    await page.goto("/en-gb/app/legal/report-library-terms/");
    await expect(page.locator("h1")).toBeVisible();
    await expect(page.locator(".nav-actions")).toHaveCount(0);
    await page.goto("/de-de/legal/report-library-terms/");
    await expect(page.locator("h1")).toHaveText("Report library terms");
    await expect(page.locator("[data-legal-english]")).toBeVisible();
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en-gb\/legal\/report-library-terms\/$/);
  });

  test("the unprefixed report library terms path redirects to the English page (ut-docs#5385)", async () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "site/staticwebapp.config.json"), "utf8"));
    const r = cfg.routes.find((x) => x.route === "/legal/report-library-terms");
    expect(r).toMatchObject({ redirect: "/en-gb/legal/report-library-terms/", statusCode: 301 });
  });

  test("universaltill.com/privacy, printed in the till notices, reaches the app privacy notice (ut-docs#7716 H1)", async () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "site/staticwebapp.config.json"), "utf8"));
    const r = cfg.routes.find((x) => x.route === "/privacy");
    expect(r).toMatchObject({ redirect: "/en-gb/legal/app-privacy/", statusCode: 301 });
  });

  test("the in-app legal view has no Pricing or Get started route (ADR-0194 2.3, ut-docs#6398)", async ({ page }) => {
    await page.goto("/en-gb/app/legal/app-privacy/");
    await expect(page.locator("h1")).toHaveText("Privacy policy for the Universal Till apps");
    await expect(page.locator('a[href*="pricing"], a[href*="find-your-setup"], a[href*="/plans"], .nav-actions')).toHaveCount(0);
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", "noindex");
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en-gb\/legal\/app-privacy\/$/);
    // links to other legal pages stay in the in-app view
    await expect(page.locator('article a[href="/en-gb/app/legal/privacy/"]').first()).toBeVisible();
  });

  test("a non-English locale serves the English legal text, labelled", async ({ page }) => {
    await page.goto("/de-de/legal/refunds/");
    await expect(page.locator("[data-legal-english]")).toBeVisible();
  });
});

// ut-docs#5325: the AI assistant connector sections in their final, published form
// (legal-reviews/2026-12-23-connector-legal-final-5325.md, checked against ut-cloud,
// ut-my-shop and ut-infra origin/main on 2026-12-23). The privacy section is in force;
// terms section 18 is version 1.1, published in advance under clause 15.1.
async function connectorSection(page) {
  return page.locator("article").evaluate((el) => {
    const h = [...el.querySelectorAll("h2")].find((x) => x.textContent.includes("AI assistant connector"));
    let html = "";
    let text = "";
    for (let n = h.nextElementSibling; n && n.tagName !== "H2"; n = n.nextElementSibling) {
      html += n.outerHTML;
      text += n.innerText + "\n";
    }
    return { heading: h.textContent.trim(), html, text };
  });
}

// A published legal text carries no draft marker, open point, bracket or card number.
function expectFinal(text) {
  for (const re of [/draft/i, /owner (to )?(approv|confirm|decide)/i, /open point/i, /not yet in force/i, /\bTODO\b|\bTBD\b|\bTBC\b/, /[\[\]]/, /5325|ut-docs#/]) {
    expect(text, `must not match ${re}`).not.toMatch(re);
  }
}

test.describe("AI assistant connector legal sections (final, ut-docs#5325)", () => {
  test("privacy: the connector section is in force, with no draft marker or open point", async ({ page }) => {
    await page.goto("/en-gb/legal/privacy/");
    const body = await page.locator("article").innerText();
    expect(body).not.toContain("once the owner approves the draft section below");
    expect(body).toContain("the billing of paid Universal Till plans and the optional AI assistant connector.");
    const s = await connectorSection(page);
    expect(s.heading).toBe("AI assistant connector");
    expectFinal(s.text);
    expect(s.html).toContain('href="/en-gb/support/"');
    expect(s.text).toContain("under the Data Processing Agreement linked above");
  });

  test("privacy: who can connect, which assistants, and the plan gate, as the code does it today", async ({ page }) => {
    await page.goto("/en-gb/legal/privacy/");
    const { text } = await connectorSection(page);
    // Plan gate (Fable B1): the account status is "active" during a running free trial and
    // during Stripe's retry window, so the connector works then; it stops at lapse.
    expect(text).toContain("only a shop on the Shop plan or a higher plan, or on a free trial of one, can use it, while that plan or trial is active");
    expect(text).not.toContain("with an active subscription, can use it");
    expect(text).toMatch(/or your plan or free trial ends, the assistant.s next request is refused/);
    expect(text).toContain("You can connect only an assistant that we have added to our list and switched on.");
    // True whatever the state of the open-client pilot switches for our own test shop (Fable B2).
    expect(text).toContain("we refuse a connection to your shop that does not match an entry");
    expect(text).toContain("Before we add an assistant, we may try it in our own test shop only.");
    expect(text).toContain("Today the companies on our list are Anthropic (Claude), OpenAI (ChatGPT) and Google (Gemini).");
    // The ChatGPT and Gemini entries are bound to our own test apps today (Fable B3).
    expect(text).toContain("The ChatGPT and Gemini entries are still being tested and may not connect with your account yet.");
    // The activation code is not a credential on its own (OpenAI guideline 4.2(b) note).
    expect(text).toContain("The code is not a password");
    expect(text).toContain("the person who allowed it is still the shop owner or a manager");
    expect(text).toContain("6-digit");
    expect(text).toContain("24 hours");
    expect(text).toContain("5 wrong attempts");
    // The directory path exists in code but no production client uses it: conditional only.
    expect(text).toMatch(/If an assistant starts the connection from its own app or directory/);
    // No undefined "review", no unenforced promise to update before a new company is added (Fable S3, S7).
    expect(text).not.toContain("after reviewing it");
    expect(text).not.toContain("Before we add an assistant from a company not named here");
  });

  test("privacy: the data classes it covers, the recipients and the transfers (Art 13(1)(e),(f))", async ({ page }) => {
    await page.goto("/en-gb/legal/privacy/");
    const { text } = await connectorSection(page);
    expect(text).toContain("currency, language and tags");
    expect(text).toMatch(/each staff member.s name, with the value of their sales and refunds/);
    expect(text).toContain("Tell your staff before you allow this.");
    expect(text).toContain("The connector has no customer records to offer today");
    expect(text).toContain("That company is not our processor or sub-processor");
    expect(text).toContain("outside the UK and the European Economic Area");
    expect(text).not.toContain("This version of the connector offers no customer or staff data");
    expect(text).not.toContain("Anthropic and OpenAI are in the United States");
    expect(text).not.toMatch(/we do not control and are not responsible/i);
  });

  test("privacy: what we record, how long, and the user's controls match the code", async ({ page }) => {
    await page.goto("/en-gb/legal/privacy/");
    const { text } = await connectorSection(page);
    // Audit trail: ids, counts, outcomes; never arguments, results or conversation text.
    expect(text).toContain("never holds the arguments the assistant sent, what we returned, or the text of your conversation");
    // The browser address is a service-log line, not an audit-trail field.
    expect(text).toMatch(/our service logs record the browser.s IP address/);
    // Retention: proposals 90 d from creation; connection record 7 d after it could no longer be
    // used (revocation does not shorten it); audit trail 365 d (AUDIT_RETENTION_DAYS unset).
    expect(text).toContain("A suggested change is deleted 90 days after it was made");
    expect(text).toContain("at most about 37 days after it was disconnected or last used");
    expect(text).toContain("never more than about 97 days after it was created");
    expect(text).toContain("The audit trail is kept for 365 days");
    expect(text).not.toContain("about 7 days after the connection has ended");
    // my. labels: Disconnect on an active connection, Revoke on one still waiting for its code.
    expect(text).toContain("Disconnect");
    expect(text).not.toContain("choose Revoke. The connection stops working at once");
  });

  test("subscription terms: section 18 is version 1.1, published in advance, with no draft marker", async ({ page }) => {
    await page.goto("/en-gb/legal/subscription-terms/");
    const body = await page.locator("article").innerText();
    expect(body).toContain("Version 1.1 · published 2026-12-23");
    expect(body).toContain("Version 1.0 · effective 2026-11-12");
    expect(body).toMatch(/Section 18 is new in version 1\.1/);
    expect(body).toContain("at least 31 days after we send it");
    expect(body).not.toContain("it is not part of version 1.0 and is not in force");
    // Which version a business accepted is the recorded one (clause 15.3), whichever it is (Fable S1).
    expect(body).toContain("The version your business accepted is the one we recorded when you ordered (clause 15.3)");
    expect(body).toContain("If your business accepted version 1.1, it applies from your acceptance.");
    const s = await connectorSection(page);
    expect(s.heading).toBe("18. AI assistant connector");
    expectFinal(s.text);
    expect(s.html).toContain('href="/en-gb/legal/privacy/"');
    expect(s.text).toContain("We charge no separate fee for the connector");
    expect(s.text).toContain("Shop plan or a higher plan");
    // 18.1 scope (Fable S2): from first switch-on, and afterwards for data read while it was on.
    expect(s.text).toContain("applies to a shop from the moment its connector is first switched on");
    expect(s.text).toContain("still applies to data an assistant read while it was on");
    expect(s.text).not.toContain("applies to a shop only while its connector is switched on");
    // 18.2 (Fable B1): no false "refused during a trial or after a failed payment".
    expect(s.text).toContain("or a free trial of one, and only while that plan or trial is active");
    expect(s.text).toContain("Clause 5.1 applies to the connector like the rest of your plan.");
    expect(s.text).not.toMatch(/during a trial, after a failed payment/);
    expect(s.text).not.toContain("even though clause 5.1");
    // 18.5 (Fable S3): one plain duty sentence.
    expect(s.text).toContain("Before you let an assistant read data about your staff or your customers, you need your own lawful basis and must tell them.");
    expect(s.text).not.toContain("Providers such as Anthropic and OpenAI are in the United States");
    expect(s.text).not.toMatch(/acceptance .* is recorded/i);
  });
});

// ut-docs#5325 (Fable B3): the support page must not promise that every listed assistant
// connects with a customer's own account today.
test("support: the connector steps name what is still being tested, and the plan rule", async ({ page }) => {
  await page.goto("/en-gb/support/");
  const body = await page.locator("article").innerText();
  expect(body).toContain("ChatGPT and Gemini are on our list but still being tested, so they may not connect with your account yet.");
  expect(body).not.toContain("such as Claude, ChatGPT or Gemini, to your shop");
  expect(body).toContain("It needs the Shop plan or a higher plan, or a free trial of one");
});

// ut-docs#3264 / #6124: Merchant Terms v1.0, the DPA and the cloud-service privacy section
// (Fable 5.2 review C1-C8). Not published until the owner says so on ut-docs#3264.
test.describe("merchant terms, DPA and cloud privacy", () => {
  test("/en-gb/legal/merchant-terms/ carries its own identifier and keeps no unbuilt promise", async ({ page }) => {
    await page.goto("/en-gb/legal/merchant-terms/");
    await expect(page.locator("h1")).toHaveText("Merchant Terms of Service");
    const body = await page.locator("article").innerText();
    expect(body).toContain("merchant-terms-v1.0");
    expect(body).toContain("82 A James Carter Road");
    // C1: no emailed copy is built; reg 9(3) is met by a stored, printable page.
    expect(body).not.toMatch(/send that version to the email address/);
    expect(body).toMatch(/save or print it/);
    // C5: off-site backup is not built (#5066).
    expect(body).not.toMatch(/backup and sync/);
    // C6: no page lists supported versions.
    expect(body).not.toMatch(/publish which versions can connect/);
    // C7: no German managed-TSE minimum term in v1.0.
    expect(body).not.toMatch(/12 months per activated|TSE running, and billed/);
    // C2/C4: points to the Subscription Terms and shares one liability limit.
    await expect(page.locator('article a[href="/en-gb/legal/subscription-terms/"]')).toHaveCount(1);
    await expect(page.locator('article a[href="/en-gb/legal/dpa/"]')).toHaveCount(1);
    expect(body).toContain("This is one limit for everything we supply to you, including under the Subscription Terms.");
    expect(body).not.toMatch(/\[(VERSION|DATE)/);
  });

  test("/en-gb/legal/dpa/ names its identifier, the controller carve-out and the sub-processors", async ({ page }) => {
    await page.goto("/en-gb/legal/dpa/");
    await expect(page.locator("h1")).toHaveText("Data Processing Agreement");
    const body = await page.locator("article").innerText();
    expect(body).toContain("dpa-v1.2");
    // Problem reports are ours as controller, in the DPA as in the privacy pages.
    expect(body).toContain("Problem reports you send us from a till are no longer covered by this agreement");
    expect(body).not.toMatch(/problem reports you choose to send us/);
    expect(body).toContain("For a shop that accepted an earlier version, we do not rely on these two corrections, or on the change for problem reports, until 30 days after our notice of this version was received");
    expect(body).not.toContain("dpa-v1.0");
    expect(body).toMatch(/Where we are a controller, not your processor/);
    for (const name of ["Microsoft Azure", "Brevo"]) expect(body).toContain(name);
    // GitHub is not a sub-processor while the organisation is on the Free plan (ut-docs#3264, #5555).
    expect(body).not.toContain("GitHub");
    await expect(page.locator('article a[href="/en-gb/legal/merchant-terms/"]')).toHaveCount(1);
  });

  // ut-docs#8683 (gate G6 of legal-reviews/2026-12-22-online-booking-privacy-notice.md):
  // v1.1 describes people who book online and their data, as ut-cloud
  // internal/bookinghost does it, and promises nothing the product can't do.
  test("/en-gb/legal/dpa/ describes online booking clients as the code handles them", async ({ page }) => {
    await page.goto("/en-gb/legal/dpa/");
    const body = await page.locator("article").innerText();
    expect(body).toContain("people who book an appointment on your online booking page");
    for (const field of ["first name", "full name", "phone number", "email address", "version of the booking privacy notice"]) expect(body).toContain(field);
    // Contact sealed with the shop's key; cleared about a day after the visit (ContactGrace 24 h, hourly sweep); entry 90 days (RowRetention).
    expect(body).toMatch(/sealed with your shop.s key/); // the page renders a typographic apostrophe
    expect(body).toMatch(/about a day \(at most about 25 hours\)/);
    expect(body).toMatch(/90 days after the appointment/);
    // The network address is used in memory for request limits, never stored with the booking.
    expect(body).toMatch(/used only in memory to limit requests/);
    // No messages are sent and staff cannot read the contact today: no promise of either.
    expect(body).not.toMatch(/we (send|email|text) (them|people who book|your clients)/i);
    expect(body).not.toMatch(/you can (see|read|view) (their|the client's|the) contact/i);
    // Help with a client's request is by hand on request, not a product feature.
    expect(body).toMatch(/by hand/);
    // ...and the limit is said: without contact access we may not be able to unseal the contact (ut-docs#8679).
    expect(body).toContain("We may not be able to show or correct the sealed contact details");
    // One backup figure, in clause 9.4 only (PR #127 / #8041 may change it).
    expect(body.match(/within 90 days/g) ?? []).toHaveLength(1);
  });

  test("privacy has the cloud-service section and links the DPA", async ({ page }) => {
    await page.goto("/en-gb/legal/privacy/");
    await expect(page.locator("h2", { hasText: "The Universal Till cloud service" })).toBeVisible();
    await expect(page.locator('article a[href="/en-gb/legal/dpa/"]')).toHaveCount(1);
    const privacy = await page.locator("article").innerText();
    expect(privacy).toMatch(/deleted after 90 days/);
    expect(privacy).toMatch(/names and addresses of printers a till finds on the shop.s network/);
  });

  // The de-de and tr-tr copies would be English duplicates of en-gb (canonical en-gb), so all three go to en-gb.
  test("the addresses tills link (cloud-terms) are redirected to the English Merchant Terms", async () => {
    const fs = await import("node:fs");
    const config = JSON.parse(fs.readFileSync(new URL("../site/staticwebapp.config.json", import.meta.url), "utf8"));
    for (const lang of ["en-gb", "de-de", "tr-tr"]) {
      const r = config.routes.find((x) => x.route === `/${lang}/legal/cloud-terms`);
      expect(r?.redirect).toBe("/en-gb/legal/merchant-terms/");
    }
  });
});

// ut-docs#6399: the page the app's About screen links to for deleting a
// Universal Till ID (Apple 5.1.1(v)). It must exist at both addresses, say
// how to ask and what is kept, and stay free of checkout in the in-app view.
test.describe("account deletion page (ut-docs#6399)", () => {
  test("/en-gb/legal/account-deletion/ is live with the steps, a contact route and the retention table", async ({ page }) => {
    const res = await page.goto("/en-gb/legal/account-deletion/");
    expect(res?.status()).toBe(200);
    await expect(page.locator("h1")).toContainText("Delete your Universal Till account");
    const article = page.locator("article");
    await expect(article.locator('a[href="mailto:support@universaltill.com"]').first()).toBeVisible();
    await expect(article).toContainText("choose Delete my account");
    await expect(article).toContainText("copy of your data");
    await expect(article).toContainText("6 years");
    await expect(article.locator("table")).toHaveCount(1);
    // version 1.1: the person does it, the 15 rows of ut-cloud's
    // docs/account-deletion-table.md and one of the website's own
    await expect(article).toContainText(/Version 1\.1 · 20\d\d-\d\d-\d\d/);
    await expect(article.locator('a[href="https://my.universaltill.com/en-gb/account/delete"]')).toBeVisible();
    await expect(article.locator("table tbody tr")).toHaveCount(16);
    // the login service's history stays for a time and is named wherever the page says "deleted"
    const rows = article.locator("table tbody tr");
    await expect(rows.nth(0)).toContainText(/Deleted, except the login service.s history in the next row/);
    await expect(rows.nth(1)).toContainText("No later than 90 days after your account is erased");
    await expect(article.getByRole("row", { name: /^Backups\. They can still hold data/ })).toContainText("Within 90 days after the data was deleted");
    await expect(article).toContainText(/is deleted after the 25 days, except the login service.s history of it \(see the table\)\./);
    await expect(article).toContainText(/keep your account.s ID for as long as those records are kept/);
    await expect(article).toContainText("We delete the registration when you ask: write to support@universaltill.com. We are switching on automatic deletion, about 13 months after the till last checked in.");
    await expect(article).toContainText("they cannot be downloaded");
    await expect(article).toContainText("If you signed in with Apple, or do not know that address, write from any address");
    await expect(article).toContainText("90 days after each connection");
    await expect(article).toContainText("or accepted the Merchant Terms of Service (version, language, time and where it was accepted)");
    await expect(article).toContainText("To get the kept sales records of a shop you owned");
    await expect(article).toContainText("If you ever signed in with Apple, also remove Universal Till from your Apple account");
    await expect(article).not.toContainText("Email us from the address on your account and ask for it to be deleted");
    await expect(article).not.toContainText(/30[ -]day/);
    // no placeholders, no unproven claims
    const text = (await article.innerText()).toLowerCase();
    for (const bad of ["{support_mailbox}", "[[", "owner to confirm", "certified", "iso 27001", "soc 2"]) {
      expect(text).not.toContain(bad);
    }
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(0);
  });

  test("the in-app twin exists, has no Pricing or sign-up, and canonicals to the normal page", async ({ page }) => {
    const res = await page.goto("/en-gb/app/legal/account-deletion/");
    expect(res?.status()).toBe(200);
    await expect(page.locator("article[data-app-legal]")).toContainText("support@universaltill.com");
    await expect(page.locator('a[href*="pricing"], a[href*="/start"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en-gb\/legal\/account-deletion\/$/);
    await expect(page.locator('meta[name="robots"][content*="noindex"]')).toHaveCount(1);
  });

  test("the privacy policy keeps what the deletion page says it keeps", async ({ page }) => {
    await page.goto("/en-gb/legal/privacy/");
    const article = page.locator("article");
    await expect(article.getByText("It is kept for 6 years after the contract ends, then deleted.")).toHaveCount(2);
    await expect(article).not.toContainText("at least 6 years after the contract ends");
    await expect(article).toContainText("fiscal records, which we keep for up to 10 years");
    await expect(article).toContainText("Backups can hold it for up to 90 days more. Legal basis: our legitimate interest in running the sign-in service until its history can be cleared (Art. 6(1)(f)).");
    await expect(article).toContainText(/a scrambled form of your account.s ID, no name or email, for 6 years/);
  });

  // The privacy policy and the app privacy notice link to the deletion page
  // (ut-docs#6399), on the web and in the in-app view.
  for (const slug of ["privacy", "app-privacy"]) {
    test(`${slug} links to the account deletion page`, async ({ page }) => {
      await page.goto(`/en-gb/legal/${slug}/`);
      await expect(page.locator('article a[href="/en-gb/legal/account-deletion/"]').first()).toBeVisible();
      await page.goto(`/en-gb/app/legal/${slug}/`);
      await expect(page.locator('article a[href="/en-gb/app/legal/account-deletion/"]').first()).toBeVisible();
    });
  }
});
