// SEO site inventory (ut-docs#6887, ADR-0211 section 3): one row per sitemap URL,
// extracted from the FINAL built HTML in dist/ (after postbuild) so it describes
// what is served. Pure functions except buildInventory, which reads dist/.
// Contract: ut-docs reference/contracts/seo-inventory.md (schema 1.3, ut-docs#6899).
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { execFileSync } from "node:child_process";
import { parse } from "parse5";
import { websiteLocales, SOURCE } from "./locales.mjs";
import { resolveRequest } from "./swa-routes.mjs";
import { mergeLog } from "./indexnow.mjs";
import { loadWordingRules, publishedWordingRules } from "./wording-rules.mjs";

// 1.1 adds faqQuestions + jsonLd (ut-docs#6891); 1.2 the indexNow[] item (ut-docs#6893); 1.3 wordingRules,
// contentPaths and the row sourcePath (ut-docs#6899).
export const SCHEMA_VERSION = "1.3";
/**
 * The content collections a page can be added to or translated in as one file (src/content.config.ts), with the
 * URL each file is served at. `{slug}` is the file name; a `url` without `{slug}` serves one fixed file whose slug
 * is the URL's last segment (connector: claude.mdx, support: support.mdx). partner-notice is left out: it is never
 * in the sitemap. Published as the 1.3 header `contentPaths` (ut-docs#6899).
 */
export const CONTENT_PATHS = [
  { kind: "blog", file: "src/content/blog/{locale}/{slug}.mdx", url: "/{locale}/blog/{slug}/" },
  { kind: "legal", file: "src/content/legal/{locale}/{slug}.mdx", url: "/{locale}/legal/{slug}/" },
  { kind: "connector", file: "src/content/connector/{locale}/{slug}.mdx", url: "/{locale}/claude/" },
  { kind: "support", file: "src/content/support/{locale}/{slug}.mdx", url: "/{locale}/support/" },
];
const SLUG = /^[a-z0-9][a-z0-9-]{0,79}$/;

/**
 * The repo-relative file a content-collection row is built from, or null: marketing, help and plugin pages, and a
 * locale that serves the English file as a fallback (no file of its own on disk).
 */
export function sourcePathOf(row, contentPaths, repoRoot) {
  if (!row.locale) return null;
  const c = contentPaths.find((x) => x.kind === row.kind);
  if (!c) return null;
  const esc = (t) => t.replace(/[.*+?^$()|[\]\\]/g, "\\$&");
  const pat = c.url.replace(/\/$/, "");
  const re = new RegExp("^" + esc(pat).replace("{locale}", esc(row.locale)).replace("{slug}", "([^/]+)") + "/?$");
  const m = re.exec(row.path);
  if (!m) return null;
  const slug = c.url.includes("{slug}") ? m[1] : pat.split("/").pop();
  if (!SLUG.test(slug ?? "")) return null;
  const rel = c.file.replace("{locale}", row.locale).replace("{slug}", slug);
  return fs.existsSync(path.join(repoRoot, rel)) ? rel : null;
}
// The keyword map (data/seo-keyword-map.json) has its own version, unchanged by 1.1.
export const KEYWORD_MAP_VERSION = "1.0";
export const MAX_JSON_LD = 8; // scripts per page
export const MAX_JSON_LD_BYTES = 65536; // UTF-8 bytes per script; a bigger one is dropped, never truncated
export const MAX_BYTES = 31457280; // 30 MiB
const SITE = "https://www.universaltill.com/";
const HOSTS = new Set(["www.universaltill.com", "universaltill.com"]);
const SKIP = new Set(["script", "style", "noscript", "svg", "template"]);
const BLOCK = new Set("address article aside blockquote br dd details dialog div dl dt fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr li main nav ol p pre section summary table td th tr ul".split(" "));
const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);

export function parseSitemapLocs(xml) {
  const dec = (s) => s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");
  return [...String(xml).matchAll(/<loc>(.*?)<\/loc>/gs)].map((m) => dec(m[1].trim()));
}

/** Page kind from the path after /<locale>. */
export function kindOf(localePath) {
  if (localePath.startsWith("/blog/")) return "blog";
  if (localePath.startsWith("/legal/")) return "legal";
  if (localePath.startsWith("/help/")) return "help";
  if (localePath.startsWith("/plugins/")) return "plugin";
  if (localePath.startsWith("/claude/")) return "connector";
  if (localePath === "/support" || localePath.startsWith("/support/")) return "support"; // ut-docs#6899
  return "marketing";
}

/** True for http(s) URLs on exactly our two hosts, no credentials, default port. */
export function isInternal(url) {
  return (url.protocol === "http:" || url.protocol === "https:") && url.username === "" && url.password === "" && url.port === "" && HOSTS.has(url.hostname);
}

// ---- HTML helpers (parse5 default tree) --------------------------------------
const attr = (n, name) => (n.attrs || []).find((a) => a.name === name)?.value;
const hasAttr = (n, name) => (n.attrs || []).some((a) => a.name === name);
const tag = (n) => n.tagName;
function* walkEls(n) {
  for (const c of n.childNodes || []) if (c.tagName) { yield c; yield* walkEls(c); }
}
const text = (n) => (n.childNodes || []).filter((c) => c.nodeName === "#text").map((c) => c.value).join("");
// Script type as a browser matches it: trimmed, case-insensitive, parameters ignored.
const isJsonLd = (e) => tag(e) === "script" && (attr(e, "type") || "").split(";")[0].trim().toLowerCase() === "application/ld+json";
const classes = (e) => (attr(e, "class") || "").split(/\s+/);
const clean = (s) => { const t = s.replace(/\s+/g, " ").trim().normalize("NFC"); return t === "" ? null : t; };

function collect(n, out) {
  for (const c of n.childNodes || []) {
    if (c.nodeName === "#text") { out.push(c.value); continue; }
    if (!c.tagName || SKIP.has(c.tagName) || hasAttr(c, "hidden")) continue;
    const b = BLOCK.has(c.tagName);
    if (b) out.push(" ");
    collect(c, out);
    if (b) out.push(" ");
  }
}
export function textOf(n) { const out = []; collect(n, out); return clean(out.join("")); }

/** Every field of one page, from its served HTML. `problem` is no_main / multiple_main / undefined. */
export function extractPage(html, { pageUrl, isSource }) {
  const doc = parse(html);
  const els = [...walkEls(doc)];
  const metas = (name) => els.filter((e) => tag(e) === "meta" && (attr(e, "name") || "").toLowerCase() === name);
  const links = (rel) => els.filter((e) => tag(e) === "link" && (attr(e, "rel") || "").toLowerCase().split(/\s+/).includes(rel));
  const titleEl = els.find((e) => tag(e) === "title");
  const mains = els.filter((e) => tag(e) === "main");
  const main = mains.length === 1 ? mains[0] : null;
  const inMain = new Set(main ? [...walkEls(main)] : []);
  const out = {
    title: titleEl ? clean(text(titleEl)) : null,
    description: metas("description")[0] ? clean(attr(metas("description")[0], "content") || "") : null,
    canonical: links("canonical")[0] ? attr(links("canonical")[0], "href") || null : null,
    hreflang: links("alternate").filter((e) => attr(e, "hreflang")).map((e) => ({ hreflang: attr(e, "hreflang"), href: attr(e, "href") ?? null })),
    noindex: metas("robots").some((e) => /noindex/i.test(attr(e, "content") || "")),
    headings: [], bodyText: null, links: [], translated: null, fallbackElements: null, faqQuestions: null, jsonLd: [],
    jsonLdProblems: [],
    problem: mains.length === 0 ? "no_main" : mains.length > 1 ? "multiple_main" : undefined,
  };
  for (const a of els.filter((e) => tag(e) === "a" && hasAttr(e, "href"))) {
    const href = attr(a, "href").trim();
    if (href.startsWith("#") || /^javascript:/i.test(href)) continue;
    let u; try { u = new URL(href, pageUrl); } catch { continue; }
    out.links.push({ href: u.href, area: inMain.has(a) ? "body" : "chrome", internal: isInternal(u), rel: attr(a, "rel") || null });
  }
  // Raw text of every ld+json script in the document (head included), not parsed.
  // parse5 already turns U+0000 in script text into U+FFFD; do the same defensively.
  let extra = 0;
  for (const e of els.filter(isJsonLd)) {
    const raw = text(e).replace(/\u0000/g, "\uFFFD").normalize("NFC");
    if (Buffer.byteLength(raw) > MAX_JSON_LD_BYTES) { out.jsonLdProblems.push({ code: "json_ld_too_large", message: `a JSON-LD script of ${Buffer.byteLength(raw)} bytes is over the ${MAX_JSON_LD_BYTES}-byte cap and was dropped` }); continue; }
    if (out.jsonLd.length >= MAX_JSON_LD) { extra++; continue; }
    out.jsonLd.push(raw);
  }
  if (extra) out.jsonLdProblems.push({ code: "json_ld_too_many", message: `${extra} JSON-LD script(s) past the first ${MAX_JSON_LD} were dropped` });
  if (main) {
    // Visible FAQ questions: details elements inside a .faq container in <main>.
    const faqs = [...inMain].filter((e) => classes(e).includes("faq"));
    out.faqQuestions = new Set(faqs.flatMap((f) => [...walkEls(f)].filter((e) => tag(e) === "details"))).size;
    out.bodyText = textOf(main);
    out.headings = [...inMain].filter((e) => /^h[1-3]$/.test(tag(e))).map((e) => ({ level: Number(tag(e)[1]), text: textOf(e) }));
    if (isSource) { out.fallbackElements = 0; out.translated = true; }
    else {
      out.fallbackElements = [...inMain].filter((e) => /^en(-|$)/.test((attr(e, "lang") || "").toLowerCase()) || hasAttr(e, "data-i18n-fallback")).length;
      out.translated = out.fallbackElements === 0;
    }
  }
  return out;
}

// ---- keyword map ---------------------------------------------------------------
export function validateKeywordMap(map, localeUrls) {
  const bad = (m) => { throw new Error(`seo-keyword-map: ${m}`); };
  if (!map || map.schemaVersion !== KEYWORD_MAP_VERSION) bad(`schemaVersion must be "${KEYWORD_MAP_VERSION}"`);
  if (!Array.isArray(map.terms)) bad("terms must be an array");
  const seen = new Set();
  for (const t of map.terms) {
    const id = JSON.stringify(t.term);
    if (typeof t.term !== "string" || t.term.trim() === "") bad(`empty term ${id}`);
    if (!localeUrls.includes(t.locale)) bad(`${id}: locale ${JSON.stringify(t.locale)} is not a website locale`);
    if (typeof t.owner !== "string" || !t.owner.startsWith("/")) bad(`${id}: owner must start with "/"`);
    if (!Array.isArray(t.supporting) || t.supporting.some((s) => typeof s !== "string" || !s.startsWith("/"))) bad(`${id}: supporting must be an array of paths starting with "/"`);
    if (!/^ut-docs#\d+$/.test(t.card ?? "")) bad(`${id}: card must look like ut-docs#123`);
    const key = `${t.locale}\u0000${t.term.trim().toLowerCase()}`;
    if (seen.has(key)) bad(`duplicate term ${id} for ${t.locale}`);
    seen.add(key);
  }
}

/** Full-path owners (sorted) plus owner_not_in_sitemap problems. */
export function declaredOwners(map, sitemapPaths) {
  const full = (locale, p) => `/${locale}${p === "/" ? "" : p}`;
  const owners = map.terms.map((t) => ({ term: t.term, locale: t.locale, owner: full(t.locale, t.owner), supporting: t.supporting.map((s) => full(t.locale, s)), card: t.card }))
    .sort((a, b) => cmp(a.locale, b.locale) || cmp(a.term, b.term));
  const problems = owners.filter((o) => !sitemapPaths.has(o.owner))
    .map((o) => ({ path: o.owner, code: "owner_not_in_sitemap", message: `owner of "${o.term}" is not a sitemap URL` }));
  return { owners, problems };
}

// ---- the inventory ---------------------------------------------------------------
function defaultGitSha() {
  try { return execFileSync("git", ["rev-parse", "HEAD"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim() || null; } catch { return null; }
}

export function buildInventory({ distDir, config, list, map = null, env = {}, now = new Date(), maxBytes = MAX_BYTES, gitSha = defaultGitSha, indexNow = [],
  repoRoot = path.resolve(distDir, ".."), wordingRules = publishedWordingRules(loadWordingRules()), contentPaths = CONTENT_PATHS }) {
  const fail = (m) => { throw new Error(`seo-inventory: ${m}`); };
  const locales = websiteLocales(list);
  const urls = locales.map((l) => l.url);
  const sitemaps = fs.readdirSync(distDir).filter((f) => /^sitemap.*\.xml$/.test(f)).sort();
  if (!sitemaps.length) fail(`no sitemap*.xml in ${distDir}`);
  const locs = sitemaps.flatMap((f) => parseSitemapLocs(fs.readFileSync(path.join(distDir, f), "utf8")));
  if (!locs.length) fail("the sitemap has no <loc> entries");

  const problems = [];
  const rows = [];
  const seen = new Set();
  for (const loc of locs) {
    if (!loc.startsWith(SITE)) fail(`sitemap URL ${loc} is not an https://www.universaltill.com/ URL`);
    const p = new URL(loc).pathname;
    if (seen.has(p)) fail(`duplicate sitemap path ${p}`);
    seen.add(p);
    // Look the file up by the decoded path, as serve-site.js and Azure do, so a
    // percent-encoded non-ASCII slug resolves; the row keeps the sitemap's form.
    let dp; try { dp = decodeURIComponent(p); } catch { fail(`sitemap URL ${loc} has a malformed percent-encoding`); }
    const r = resolveRequest(distDir, config, dp);
    if (r.redirect) fail(`sitemap URL ${loc} is a redirect (${r.redirect.status} to ${r.redirect.location})`);
    if (!r.filePath) fail(`sitemap URL ${loc} does not resolve to a built file`);
    const seg = p.split("/")[1] ?? "";
    const locale = urls.includes(seg) ? seg : null;
    if (!locale) problems.push({ path: p, code: "unknown_locale", message: `first path segment ${JSON.stringify(seg)} is not a website locale` });
    const x = extractPage(fs.readFileSync(r.filePath, "utf8"), { pageUrl: loc, isSource: locale === SOURCE });
    if (x.problem) problems.push({ path: p, code: x.problem, message: x.problem === "no_main" ? "page has no <main>" : "page has more than one <main>" });
    for (const q of x.jsonLdProblems) problems.push({ path: p, ...q });
    delete x.jsonLdProblems;
    delete x.problem;
    rows.push({ path: p, locale, kind: kindOf(locale ? p.slice(locale.length + 1) : p), noindex: x.noindex, title: x.title, description: x.description, canonical: x.canonical, hreflang: x.hreflang, headings: x.headings, bodyText: x.bodyText, links: x.links, translated: x.translated, fallbackElements: x.fallbackElements, faqQuestions: x.faqQuestions, jsonLd: x.jsonLd, sourcePath: null });
    rows[rows.length - 1].sourcePath = sourcePathOf(rows[rows.length - 1], contentPaths, repoRoot);
  }
  rows.sort((a, b) => cmp(a.path, b.path));

  let owners = [];
  if (map) {
    validateKeywordMap(map, urls);
    const d = declaredOwners(map, seen);
    owners = d.owners; problems.push(...d.problems);
  }
  const buildSha = env.GITHUB_SHA || gitSha() || null;
  if (!buildSha) problems.push({ path: null, code: "no_build_sha", message: "neither GITHUB_SHA nor git rev-parse HEAD gave a build SHA" });
  problems.sort((a, b) => cmp(a.path ?? "", b.path ?? "") || cmp(a.code, b.code));

  const inv = {
    schemaVersion: SCHEMA_VERSION,
    buildSha,
    deployRunId: env.GITHUB_RUN_ID ? String(env.GITHUB_RUN_ID) : null,
    computedAt: now.toISOString().replace(/\.\d{3}Z$/, "Z"),
    contentSha256: crypto.createHash("sha256").update(JSON.stringify({ rows, declaredOwners: owners, wordingRules, contentPaths })).digest("hex"),
    locales: locales.map((l) => ({ code: l.url, bcp47: l.bcp47 ?? null, dir: l.dir ?? null, humanReviewed: l.human_reviewed === true })),
    problems,
    declaredOwners: owners,
    wordingRules,
    contentPaths,
    // Outside contentSha256: a new IndexNow result alone is not new content.
    indexNow,
    rows,
  };
  const size = Buffer.byteLength(serializeInventory(inv));
  if (size > maxBytes) fail(`inventory is ${size} bytes, over the ${maxBytes}-byte cap`);
  return inv;
}

export const serializeInventory = (obj) => JSON.stringify(obj) + "\n";

/**
 * indexNow[] for this build (ut-docs#6893): the IndexNow log the deploy restored from the Actions cache
 * (SEO_INDEXNOW_LOG) merged with the live inventory's items (SEO_PREV_INVENTORY), the previous deploy's. Either
 * missing or unreadable counts as empty; CI sets neither, so [].
 */
export function indexNowFor(env, now) {
  const read = (p) => { try { return p ? JSON.parse(fs.readFileSync(p, "utf8")) : null; } catch { return null; } };
  const log = read(env.SEO_INDEXNOW_LOG);
  const prev = read(env.SEO_PREV_INVENTORY);
  return mergeLog(Array.isArray(log) ? log : [], prev && Array.isArray(prev.indexNow) ? prev.indexNow : [], now);
}
