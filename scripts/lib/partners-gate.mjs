// Publish gate for the partners page (/<locale>/partners, ut-docs#7969).
//
// OFF on purpose: the partner go-live gate ut-docs#6277 is open, so the page is
// not built, has no route, is in no sitemap, and nothing links to it (the
// contact page's "See our partners" link is added only while this is on).
// The partner rows (data/partners.json), the renderer (src/lib/partners.ts) and
// the template (src/templates/partners.html, outside site/ so publicDir never
// copies it) stay in the repo.
//
// To go live, once ut-docs#6277 is closed: set the constant to true, run
// `node scripts/gen-locales.mjs` (adds the routes) and `npm run build`, and flip
// the "Partners page is dark" half of tests/dark-launch.spec.js in the same PR.
// Plain ESM: scripts/lib/locales.mjs (PAGES) and src/lib/marketingPages.ts read it.
export const PARTNERS_PAGE_LIVE = false;

// UT_PARTNERS_PAGE=on is honoured only for fixture builds (UT_OUT_DIR set, the
// convention of scripts/locale-fixtures_test.mjs), so a stray environment
// variable can never switch the production site on.
export const partnersPageEnabled = () =>
  PARTNERS_PAGE_LIVE || (!!process.env.UT_OUT_DIR && process.env.UT_PARTNERS_PAGE === "on");
