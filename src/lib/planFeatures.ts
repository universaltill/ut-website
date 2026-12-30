// The comparison table of the pricing page: which plan has which feature.
//
// Nothing here is a price, and nothing here is invented. Each row names the source
// that places it ("src"), so a change there can be followed here:
//   cap:<name>    ut-cloud internal/subscription, minTier (the server-side plan gate)
//   members / archive / locations
//                 ut-cloud MemberLimit, ArchiveRetentionYears + LegalRetentionYears, IncludedLocations
//   help:<topic>  the till's public help topic: it ships in the till, and everything that
//                 runs on the shop's own hardware is on every plan (ADR-0047, ADR-0060)
//   plugin:<name> a free first-party plugin whose release is approved in the marketplace (its public
//                 page on cloud.universaltill.com is indexable only then); the hint says "free plugin"
//   ladder        ut-docs reference/subscription-plans.md, "The plan ladder"
//   site:<key>    a claim this website already makes under that i18n key
//
// A feature that is not live is NOT listed. The only exception is `soon`: things this
// website already announces in its "Not yet" list (wiz.gap.*), and the shop's own website
// (owner side, 2026-12-30: the switch is on, the addresses are not live), and the shared catalogue
// and reports of Multi-location (proposed 2026-12-30: the cloud does not serve them yet). Their cells read "Coming".
// The Playwright spec tests/pricing-page.spec.js pins both rules.

/** Local, Local Plus, Shop, Pro, Multi-location. false = not included, true = included, a string = pricing.t.v.<string>. */
export type Cell = boolean | string;
export type Cells = readonly [Cell, Cell, Cell, Cell, Cell];
export interface FeatureRow { id: string; cells: Cells; src: string; /** has an explanation behind "?" (pricing.t.<id>.more) */ more?: true; soon?: true; /** shown on this market's page only (pricing.ts marketOf) */ market?: string }
export interface FeatureGroup { id: string; rows: readonly FeatureRow[] }

const ALL: Cells = [true, true, true, true, true];
const FROM_PLUS: Cells = [false, true, true, true, true];
const FROM_SHOP: Cells = [false, false, true, true, true];
const FROM_PRO: Cells = [false, false, false, true, true];

export const FEATURE_GROUPS: readonly FeatureGroup[] = [
  { id: 'selling', rows: [
    { id: 'sell', cells: ALL, src: 'help:sell' },
    { id: 'scan', cells: ALL, src: 'help:catalog', more: true },
    { id: 'offline', cells: ALL, src: 'site:why.offline.d' },
    { id: 'tills', cells: ALL, src: 'help:multitill', more: true },
    { id: 'variants', cells: ALL, src: 'help:option-sets' },
    { id: 'held', cells: ALL, src: 'help:open-orders' },
    { id: 'promotions', cells: ALL, src: 'help:promotions' },
    { id: 'vouchers', cells: ALL, src: 'help:vouchers' },
    { id: 'customers', cells: ALL, src: 'help:customers', more: true },
    { id: 'tables', cells: ALL, src: 'help:tables' },
    { id: 'kitchen', cells: ALL, src: 'help:kitchen-stations', more: true },
    { id: 'kiosk', cells: ALL, src: 'help:self-order', more: true },
    { id: 'age', cells: ALL, src: 'help:age-restricted-sales' },
    { id: 'status', cells: ALL, src: 'help:order-status' },
    { id: 'receipts', cells: ALL, src: 'help:printing' },
    { id: 'languages', cells: ALL, src: 'help:display', more: true },
    { id: 'looks', cells: ALL, src: 'help:display', more: true },
    { id: 'tracking', cells: FROM_SHOP, src: 'cap:order_tracking', more: true },
  ] },
  { id: 'payments', rows: [
    { id: 'cash', cells: ALL, src: 'help:payments' },
    { id: 'drawer', cells: ALL, src: 'help:printing', more: true },
    { id: 'card', cells: ALL, src: 'site:why.payments.d', more: true },
    { id: 'split', cells: ALL, src: 'site:sol.hospitality.d' },
    { id: 'tips', cells: ALL, src: 'help:payments' },
    { id: 'invoices', cells: ALL, src: 'help:invoices' },
    { id: 'ukvat', cells: ALL, src: 'plugin:tax-uk', more: true, market: 'uk' },
  ] },
  { id: 'stock', rows: [
    { id: 'levels', cells: ALL, src: 'help:inventory' },
    { id: 'orderadvice', cells: ALL, src: 'help:inventory' },
    { id: 'goodsin', cells: ALL, src: 'help:inventory' },
    { id: 'stocktake', cells: ALL, src: 'help:inventory' },
    { id: 'stocklocations', cells: ALL, src: 'help:inventory', more: true },
    { id: 'photos', cells: ALL, src: 'help:catalog' },
    { id: 'categories', cells: ALL, src: 'help:categories' },
    { id: 'labels', cells: ALL, src: 'help:printing', more: true },
    { id: 'import', cells: ALL, src: 'help:catalog', more: true },
    { id: 'oldvouchers', cells: ALL, src: 'help:voucher-import' },
  ] },
  { id: 'staff', rows: [
    { id: 'accounts', cells: ALL, src: 'help:users' },
    { id: 'shifts', cells: ALL, src: 'help:users' },
    { id: 'approval', cells: ALL, src: 'help:elevation', more: true },
    { id: 'tippayout', cells: ALL, src: 'help:tips' },
    { id: 'ownroles', cells: FROM_PRO, src: 'cap:custom_roles', more: true },
    { id: 'members', cells: ['owner', 'owner', 'members2', 'members5', 'members20'], src: 'members', more: true },
  ] },
  { id: 'reports', rows: [
    { id: 'sales', cells: ALL, src: 'help:reports' },
    { id: 'margins', cells: ALL, src: 'help:reports' },
    { id: 'forecast', cells: ALL, src: 'help:reports' },
    { id: 'dayend', cells: ALL, src: 'help:reports' },
    { id: 'csv', cells: ALL, src: 'site:wiz.gap.accountant' },
    { id: 'browserreports', cells: FROM_PLUS, src: 'cap:browser_catalog' },
  ] },
  { id: 'cloud', rows: [
    { id: 'copy', cells: ALL, src: 'help:backups', more: true },
    { id: 'manage', cells: [false, 'basic', true, true, true], src: 'cap:browser_catalog', more: true },
    { id: 'archive', cells: ['local', 'years1', 'years2', 'yearsLegal', 'yearsLegal'], src: 'archive' },
    { id: 'catalogue', cells: FROM_SHOP, src: 'cap:cloud_manager', more: true },
    { id: 'locations', cells: ['loc1', 'loc1', 'loc1', 'loc1', 'locMulti'], src: 'locations' },
    { id: 'sharedcatalogue', cells: [false, false, false, false, true], src: 'cap:central_catalog', soon: true },
    { id: 'sharedreports', cells: [false, false, false, false, true], src: 'cap:consolidated_reporting', soon: true },
    { id: 'mobilesync', cells: FROM_PRO, src: 'ladder', soon: true },
  ] },
  { id: 'online', rows: [
    { id: 'appointments', cells: ALL, src: 'plugin:page-appointments', more: true },
    { id: 'bookingpage', cells: FROM_PLUS, src: 'cap:online_booking', more: true },
    { id: 'website', cells: FROM_PRO, src: 'cap:site', soon: true },
    { id: 'bookingsync', cells: FROM_PLUS, src: 'ladder', soon: true },
    { id: 'webshop', cells: FROM_SHOP, src: 'cap:web_shop_sync', soon: true },
    { id: 'ordering', cells: FROM_PRO, src: 'cap:online_ordering', soon: true },
  ] },
  { id: 'extras', rows: [
    { id: 'plugins', cells: ALL, src: 'ladder' },
    { id: 'tillai', cells: ALL, src: 'site:free.body', more: true },
    { id: 'connector', cells: FROM_SHOP, src: 'cap:ai_connector', more: true },
    { id: 'webhook', cells: ALL, src: 'ladder', more: true },
  ] },
  { id: 'support', rows: [
    { id: 'help', cells: ALL, src: 'ladder' },
    { id: 'report', cells: ALL, src: 'help:bug-reporting' },
    { id: 'updates', cells: ALL, src: 'help:updates' },
    { id: 'messages', cells: ALL, src: 'ladder' },
    { id: 'phone', cells: FROM_PRO, src: 'ladder', soon: true },
  ] },
];

/** ut-cloud MemberLimit: people who can manage the shop in a browser, besides the owner. */
export const MEMBERS: Readonly<Record<string, number>> = { members2: 2, members5: 5, members20: 20 };

/** ut-cloud LegalRetentionYears per market; 10 is its value for every other country. null = the site states no number (US). */
export const ARCHIVE_YEARS: Readonly<Record<string, number | null>> = { uk: 7, us: null };
export const archiveYears = (market: string | null): number | null => (market && market in ARCHIVE_YEARS ? ARCHIVE_YEARS[market] : 10);

/** False when every plan has the same thing: such a row goes under "Included in every plan". */
export const differs = (r: FeatureRow): boolean => r.cells.some((c) => c !== r.cells[0]);
/** The first plan (0 = Local ... 4 = Multi-location) that has more than Local: the step that adds the row. */
export const stepOf = (r: FeatureRow): number => r.cells.findIndex((c) => c !== r.cells[0]);
