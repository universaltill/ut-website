// The /<locale>/partners page body, rendered at build time.
//
// Partners are data: one row per partner in data/partners.json (the next
// partner is a new row, no code or template change). The row's `text` holds the
// page copy per locale: de-de is the source text, en-gb the English one, and a
// locale with neither shows en-gb marked lang="en" (same honesty as the
// per-key fallback of the dictionaries). Labels come from the page locale's
// dictionary (partners.* keys). External links carry rel="noopener" (and
// "noreferrer"); the email is a plain mailto:, nothing is sent from the page.
// @ts-ignore - JSON import
import data from '../../data/partners.json';

interface PartnerText { place: string; sector?: string; role: string; services: string[] }
interface Partner { id: string; name: string; country: string; city: string; website: string; email: string; text: Record<string, PartnerText> }

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export const PARTNERS: Partner[] = (data as { partners: Partner[] }).partners;

export interface PartnersResult { html: string; usedFallback: boolean }

export function partnersHtml(locale: string, dict: Record<string, string>): PartnersResult {
  const fb = new Set<string>(dict._fb ?? []);
  let usedFallback = false;
  const tx = (key: string): string => {
    const raw = dict[key];
    if (raw == null) throw new Error(`partners: missing key ${key} for ${locale}`);
    if (!fb.has(key)) return esc(raw);
    usedFallback = true;
    return `<span lang="en" dir="ltr" data-i18n-fallback>${esc(raw)}</span>`;
  };
  const cards = PARTNERS.map((p) => {
    const own = p.text[locale];
    const t = own ?? p.text['en-gb'];
    if (!t) throw new Error(`partners: ${p.id} has no text for ${locale} and no en-gb text`);
    // Wrap the English stand-in so a screen reader switches voice.
    const wrap = (inner: string) => (own ? inner : `<span lang="en" dir="ltr" data-i18n-fallback>${inner}</span>`);
    if (!own) usedFallback = true;
    const services = t.services.map((s) => `<li>${wrap(esc(s))}</li>`).join('');
    const mail = `mailto:${encodeURI(p.email)}?subject=${encodeURIComponent('Universal Till')}`;
    return (
      `<article class="card partner-card" id="${esc(p.id)}" data-partner="${esc(p.id)}" data-country="${esc(p.country)}">` +
      `<h2>${esc(p.name)}</h2>` +
      `<p class="partner-place">${wrap(esc(t.place))}</p>` +
      (t.sector ? `<p class="partner-sector">${wrap(esc(t.sector))}</p>` : '') +
      `<p class="partner-role">${wrap(esc(t.role))}</p>` +
      `<h3>${tx('partners.services')}</h3><ul class="partner-services">${services}</ul>` +
      `<p class="partner-cta"><a class="btn primary" href="${esc(mail)}">${esc(p.email)}</a> ` +
      `<a class="btn" href="${esc(p.website)}" target="_blank" rel="noopener noreferrer">${tx('partners.web')}</a></p>` +
      `</article>`
    );
  }).join('');
  const html =
    `<div class="grid partner-grid">${cards}</div>` +
    `<p class="hero-note" style="text-align:center">${tx('partners.more')} <a href="mailto:partners@universaltill.com?subject=Partner%20enquiry">partners@universaltill.com</a></p>`;
  return { html, usedFallback };
}
