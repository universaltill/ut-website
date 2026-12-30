// ut-docs#8732, owner decision 2026-12-24: the website promises "free", never
// "free forever". "Never charged per till" became "free for one main till" (proposed 2026-12-30). Follow-up of the legal text
// batch of 2026-12-23 (ut-docs legal-reviews/2026-12-23-legal-text-batch.md).
// File-level checks over every source the site is built from, in every locale:
// the dictionaries (incl. held ones), the plain-HTML pages, the generated
// i18n-data.js, the Astro pages and templates, and the long-form content.
import { expect, test } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { I18N } from "./helpers/locales.js";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");
const LOCALES = Object.keys(I18N);

// "Forever" / "for life" / "always free" / "not changing" in the languages the site ships or may ship
// (the last ones found by the independent legal pass: the same time promise in other words). Kept to
// phrases that carry a duration promise: bare 永远 or همیشه also mean "never" or
// "always" and would match ordinary sentences.
export const FOREVER = /\bforever\b|\bfor ever\b|\blifetime\b|für immer|lebenslang|pour toujours|para siempre|de por vida|per sempre|para sempre|vitalíci|sonsuza|ömür boyu|selamanya|seumur hidup|永久免费|永远免费|终身免费|永久免費|برای همیشه|إلى الأبد|للأبد|مدى الحياة|για πάντα|δια βίου|\bnot changing\b|\balways free\b|\bfree for life\b|immer kostenlos|dauerhaft kostenlos|toujours gratuit|siempre gratis|sempre grátis|sempre gratuit|her zaman ücretsiz|voor altijd/i;
// A long-form text (blog, help, legal) may use "forever" for something else; there only
// a "free ... forever" pricing promise in one sentence is banned.
const FREE_FOREVER = /\bfree\b[^.!?\n]{0,80}\bforever\b|\bforever\b[^.!?\n]{0,30}\bfree\b/i;

const walk = (dir, exts) => {
  const out = [];
  for (const e of fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true })) {
    const rel = path.join(dir, e.name);
    if (e.isDirectory()) out.push(...walk(rel, exts));
    else if (exts.some((x) => e.name.endsWith(x))) out.push(rel);
  }
  return out;
};
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), "utf8");

test("no dictionary value in any published locale promises 'forever'", () => {
  for (const l of LOCALES) for (const [k, v] of Object.entries(I18N[l])) {
    if (k === "_fb") continue;
    expect(String(v), `${l} ${k}`).not.toMatch(FOREVER);
  }
});

test("no string file under i18n/ (published, held, English source) promises 'forever'", () => {
  for (const f of walk("i18n", [".json"])) {
    if (f.endsWith(".meta.json") || f.endsWith("locales.json") || f.endsWith(".locale.json")) continue;
    for (const [k, v] of Object.entries(JSON.parse(read(f)))) expect(String(v), `${f} ${k}`).not.toMatch(FOREVER);
  }
});

test("no site page, generated dictionary, Astro page or template promises 'forever'", () => {
  const files = [...walk("site", [".html"]), "site/i18n-data.js", ...walk("src/pages", [".astro"]), ...walk("src/layouts", [".astro"]), ...walk("src/templates", [".html"])];
  // Report the matched words and their context, not the whole file.
  for (const f of files) expect(read(f).match(new RegExp(`.{0,60}(?:${FOREVER.source}).{0,20}`, "i"))?.[0] ?? null, f).toBeNull();
});

test("no long-form content promises 'free forever'", () => {
  for (const f of walk("src/content", [".md", ".mdx"])) expect(read(f).match(FREE_FOREVER)?.[0] ?? null, f).toBeNull();
});

test("the three pricing keys say 'free', and one main till is free with its connected tills", () => {
  const en = I18N["en-gb"];
  // ADR-0251 section 5: the free plan covers one recording till, so the qualifier stays.
  expect(en["cta.lede"]).toBe("Free for a single till. Download it today.");
  expect(en["faq.a2"]).toMatch(/^Yes\. The till itself is free on your own hardware: open source under the MIT licence, no monthly fee for the core\./);
  expect(en["pluginspage.desc"]).toBe("Every plugin listed here is free to download and install from GitHub. Universal Till may also offer paid official plugins, which simply wouldn't be listed on this page.");
  expect(en["pluginspage.intro"]).toBe("Every plugin listed here is free, open source, and downloadable directly from GitHub — no account, no marketplace, no payment required. The marketplace (in the app) is a one-click convenience layer on top of the same public releases linked below. Universal Till may also offer separate paid official plugins in future — those just wouldn't appear on this page.");
  const us = JSON.parse(read("i18n/held/en-us.json"));
  expect(us["faq.a2"]).toMatch(/^Yes\. The till itself is free on your own hardware: open source under the MIT license, no monthly fee for the core\./);
  // PROPOSED 2026-12-30 (ADR-0251 section 5), replaces "never charged per till" (ut-docs#8732).
  const NEW = "Free for one main till, with as many connected tills as you like.";
  expect(en["why.hardware.d"]).toContain(NEW);
  expect(en["pricing.lede"]).toContain(NEW);
  expect(en["free.body"]).toMatch(/all in the free plan, on one main till and as many connected tills as you like\.$/);
  expect(en["wiz.r.multi"]).toBe("Several locations in one account.");
  expect(read("src/pages/[...lang]/tour.astro")).toContain(NEW);
  for (const f of ["i18n/en.json", "i18n/held/en-us.json", "site/index.html", "site/pricing.html", "src/pages/[...lang]/tour.astro"]) expect(read(f), f).not.toMatch(/(?:never )?charged per till/i);
  // Translator notes must not ask Weblate for the old promise.
  const meta = JSON.parse(read("i18n/en.meta.json"));
  for (const k of ["cta.lede", "faq.a2", "pluginspage.desc", "pluginspage.free"]) expect(JSON.stringify(meta[k]), k).not.toMatch(/forever/i);
});
