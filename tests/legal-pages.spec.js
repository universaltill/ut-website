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
    await expect(page.locator("h1")).toHaveText("Privacy notice for the Universal Till apps");
    const body = await page.locator("article").innerText();
    expect(body).toContain("Version 1.4");
    expect(body).toContain("11442274");
    expect(body).toContain("ZC263752");
    await expect(page.locator('article a[href*="ico.org.uk"]').first()).toBeVisible();
    for (const flow of ["Till check-in", "Usage statistics", "Problem reports", "Diagnostic mode", "Paid-plan cloud sync", "Plugin marketplace", "Update checks", "Barcode lookup", "Payment providers", "The app stores"]) {
      await expect(page.locator("h3", { hasText: flow })).toHaveCount(1);
    }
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
    expect(body).toContain("your shop is the controller and we are the processor (section 5)");
    expect(body).not.toContain("DRAFT: needs owner approval");
    // A claimed or paired shop's check-in carries staff accounts (ut-docs#7634 review R1):
    // the notice must say so and must not keep the flat "never ... staff" promise in section 1.
    expect(body).toContain("staff accounts (user names, display names and roles, never PINs or passwords)");
    expect(body).not.toContain("The check-in never carries your sales, customers or items");
    expect(body).toContain("The check-in never carries your sales or customers. Your sales, customers and full item list go to our cloud only on a paid plan (section 5).");
    expect(body).not.toContain("We never send your sales, customers, staff or items");
    expect(body).not.toContain("Press Stop sending");
    await page.goto("/en-gb/legal/privacy/");
    await expect(page.locator('article a[href="/en-gb/legal/app-privacy/"]')).toHaveCount(1);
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

  test("universaltill.com/privacy, printed in the till notices, reaches the app privacy notice (ut-docs#7716 H1)", async () => {
    const cfg = JSON.parse(fs.readFileSync(path.join(process.cwd(), "site/staticwebapp.config.json"), "utf8"));
    const r = cfg.routes.find((x) => x.route === "/privacy");
    expect(r).toMatchObject({ redirect: "/en-gb/legal/app-privacy/", statusCode: 301 });
  });

  test("the in-app legal view has no Pricing or Get started route (ADR-0194 2.3, ut-docs#6398)", async ({ page }) => {
    await page.goto("/en-gb/app/legal/app-privacy/");
    await expect(page.locator("h1")).toHaveText("Privacy notice for the Universal Till apps");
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

// ut-docs#5325: the AI assistant connector sections are DRAFT until the owner
// signs off. Delete the DRAFT assertions then (legal-reviews/2026-11-19-connector-legal-5325.md).
test.describe("AI assistant connector legal sections (DRAFT, ut-docs#5325)", () => {
  for (const [slug, link] of [["privacy", "/en-gb/support/"], ["subscription-terms", "/en-gb/legal/privacy/"]]) {
    test(`${slug} has a DRAFT-marked AI assistant connector section`, async ({ page }) => {
      await page.goto(`/en-gb/legal/${slug}/`);
      await expect(page.locator("article h2", { hasText: "AI assistant connector" })).toHaveCount(1);
      const body = await page.locator("article").innerText();
      expect(body).toContain("DRAFT");
      expect(body).toContain("5325");
      // the link must sit inside the connector section, not elsewhere on the page
      const section = await page.locator("article").evaluate((el) => {
        const h = [...el.querySelectorAll("h2")].find((x) => x.textContent.includes("AI assistant connector"));
        let html = "";
        for (let n = h.nextElementSibling; n && n.tagName !== "H2"; n = n.nextElementSibling) html += n.outerHTML;
        return html;
      });
      expect(section).toContain(`href="${link}"`);
    });
  }
  test("privacy states the activation rules and the separate-controller point", async ({ page }) => {
    await page.goto("/en-gb/legal/privacy/");
    const body = await page.locator("article").innerText();
    expect(body).toContain("6-digit");
    expect(body).toContain("24 hours");
    expect(body).toMatch(/separate controller/i);
  });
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
    expect(body).toContain("dpa-v1.1");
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
  test("/en-gb/legal/dpa/ v1.1 describes online booking clients as the code handles them", async ({ page }) => {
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
    // ...and the limit is said: nothing can unseal the contact today (ut-docs#8679).
    expect(body).toContain("We cannot show or correct the sealed contact details by hand");
    // One backup figure, in clause 9.4 only (PR #127 / #8041 may change it).
    expect(body.match(/within 90 days/g) ?? []).toHaveLength(1);
  });

  test("privacy has the cloud-service section and links the DPA", async ({ page }) => {
    await page.goto("/en-gb/legal/privacy/");
    await expect(page.locator("h2", { hasText: "The Universal Till cloud service" })).toBeVisible();
    await expect(page.locator('article a[href="/en-gb/legal/dpa/"]')).toHaveCount(1);
    const privacy = await page.locator("article").innerText();
    expect(privacy).toMatch(/deleted after 90 days/);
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
    await expect(article).toContainText("Delete my Universal Till account");
    await expect(article).toContainText("copy of your data");
    await expect(article).toContainText("6 years");
    await expect(article.locator("table")).toHaveCount(1);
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
