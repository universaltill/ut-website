// Keys of features that are shipped dark (README "Shipped dark"). They stay in
// i18n/en.json (the translation source, so Weblate can translate ahead and the
// build-time renderers have them), but site/i18n-data.js, the client dictionaries
// every page loads, drops them while their feature is off, so no dark copy is
// served. Each switch-on turns its keys back on with no extra step.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { partnersPageEnabled } from "./partners-gate.mjs";

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "..");

/** US market (ut-docs#7968): shown only once data/plan-prices.json carries a us row. */
export const DARK_US_KEYS = ["wiz.o.country.us", "wiz.price.soon", "pricing.market.us", "pricing.cta.soon", "pricing.soon.note"];
/** Partners page (ut-docs#7969): shown only while scripts/lib/partners-gate.mjs is on. */
export const DARK_PARTNER_KEYS = ["meta.partners.title", "meta.partners.desc", "partners.title", "partners.lede", "partners.services", "partners.web", "partners.more", "contact.partners.see"];

export function usMarketPresent() {
  const data = JSON.parse(fs.readFileSync(path.join(ROOT, "data", "plan-prices.json"), "utf8"));
  return !!(data.countries && data.countries.us);
}

/** The keys to leave out of the client dictionaries right now. */
export function darkKeys({ usMarket = usMarketPresent(), partnersPage = partnersPageEnabled() } = {}) {
  return new Set([...(usMarket ? [] : DARK_US_KEYS), ...(partnersPage ? [] : DARK_PARTNER_KEYS)]);
}
