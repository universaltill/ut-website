// Build-time per-locale prerender of the plain-HTML marketing pages
// (site/*.html) — ut-docs#3480.
//
// Those pages are translated client-side by site/i18n.js, so before this
// every locale URL (/de-de, /tr-tr/download, …) served byte-identical English
// HTML with `lang="en"` and a canonical pointing at a redirecting, unprefixed
// URL. A crawler that doesn't run JS saw five English duplicates; one that
// does saw a raw canonical contradicting the rendered one. This applies the
// SAME dict lookups i18n.js's apply() does, once per locale at build time, so
// the raw HTML of /de-de is already German with a self-referencing canonical
// and the full hreflang set. i18n.js still runs on top and changes nothing
// for the page's own locale — language switching keeps working exactly as
// before.
//
// site/*.html itself stays the untouched template (publicDir copies it
// byte-for-byte; CI checks that), and site/staticwebapp.config.json's routes
// rewrite each locale URL to the prerendered /<locale>/<page>.html this
// emits. The route table stays the one source of truth for which locale
// URLs exist — sitemap.xml.ts reads it too.
import { parse, parseFragment, serialize } from 'parse5';
// @ts-ignore - plain ESM shared with the node scripts
import { PAGES } from '../../scripts/lib/locales.mjs';
import { I18N, LANGS, dirOf, infoOf, myLocaleFor } from './locales';
import { helpLocaleFor } from './helpLocales';
import { pricingHtml } from './pricing';
import { partnersHtml } from './partners';
import { partnersPageEnabled } from '../../scripts/lib/partners-gate.mjs';
import { ORIGIN, fallbackNoteHtml, languageGridHtml } from './chrome';

export { ORIGIN, I18N };
export const LOCALES: string[] = LANGS;

// site/*.html, plus src/templates/*.html: templates of pages that must never be
// served raw from publicDir (the partners page while it is dark, ut-docs#7969).
const templates = import.meta.glob(['../../site/*.html', '../templates/*.html'], {
  eager: true,
  query: '?raw',
  import: 'default',
}) as Record<string, string>;

const bcp47 = (code: string) => infoOf(code).bcp47;

/** The language pill's visible text and accessible name — same as i18n.js. */
export const langPillText = (locale: string) => '🌐 ' + locale.toUpperCase();
export const langPillLabel = (locale: string) => locale.toUpperCase() + ' — ' + I18N[locale]['nav.language'];

export interface MarketingRoute {
  /** e.g. "de-de" */
  locale: string;
  /** Path after the locale, "" for the homepage, "/download" otherwise. */
  suffix: string;
  /** Template file name in site/, e.g. "download.html". */
  file: string;
}

/**
 * Every locale-prefixed route that rewrites to a prerendered page: each
 * published locale x each marketing page. The locale list is the published
 * list (src/lib/locales.ts); scripts/gen-locales.mjs writes the matching
 * site/staticwebapp.config.json from the same code, and
 * scripts/check-locale-consistency.mjs fails CI if the two ever differ.
 */
export function marketingRoutes(): MarketingRoute[] {
  return LANGS.flatMap((locale) => PAGES.map((p: { file: string; suffix: string }) => ({ locale, suffix: p.suffix, file: p.file })));
}

export function templateFor(file: string): string {
  const key = Object.keys(templates).find((k) => k.endsWith('/' + file));
  if (!key) throw new Error(`marketingPages: no site/${file} template`);
  return templates[key];
}

export function isNoindex(html: string): boolean {
  return /<meta\s+name="robots"\s+content="[^"]*noindex/i.test(html);
}

// ---- minimal parse5 tree helpers -------------------------------------------

type Node = any;
const attr = (n: Node, name: string): string | undefined =>
  n.attrs?.find((a: any) => a.name === name)?.value;
function setAttr(n: Node, name: string, value: string) {
  const a = n.attrs.find((x: any) => x.name === name);
  if (a) a.value = value;
  else n.attrs.push({ name, value });
}
function walk(n: Node, fn: (n: Node) => void) {
  fn(n);
  for (const c of n.childNodes ?? []) walk(c, fn);
  if (n.content) walk(n.content, fn); // <template>
}
function setChildren(n: Node, children: Node[]) {
  for (const c of children) c.parentNode = n;
  n.childNodes = children;
}
const textNode = (value: string) => ({ nodeName: '#text', value });

// Sections built by Astro, whose canonical URLs end in "/" (build.format
// "directory"); the slashless form answers 200 as a duplicate, so never link it.
const ASTRO_SECTIONS = ['/blog', '/plugins', '/legal', '/help'];

/**
 * The final URL of a same-site page link from a `locale` page — ut-docs#3798.
 * The templates link unprefixed ("/download", "/legal/privacy"); each of those
 * is a 301 to /en-gb/…, so a crawler hit a redirect per link and a German
 * visitor clicking Download landed in English. Assets, already-prefixed links
 * and anything that isn't a root-relative page path come back unchanged.
 */
export function localizedHref(href: string, locale: string, suffixes: Set<string>): string {
  if (!href.startsWith('/') || href.startsWith('//')) return href;
  const cut = href.search(/[?#]/);
  let p = cut === -1 ? href : href.slice(0, cut);
  const rest = cut === -1 ? '' : href.slice(cut);
  if (/\.[a-z0-9]+$/i.test(p) || p.startsWith('/downloads/')) return href; // an asset
  // Already locale-prefixed: a deliberate link (e.g. to an English original).
  if (/^\/[a-z]{2}-[a-z]{2}(?=\/|$)/.test(p)) return href;
  if (p === '/') return `/${locale}${rest}`;
  if (p === '/help' || p.startsWith('/help/')) locale = helpLocaleFor(locale); // ut-docs#6948
  if (ASTRO_SECTIONS.some((s) => p === s || p.startsWith(s + '/'))) {
    return `/${locale}${p.endsWith('/') ? p : p + '/'}${rest}`;
  }
  if (suffixes.has(p)) return `/${locale}${p}${rest}`;
  return href;
}

/** The FAQ numbers a template renders, in page order ("1", "2", …). */
export const faqNumbers = (template: string) => [...template.matchAll(/data-i18n="faq\.q(\d+)"/g)].map((m) => m[1]);

/**
 * The FAQPage JSON-LD for a template carrying `data-i18n="faq.qN"` questions
 * (each answered by `faq.aN`) — or a page's own namespaced FAQ,
 * `data-i18n="android.faq.qN"` (ut-docs#4643) — or null when it has none.
 * `<` is escaped so no answer text can close the script element.
 */
export function faqJsonLd(template: string, dict: Record<string, string>, inLanguage: string): string | null {
  const keys = [...template.matchAll(/data-i18n="((?:[a-z0-9-]+\.)*faq)\.q(\d+)"/g)].map((m) => [`${m[1]}.q${m[2]}`, `${m[1]}.a${m[2]}`]);
  if (!keys.length) return null;
  const mainEntity = keys.map(([qk, ak]) => {
    const q = dict[qk];
    const a = dict[ak];
    if (q == null || a == null) throw new Error(`marketingPages: ${qk}/${ak} missing for ${inLanguage}`);
    return { '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } };
  });
  const data = { '@context': 'https://schema.org', '@type': 'FAQPage', inLanguage, mainEntity };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

/**
 * SoftwareApplication JSON-LD for a platform page (ut-docs#4643): a template
 * declares `<meta name="ut:software-os" content="Android">` and gets the app
 * described for that OS, named and described by its own meta title and
 * description keys in the page's language. Null when the template has none.
 */
export function softwareJsonLd(template: string, dict: Record<string, string>, inLanguage: string, url: string): string | null {
  const os = template.match(/<meta\s+name="ut:software-os"\s+content="([^"]+)"/)?.[1];
  if (!os) return null;
  const descKey = template.match(/<meta\s+name="description"\s+data-i18n-content="([^"]+)"/)?.[1];
  const description = descKey ? dict[descKey] : undefined;
  if (description == null) throw new Error(`marketingPages: a ut:software-os page needs a translated meta description (${inLanguage})`);
  const data = {
    '@context': 'https://schema.org',
    '@type': 'SoftwareApplication',
    name: 'Universal Till',
    operatingSystem: os,
    applicationCategory: 'BusinessApplication',
    inLanguage,
    description,
    url,
    offers: { '@type': 'Offer', price: '0', priceCurrency: 'GBP' },
  };
  return JSON.stringify(data).replace(/</g, '\\u003c');
}

export function renderMarketingPage(route: MarketingRoute, routes: MarketingRoute[]): string {
  const dict = I18N[route.locale];
  const template = templateFor(route.file);
  const doc = parse(template);
  let html: Node;
  let head: Node;
  walk(doc, (n) => {
    if (n.nodeName === 'html') html = n;
    if (n.nodeName === 'head') head = n;
  });

  setAttr(html!, 'lang', bcp47(route.locale));
  setAttr(html!, 'dir', dirOf(route.locale));

  // The contact page's link to the partners page exists only while that page is
  // built (scripts/lib/partners-gate.mjs, dark until ut-docs#6277 is closed).
  if (route.file === 'contact.html' && partnersPageEnabled()) {
    walk(doc, (n) => {
      if (n.nodeName !== 'article' || attr(n, 'id') !== 'partners') return;
      const link = parseFragment('<p><a href="/partners" data-i18n="contact.partners.see">See our partners</a></p>').childNodes[0];
      link.parentNode = n;
      n.childNodes.push(link);
    });
  }

  const fb = new Set<string>(dict._fb ?? []);
  let usedFallback = false;
  const fallbackSpan = (children: Node[]) => {
    usedFallback = true;
    const span = { nodeName: 'span', tagName: 'span', attrs: [{ name: 'lang', value: 'en' }, { name: 'dir', value: 'ltr' }, { name: 'data-i18n-fallback', value: '' }], childNodes: [], namespaceURI: 'http://www.w3.org/1999/xhtml' };
    setChildren(span, children);
    return span;
  };
  const suffixes = new Set(routes.filter((r) => r.locale === route.locale && r.suffix).map((r) => r.suffix));
  walk(doc, (n) => {
    if (!n.attrs) return;
    let k: string | undefined;
    const href = n.nodeName === 'a' ? attr(n, 'href') : undefined;
    if (href) setAttr(n, 'href', localizedHref(href, route.locale, suffixes));
    // The cloud manager lives on its own host, one locale tree per language
    // (https://my.universaltill.com/<locale>/). A link marked data-my-link
    // gets the page's locale, so the no-JS fallback matches what wizard.js
    // sets in the browser (ut-docs#4193). my. has no zh-cn tree, so that locale
    // links to en-gb (ut-my-shop/src/i18n/i18n.ts).
    if (n.nodeName === 'a' && attr(n, 'data-my-link') != null) setAttr(n, 'href', `https://my.universaltill.com/${myLocaleFor(route.locale)}/`);
    // A key this locale does not ship shows the English text, marked as such
    // (lang="en", dir="ltr", data-i18n-fallback) so a screen reader switches
    // voice and the page can say so once (site.fallback_note).
    if ((k = attr(n, 'data-i18n')) && dict[k] != null) setChildren(n, fb.has(k) && n.nodeName !== 'title' ? [fallbackSpan([textNode(dict[k])])] : [textNode(dict[k])]);
    if ((k = attr(n, 'data-i18n-html')) && dict[k] != null) setChildren(n, fb.has(k) ? [fallbackSpan(parseFragment(dict[k]).childNodes)] : parseFragment(dict[k]).childNodes);
    if ((k = attr(n, 'data-i18n-aria-label')) && dict[k] != null) setAttr(n, 'aria-label', dict[k]);
    if ((k = attr(n, 'data-i18n-alt')) && dict[k] != null) setAttr(n, 'alt', dict[k]);
    if ((k = attr(n, 'data-i18n-content')) && dict[k] != null) setAttr(n, 'content', dict[k]);
    // The language pill, exactly as i18n.js renders it — visible locale code,
    // accessible name containing it (WCAG 2.5.3, ut-docs#3493).
    if (n.nodeName === 'a' && (attr(n, 'class') ?? '').split(/\s+/).includes('lang-link')) {
      setChildren(n, [textNode(langPillText(route.locale))]);
      setAttr(n, 'aria-label', langPillLabel(route.locale));
    }
    // Every link to the noindex language picker: carry the page to return to
    // (as i18n.js does) and keep crawlers from counting each ?from= variant
    // as one more excluded page.
    const target = attr(n, 'href');
    if (n.nodeName === 'a' && target && /^\/[a-z]{2}-[a-z]{2}\/language(\?|$)/.test(target)) {
      if (!target.includes('?')) {
        const from = route.suffix === '/language' ? '/' : route.suffix || '/';
        setAttr(n, 'href', `${target}?from=${encodeURIComponent(from)}`);
      }
      setAttr(n, 'rel', 'nofollow');
    }
  });

  // The language picker is data: one real link per published locale.
  walk(doc, (n) => {
    if (route.file !== 'language.html' || attr(n, 'id') !== 'locale-grid' || !n.parentNode) return;
    const grid = parseFragment(languageGridHtml(route.locale, dict)).childNodes[0];
    const siblings = n.parentNode.childNodes;
    siblings[siblings.indexOf(n)] = grid;
    grid.parentNode = n.parentNode;
  });

  // The pricing body is data too (ut-docs#4963): built from site/plan-prices.js,
  // with the plan links localized like any other link of the page.
  walk(doc, (n) => {
    if (route.file !== 'pricing.html' || attr(n, 'id') !== 'pricing-root') return;
    const built = pricingHtml(route.locale, bcp47(route.locale), dict);
    const frag = parseFragment(built.html);
    walk(frag, (a) => {
      const h = a.nodeName === 'a' ? attr(a, 'href') : undefined;
      if (h) setAttr(a, 'href', localizedHref(h, route.locale, suffixes));
    });
    setChildren(n, frag.childNodes);
    if (built.usedFallback) usedFallback = true;
  });

  // The partners list is data too: one row per partner in data/partners.json.
  walk(doc, (n) => {
    if (route.file !== 'partners.html' || attr(n, 'id') !== 'partners-root') return;
    const built = partnersHtml(route.locale, dict);
    setChildren(n, parseFragment(built.html).childNodes);
    if (built.usedFallback) usedFallback = true;
  });

  // The once-per-page fallback note, directly under the header. Prerendered:
  // no layout shift, and it exists with JavaScript off.
  const notes = usedFallback ? fallbackNoteHtml(dict) : '';
  walk(doc, (n) => {
    if (n.nodeName === 'header' && (attr(n, 'class') ?? '').split(/\s+/).includes('nav') && n.parentNode && notes) {
      const siblings = n.parentNode.childNodes;
      const frag = parseFragment(notes).childNodes;
      for (const f of frag) f.parentNode = n.parentNode;
      siblings.splice(siblings.indexOf(n) + 1, 0, ...frag);
    }
  });

  // Self-referencing canonical, and the full hreflang set (only on indexable
  // pages — a noindex page has no alternates to offer). Any the template
  // carries are replaced, so the raw HTML never disagrees with itself.
  const self = `${ORIGIN}/${route.locale}${route.suffix}`;
  const replaced = (c: Node) =>
    c.nodeName === 'link' && (attr(c, 'rel') === 'canonical' || (attr(c, 'rel') === 'alternate' && attr(c, 'hreflang') != null));
  // Drop each replaced link together with the indentation text node before it.
  const kids = head!.childNodes;
  const kept = kids.filter(
    (c: Node, i: number) =>
      !replaced(c) && !(c.nodeName === '#text' && !c.value.trim() && kids[i + 1] && replaced(kids[i + 1])),
  );
  const links: Node[] = [];
  const canonical = { nodeName: 'link', tagName: 'link', attrs: [{ name: 'rel', value: 'canonical' }, { name: 'id', value: 'canonical' }, { name: 'href', value: self }], childNodes: [], namespaceURI: 'http://www.w3.org/1999/xhtml' };
  links.push(canonical);
  if (!isNoindex(template)) {
    const siblings = routes.filter((r) => r.suffix === route.suffix && r.file === route.file);
    const alt = (hreflang: string, href: string) => ({ nodeName: 'link', tagName: 'link', attrs: [{ name: 'rel', value: 'alternate' }, { name: 'hreflang', value: hreflang }, { name: 'href', value: href }], childNodes: [], namespaceURI: 'http://www.w3.org/1999/xhtml' });
    for (const r of siblings) links.push(alt(bcp47(r.locale), `${ORIGIN}/${r.locale}${r.suffix}`));
    if (siblings.some((r) => r.locale === 'en-gb')) links.push(alt('x-default', `${ORIGIN}/en-gb${route.suffix}`));
  }
  // After <meta charset> and the www-redirect script, i.e. where the
  // template's own canonical sat.
  const at = Math.max(0, kept.findIndex((c: Node) => c.nodeName === 'meta' && attr(c, 'name') === 'viewport'));
  // FAQPage structured data (ut-docs#4320), built from the same dict keys the
  // visible FAQ renders, in template order, so the two can never disagree.
  const ldJson = (json: string) => ({ nodeName: 'script', tagName: 'script', attrs: [{ name: 'type', value: 'application/ld+json' }], childNodes: [textNode(json)], namespaceURI: 'http://www.w3.org/1999/xhtml' });
  const faq = faqJsonLd(template, dict, bcp47(route.locale));
  if (faq) links.push(ldJson(faq));
  const software = softwareJsonLd(template, dict, bcp47(route.locale), self);
  if (software) links.push(ldJson(software));
  const withNl = links.flatMap((l) => [textNode('\n  '), l]);
  setChildren(head!, [...kept.slice(0, at), ...withNl, textNode('\n  '), ...kept.slice(at)]);

  return serialize(doc);
}
