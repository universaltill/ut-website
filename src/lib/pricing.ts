// The /<locale>/pricing page body, rendered at build time (ut-docs#4963).
//
// Every amount comes from site/plan-prices.js, which scripts/gen-plan-prices.mjs
// generates from data/plan-prices.json: no amount is typed in a template or in
// i18n/en.json. Rendering here (not in the browser) puts the prices in the raw
// HTML, so a crawler and a visitor with JavaScript off see them. One page shows
// ONE market, chosen from the URL locale (marketOf, ut-docs#6722): no tabs, no
// picker, no other country's prices. Strings come from the page locale's
// dictionary with the usual English fallback; the plan names and the TSE, VAT
// and "not yet" wording reuse the wizard's keys (wiz.*) so the two never differ.
// @ts-ignore - raw text of a classic script
import pricesSource from '../../site/plan-prices.js?raw';
import { differs, stepOf, FEATURE_GROUPS, MEMBERS, archiveYears, type Cell, type FeatureRow } from './planFeatures';

type Plan = { monthly: number; annualPerMonth: number };
interface Market { currency: string; billingOpen?: boolean; tsePerMainTill: number; plans: Record<string, Plan>; ownTse?: boolean }
interface Prices { effectiveFrom: string; extraLocation: { monthly: number; annualPerMonth: number; maxLocations: number }; includedLocations: number; markets: Record<string, Market> }

export const PRICES: Prices = (() => {
  const g: any = {};
  new Function('globalThis', pricesSource as string)(g);
  if (!g.UT_PLAN_PRICES) throw new Error('pricing: site/plan-prices.js did not define UT_PLAN_PRICES');
  return g.UT_PLAN_PRICES;
})();

export const PAID_PLANS = ['plus', 'shop', 'pro', 'multi'] as const;
const ALL_PLANS = ['local', ...PAID_PLANS] as const;

/**
 * The ONE priced market a locale's page shows (ut-docs#6722); null = no priced
 * market, so the page shows no prices. The URL locale is the country:
 * en-gb -> uk (GBP), de-de -> de (EUR), the eurozone locales -> eu (EUR),
 * en-us -> us (USD, ut-docs#7968) only while the price data carries a US market,
 * every other locale (ar-sa, fa-ir, ms-my, tr-tr, zh-cn, ...) -> null.
 */
const EUROZONE_LOCALES = ['el-gr', 'es-es', 'fr-fr', 'it-it', 'pt-pt'];
export const marketOf = (locale: string): string | null => {
  const m = locale === 'en-gb' ? 'uk' : locale === 'en-us' ? 'us' : locale === 'de-de' ? 'de' : EUROZONE_LOCALES.includes(locale) ? 'eu' : null;
  return m && PRICES.markets[m] ? m : null;
};

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fill = (s: string, vars: Record<string, string>) => s.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));

function formatters(locale: string, bcp47: string) {
  // Digits follow the surrounding text, as in the wizard: Persian digits in fa, Latin elsewhere.
  const numLocale = locale === 'fa-ir' ? bcp47 + '-u-nu-arabext' : bcp47 + '-u-nu-latn';
  const num = (n: number) => new Intl.NumberFormat(numLocale).format(n);
  // Whole amounts show no decimals; 24.17 keeps its cents (same rule as the wizard).
  const money = (currency: string, amount: number) => {
    const frac = Math.round(amount) === amount ? 0 : 2;
    return new Intl.NumberFormat(numLocale, { style: 'currency', currency, minimumFractionDigits: frac, maximumFractionDigits: frac }).format(amount);
  };
  const date = new Intl.DateTimeFormat(numLocale, { dateStyle: 'long', timeZone: 'UTC' }).format(new Date(PRICES.effectiveFrom + 'T00:00:00Z'));
  return { num, money, date };
}

export interface PlanPriceStrings { plan: string; name: string; main: string; total: string | null; monthly: string | null }

/**
 * Plain-text price lines of one market's plans, from the SAME keys and the
 * same formatting as the pricing page cards above (ut-docs#7748: the tour page
 * shows them in its own cards, so its prices can never differ from /pricing).
 * Text only; the caller escapes. The English page has no fallback keys.
 */
export function planPriceStrings(locale: string, bcp47: string, dict: Record<string, string>): { plans: PlanPriceStrings[]; vat: string; effective: string; includedLocations: number } {
  const market = marketOf(locale);
  if (!market) throw new Error(`planPriceStrings: no priced market for ${locale}`);
  const { money, date } = formatters(locale, bcp47);
  const tx = (key: string, vars: Record<string, string> = {}): string => {
    const raw = dict[key];
    if (raw == null) throw new Error(`pricing: missing key ${key} for ${locale}`);
    return fill(raw, vars);
  };
  const mk = PRICES.markets[market];
  const plans = ALL_PLANS.map((p) => {
    const pl = mk.plans[p];
    if (pl.monthly === 0) return { plan: p, name: tx('wiz.plan.' + p), main: tx('wiz.price.free'), total: null, monthly: null };
    return {
      plan: p,
      name: tx('wiz.plan.' + p),
      main: tx('pricing.price.annual', { price: money(mk.currency, pl.annualPerMonth) }),
      total: tx('pricing.price.annual.total', { total: money(mk.currency, pl.monthly * 10) }),
      monthly: tx('pricing.price.monthly', { price: money(mk.currency, pl.monthly) }),
    };
  });
  return { plans, vat: tx('pricing.vat'), effective: tx('pricing.effective', { date }), includedLocations: PRICES.includedLocations };
}

export interface PricingResult { html: string; usedFallback: boolean }

export function pricingHtml(locale: string, bcp47: string, dict: Record<string, string>): PricingResult {
  const fb = new Set<string>(dict._fb ?? []);
  let usedFallback = false;
  const tx = (key: string, vars: Record<string, string> = {}): string => {
    const raw = dict[key];
    if (raw == null) throw new Error(`pricing: missing key ${key} for ${locale}`);
    const text = esc(fill(raw, vars));
    if (!fb.has(key)) return text;
    usedFallback = true;
    return `<span lang="en" dir="ltr" data-i18n-fallback>${text}</span>`;
  };
  const { num, money, date } = formatters(locale, bcp47);
  const market = marketOf(locale);
  // How long the archive is kept in this country; one country per page, so never a list of countries.
  const years = archiveYears(market);
  // The amount is the big part of the main price line; the sentence itself stays the key's own.
  const bigPrice = (price: string) => tx('pricing.price.annual', { price }).replace(esc(price), (m) => `<strong class="price-num">${m}</strong>`);
  const talk = 'mailto:hello@universaltill.com?subject=Plans%20and%20pricing';

  const freeNote = `<p class="price-sub">${tx('pricing.free.note')}</p><p class="price-sub">${tx('pricing.free.card')}</p>`;
  // Every card has the same five parts in the same order (name, who it is for, price, button,
  // highlights); the CSS subgrid lines the parts up across a row, so the buttons share one line
  // however long a text gets in any language.
  const card = (p: string, name: string, who: string, price: string, cta: string, rest: string): string =>
    `<article class="card price-card" data-plan="${p}"><h3>${name}</h3><p class="price-who">${who}</p><div class="price-box">${price}</div><p class="price-cta">${cta}</p><div class="price-more">${rest}</div></article>`;
  const enterprise = (rest: string): string =>
    card('enterprise', tx('wiz.plan.enterprise'), tx('pricing.f.enterprise.1'), `<p class="price-main"><strong class="price-num">${tx('pricing.talk')}</strong></p>${market ? `<p class="price-sub">${tx('wiz.price.talk')}</p>` : ''}`, `<a class="btn" href="${talk}">${tx('wiz.cta.talk')}</a>`, rest);

  const cell = (c: Cell, row: FeatureRow): string => {
    if (c === false) return `<span aria-hidden="true" class="pt-no">–</span><span class="sr-only">${tx('pricing.t.no')}</span>`;
    if (row.soon) return `<span class="pt-soon">${tx('pricing.t.soon')}</span>`;
    const yes = `<span aria-hidden="true" class="pt-yes">✓</span><span class="sr-only">${tx('pricing.t.yes')}</span>`;
    if (c === true) return yes;
    if (c in MEMBERS) return tx('pricing.t.v.members', { n: num(MEMBERS[c]) });
    if (c === 'years1') return tx('pricing.t.v.year');
    if (c === 'years2') return tx('pricing.t.v.years', { n: num(2) });
    if (c === 'yearsLegal') return years == null ? yes : tx('pricing.t.v.years', { n: num(years) });
    if (c === 'loc1') return num(1);
    if (c === 'locMulti') return tx('pricing.t.v.multi', { n: num(PRICES.includedLocations), max: num(PRICES.extraLocation.maxLocations) });
    return tx('pricing.t.v.' + c);
  };
  const rowsHere = FEATURE_GROUPS.map((g) => ({ id: g.id, rows: g.rows.filter((r) => !r.market || r.market === market) }));
  const added = rowsHere.flatMap((g) => g.rows).filter(differs);
  // What a paid plan has that the plan before it does not, straight from the table rows, so card
  // and table cannot disagree. A new thing is bold; where only the amount grows, the amount is bold.
  // A row that goes from "Basic" to full is left to the table: the rows next to it name what is more.
  const news = (p: string): string => {
    // Multi-location keeps its own two sentences (locations in one account, more than 20 people).
    const coming = (ids: string[]) => ids.map((id) => `<li class="is-soon"><strong>${tx('pricing.t.' + id)}</strong> <span class="pt-soon">${tx('pricing.t.soon')}</span></li>`).join('');
    if (p === 'multi') return `<li><strong>${tx('pricing.f.multi.2')}</strong></li><li>${tx('pricing.f.multi.3').replace(num(MEMBERS.members20), (m) => `<strong>${m}</strong>`)}</li>${coming(['sharedcatalogue', 'sharedreports'])}`;
    const i = (ALL_PLANS as readonly string[]).indexOf(p);
    return (p === 'pro' ? coming(['website', 'ordering']) : '') + added.filter((r) => !r.soon && r.cells[i] !== r.cells[i - 1] && !(r.cells[i] === true && r.cells[i - 1] !== false)).map((r) => {
      const c = r.cells[i];
      const name = tx('pricing.t.' + r.id);
      const value = c === true || (c === 'yearsLegal' && years == null) ? '' : cell(c, r);
      const isNew = r.cells[i - 1] === false || r.cells[i - 1] === 'local' || !value;
      const line = isNew ? `<strong>${name}</strong>${value && `: ${value}`}` : `${name}: <strong>${value}</strong>`;
      // Two conditions the cards always carried: who counts as a person, and the free built-in roles.
      const note = (r.id === 'members' && p === 'shop') || r.id === 'ownroles' ? `<span class="price-cond">${tx(`pricing.t.${r.id}.more`)}</span>` : '';
      return `<li>${line}${note}</li>`;
    }).join('');
  };

  const panel = (m: string): string => {
    const mk = PRICES.markets[m];
    const cur = mk.currency;
    const cards = ALL_PLANS.map((p) => {
      const pl = mk.plans[p];
      const free = pl.monthly === 0;
      const feats = p === 'local' ? [1, 2, 3].map((i) => `<li>${tx('pricing.f.local.' + i)}</li>`).join('') : news(p);
      let price: string;
      if (free) {
        price = `<p class="price-main" data-plan-price="${p}"><strong class="price-num">${tx('wiz.price.free')}</strong></p>${freeNote}`;
      } else {
        price =
          `<p class="price-main" data-plan-price="${p}" data-billing="annual">${bigPrice(money(cur, pl.annualPerMonth))}</p>` +
          `<p class="price-sub" data-billing="annual-total">${tx('pricing.price.annual.total', { total: money(cur, pl.monthly * 10) })}</p>` +
          `<p class="price-sub" data-billing="monthly">${tx('pricing.price.monthly', { price: money(cur, pl.monthly) })}</p>`;
      }
      const extra = p === 'multi'
        ? `<p class="price-sub" data-extra-location>${tx('pricing.extra', { price: money(cur, PRICES.extraLocation.annualPerMonth), monthly: money(cur, PRICES.extraLocation.monthly), included: num(PRICES.includedLocations), max: num(PRICES.extraLocation.maxLocations) })}</p>`
        : '';
      // A market whose billing is not open yet (US) shows the price and a plain
      // "available once billing opens" label: no link into sign-up.
      const cta = free
        ? `<a class="btn primary" href="/download">${tx('wiz.cta.download')}</a>`
        : mk.billingOpen === false
        ? `<span class="btn" aria-disabled="true" data-billing-soon>${tx('pricing.cta.soon')}</span>`
        : `<a class="btn primary" href="/find-your-setup">${tx('pricing.cta.paid')}</a>`;
      return card(p, tx('wiz.plan.' + p), tx('pricing.who.' + p), price, cta, `${free ? '' : `<p class="price-lead">${tx(`pricing.f.${p}.1`)}</p>`}<ul class="price-feats">${feats}</ul>${extra}`);
    }).join('');
    let tse = '';
    // No plan carries a TSE line (ut-docs#7299). Where the law asks for a TSE it has its
    // own price list under the plans, never inside a plan card: a hardware TSE, a cloud
    // TSE, or the shop's own supported TSE. The rows carry no amount until the ut-docs
    // price files record a customer price for them; never type one here.
    if (mk.ownTse) {
      const rows = ['hw', 'cloud', 'own'].map((k) => `<li data-tse-kind="${k}">${tx('pricing.tse.' + k)}</li>`).join('');
      const ask = 'mailto:hello@universaltill.com?subject=TSE%20prices%20(Germany)';
      tse = `<section class="price-tse" data-tse><h3>${tx('pricing.tse.t')}</h3><p>${tx('wiz.n.detsemin')}</p><ul class="price-tse-list">${rows}</ul><p class="price-cta"><a class="btn" href="${ask}">${tx('pricing.tse.ask')}</a></p></section>`;
    }
    const label = tx('pricing.market.' + m);
    return `<div class="price-market" data-market="${m}" role="group" aria-label="${esc(dict['pricing.market.' + m])}"><h2>${label}</h2><div class="grid price-grid">${cards}${enterprise('')}</div>${tse}</div>`;
  };

  // A locale with no priced market: free Local and Talk to us, never another country's prices.
  const unpriced = (): string => {
    const feats = [1, 2, 3].map((i) => `<li>${tx('pricing.f.local.' + i)}</li>`).join('');
    const local = card('local', tx('wiz.plan.local'), tx('pricing.who.local'), `<p class="price-main" data-plan-price="local"><strong class="price-num">${tx('wiz.price.free')}</strong></p>${freeNote}`, `<a class="btn primary" href="/download">${tx('wiz.cta.download')}</a>`, `<ul class="price-feats">${feats}</ul>`);
    return `<div class="price-market" data-market="none" role="group" aria-label="${esc(dict['pricing.other.t'])}"><h2>${tx('pricing.other.t')}</h2><div class="grid price-grid price-grid-two">${local}${enterprise(`<p>${tx('wiz.price.unpub')}</p>`)}</div></div>`;
  };

  // The card companies the home page names; Teya works in the United Kingdom only.
  const teya = market === 'uk' ? '<img src="/images/pay/teya.svg" alt="Teya" width="54" height="20" loading="lazy">' : '';
  const cardMarks = `<span class="pt-cards" dir="ltr">${teya}<span>SumUp</span><img src="/images/pay/stripe.svg" alt="Stripe" width="53" height="22" loading="lazy"></span>`;
  const hint = (r: FeatureRow): string => r.more
    ? `<details class="pt-more"><summary aria-label="${esc(fill(dict['pricing.t.about'], { feature: dict['pricing.t.' + r.id] }))}"><span aria-hidden="true">?</span></summary><p>${tx(`pricing.t.${r.id}.more`)}</p></details>`
    : '';
  // A real table with only the rows where the plans differ: one group per step up, then what is
  // coming. The roles repeat what the tags mean because the phone layout sets display: grid on
  // the rows, and that makes some browsers drop the table semantics.
  const table = (): string => {
    const head = ALL_PLANS.map((p) => `<th scope="col" role="columnheader" data-col="${p}">${tx('wiz.plan.' + p)}</th>`).join('');
    const group = (id: string, title: string, rows: readonly FeatureRow[]): string => {
      const trs = rows.map((r) => {
        const cells = r.cells.map((c, i) => `<td role="cell" data-col="${ALL_PLANS[i]}">${cell(c, r)}</td>`).join('');
        return `<tr role="row" data-feature="${r.id}"${r.soon ? ' data-soon' : ''}><th scope="row" role="rowheader"><span class="pt-name">${tx('pricing.t.' + r.id)}</span>${hint(r)}</th>${cells}</tr>`;
      }).join('');
      return `<tbody role="rowgroup" data-group="${id}"><tr role="row" class="pt-group"><th scope="rowgroup" role="rowheader" colspan="${ALL_PLANS.length + 1}" aria-colspan="${ALL_PLANS.length + 1}">${title}</th></tr>${trs}</tbody>`;
    };
    const steps = ALL_PLANS.map((p, i) => ({ p, rows: added.filter((r) => !r.soon && stepOf(r) === i) })).filter((s) => s.rows.length);
    const soon = added.filter((r) => r.soon).sort((a, b) => stepOf(a) - stepOf(b));
    const bodies = steps.map((s) => group(`new-${s.p}`, tx('pricing.t.new', { plan: dict['wiz.plan.' + s.p] }), s.rows)).join('') + group('soon', tx('pricing.t.soon'), soon);
    return `<section class="price-compare"><h2 id="compare">${tx('pricing.t.title')}</h2><table class="price-table" role="table" aria-labelledby="compare"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader" class="pt-corner">${tx('pricing.t.feature')}</th>${head}</tr></thead>${bodies}</table><p class="price-note">${tx('pricing.t.soon.note')}</p>${same()}<p class="price-note">${tx('pay.marks')}</p></section>`;
  };
  // Everything that is the same on every plan: one box, a plain heading and closed groups under it. Native
  // <details>, so it works without a script and the browser's page search can open it.
  const same = (): string => {
    const groups = rowsHere.map((g) => ({ id: g.id, rows: g.rows.filter((r) => !differs(r)) })).filter((g) => g.rows.length);
    const total = groups.reduce((n, g) => n + g.rows.length, 0);
    const lists = groups.map((g) => `<details class="same-group" data-group="${g.id}"><summary><h3>${tx('pricing.t.g.' + g.id)}</h3><span class="same-n">${num(g.rows.length)}</span></summary><ul>${g.rows.map((r) => `<li data-feature="${r.id}"><span class="pt-name">${tx('pricing.t.' + r.id)}</span>${hint(r)}${r.id === 'card' ? cardMarks : ''}</li>`).join('')}</ul></details>`).join('');
    return `<div class="price-same"><div class="same-head"><h2>${tx('pricing.t.same')}</h2><span class="same-n">${tx('pricing.t.count', { n: num(total) })}</span></div>${lists}</div>`;
  };

  const gaps = ['appointments', 'online', 'mobilesync', 'accountant', 'phone'].map((g) => `<li>${tx(g === 'accountant' && market !== 'de' ? 'pricing.gap.accountant' : 'wiz.gap.' + g)}</li>`).join('');
  const html =
    (market === 'de' ? `<p class="price-intro" data-lede-de>${tx('pricing.lede.de')}</p>` : '') +
    (market ? `<p class="price-intro" data-vat>${tx('pricing.vat')}</p>` : '') +
    // Subscription Terms 1.4: online payment is for the United Kingdom only, for now.
    (market === 'de' || market === 'eu' ? `<p class="price-intro" data-uk-only>${tx('pricing.ukonly').replace('contact us', '<a href="/contact">contact us</a>')}</p>` : '') +
    (market && PRICES.markets[market].billingOpen === false ? `<p class="price-intro" data-billing-soon-note><strong>${tx('pricing.soon.note')}</strong></p>` : '') +
    (market ? panel(market) : unpriced()) +
    (market ? `<p class="price-note" data-billing-note>${tx('pricing.billing')}</p>` : '') +
    table() +
    `<details class="price-gaps faq-item"><summary><h2>${tx('wiz.res.gaps')}</h2></summary><ul>${gaps}</ul></details>` +
    (market ? `<p class="price-eff" data-effective-from="${PRICES.effectiveFrom}">${tx('pricing.effective', { date })}</p>` : '') +
    `<p class="price-legal"><a href="/legal/terms">${tx('foot.terms')}</a> · <a href="/legal/subscription-terms">${tx('pricing.legal.sub')}</a> · ${market === 'de' || market === 'eu' ? `<a href="/legal/merchant-terms">${tx('pricing.legal.merchant')}</a> · ` : ''}<a href="/legal/privacy">${tx('foot.privacy')}</a></p>`;
  return { html, usedFallback };
}
