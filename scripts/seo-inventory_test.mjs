// Unit tests for the SEO site inventory (ut-docs#6887, ADR-0211 section 3).
// Each test builds a throwaway dist/ in a temp folder; nothing is checked in.
// Run: node --test scripts/seo-inventory_test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { resolveRequest } from "./lib/swa-routes.mjs";
import {
  parseSitemapLocs, kindOf, isInternal, extractPage, validateKeywordMap, declaredOwners,
  buildInventory, serializeInventory, CONTENT_PATHS,
} from "./lib/seo-inventory.mjs";
import { loadWordingRules, publishedWordingRules } from "./lib/wording-rules.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ut-seo-inv-"));
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const HOST = "https://www.universaltill.com";

const page = ({ title = "Title", desc = "Desc", canonical = "/en-gb", head = "", main = "<main><h1>Hello</h1><p>Body text.</p></main>", footer = "<footer>Foot A</footer>", extra = "" } = {}) =>
  `<!doctype html><html lang="en"><head><title>${title}</title><meta name="description" content="${desc}"><link rel="canonical" href="${HOST}${canonical}"><link rel="alternate" hreflang="de-DE" href="${HOST}/de-de"><link rel="alternate" hreflang="en-GB" href="${HOST}/en-gb">${head}</head><body><nav><a href="/en-gb/download">Get</a></nav>${main}${footer}${extra}</body></html>`;

const entry = (url, bcp47, dir, human = false) => ({ url, bcp47, dir, human_reviewed: human, english_name: url, surfaces: { website: { published: true } } });
const LIST = { schema: 1, locales: [entry("de-de", "de-DE", "ltr", true), entry("en-gb", "en-GB", "ltr")] };

/** files: { "rel/path": html }, routes: swa routes, locs: sitemap paths */
function fixture({ files, routes, locs, sitemap }) {
  const dist = path.join(tmp, `d${n++}`);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dist, rel)), { recursive: true });
    fs.writeFileSync(path.join(dist, rel), body);
  }
  const xml = sitemap ?? `<?xml version="1.0"?><urlset>${locs.map((l) => `<url><loc>${l}</loc></url>`).join("")}</urlset>`;
  fs.mkdirSync(dist, { recursive: true });
  fs.writeFileSync(path.join(dist, "sitemap.xml"), xml);
  return { distDir: dist, config: { routes } };
}
const std = () => fixture({
  files: { "en-gb/index.html": page(), "de-de/index.html": page({ canonical: "/de-de", main: '<main><h1>Hallo</h1><p lang="en">English bit</p><p>Text</p></main>' }), "en-gb/blog/index.html": page({ canonical: "/en-gb/blog/" }) },
  routes: [{ route: "/en-gb", rewrite: "/en-gb/index.html" }, { route: "/de-de", rewrite: "/de-de/index.html" }, { route: "/en-gb/old", redirect: "/en-gb", statusCode: 301 }],
  locs: [`${HOST}/en-gb`, `${HOST}/de-de`, `${HOST}/en-gb/blog/`],
});
const run = (fx, over = {}) => buildInventory({ ...fx, list: LIST, map: null, env: { GITHUB_SHA: "abc", GITHUB_RUN_ID: "7" }, now: new Date("2030-01-02T03:04:05.678Z"), ...over });

test("resolveRequest: rewrite, directory index, redirect, missing, traversal", () => {
  const fx = fixture({ files: { "en-gb/index.html": "x", "en-gb/blog/index.html": "y" }, routes: [{ route: "/en-gb", rewrite: "/en-gb/index.html" }, { route: "/gone", redirect: "/en-gb", statusCode: 301 }, { route: "/r2", redirect: "/en-gb" }], locs: [] });
  const r = (p) => resolveRequest(fx.distDir, fx.config, p);
  assert.equal(r("/en-gb").filePath, path.join(fx.distDir, "en-gb/index.html"));
  assert.equal(r("/en-gb/").filePath, path.join(fx.distDir, "en-gb/index.html"));
  assert.equal(r("/en-gb/blog/").filePath, path.join(fx.distDir, "en-gb/blog/index.html"));
  assert.deepEqual(r("/gone").redirect, { status: 301, location: "/en-gb" });
  assert.equal(r("/gone").filePath, null);
  assert.equal(r("/r2").redirect.status, 302);
  assert.equal(r("/nope").filePath, null);
  assert.equal(r("/../../etc/passwd").forbidden, true);
});

test("kindOf: seven kinds", () => {
  assert.equal(kindOf("/blog/x/"), "blog");
  assert.equal(kindOf("/legal/privacy/"), "legal");
  assert.equal(kindOf("/help/x/"), "help");
  assert.equal(kindOf("/plugins/x/"), "plugin");
  assert.equal(kindOf("/claude/x/"), "connector");
  assert.equal(kindOf("/support/"), "support"); // ut-docs#6899: a content-collection page, not marketing
  assert.equal(kindOf("/download"), "marketing");
  assert.equal(kindOf(""), "marketing");
});

test("isInternal: exact hosts only", () => {
  const yes = ["/en-gb/download", "https://www.universaltill.com/x", "https://universaltill.com/x", "https://WWW.UniversalTill.com/x", "http://universaltill.com/"];
  const no = ["https://universaltill.community/", "https://universaltill.com.evil.example/", "https://evil.example/universaltill.com", "https://my.universaltill.com/", "https://cms.universaltill.com/", "https://evil-universaltill.com/", "https://universaltill.com.evil.net/", "ftp://www.universaltill.com/x", "ws://www.universaltill.com/x", "https://user:pw@www.universaltill.com/", "http://universaltill.com:8080/", "https://www.universaltill.com:8443/", "https://user@www.universaltill.com/", "mailto:a@www.universaltill.com", "tel:+1"];
  for (const u of yes) assert.equal(isInternal(new URL(u, HOST + "/en-gb")), true, u);
  for (const u of no) assert.equal(isInternal(new URL(u, HOST + "/en-gb")), false, u);
});

test("extractPage: head fields, headings, links, bodyText excludes chrome/script/svg/hidden", () => {
  const html = page({ head: '<meta name="ROBOTS" content="NoIndex, follow">', main: '<main><h1>One  <b>Two</b></h1><h2>Sub</h2><h4>Skip</h4><p>Para<br>Next</p><script>var x=1</script><style>.a{}</style><svg><text>SVG</text></svg><div hidden>Hidden</div><a href="https://evil.example/x" rel="nofollow">Out</a><a href="#top">anchor</a><a href="javascript:void(0)">js</a><a href="mailto:a@b.example">Mail</a></main>' });
  const r = extractPage(html, { pageUrl: HOST + "/en-gb", isSource: true });
  assert.equal(r.title, "Title"); assert.equal(r.description, "Desc"); assert.equal(r.canonical, HOST + "/en-gb");
  assert.equal(r.noindex, true);
  assert.deepEqual(r.hreflang[0], { hreflang: "de-DE", href: HOST + "/de-de" });
  assert.deepEqual(r.headings, [{ level: 1, text: "One Two" }, { level: 2, text: "Sub" }]);
  assert.equal(r.bodyText, "One Two Sub Skip Para Next OutanchorjsMail");
  for (const bad of ["SVG", "Hidden", "var x", ".a{}"]) assert.ok(!r.bodyText.includes(bad), bad);
  assert.deepEqual(r.links.map((l) => [l.href, l.area, l.internal, l.rel]), [
    ["/en-gb/download".replace(/^/, HOST), "chrome", true, null],
    ["https://evil.example/x", "body", false, "nofollow"],
    ["mailto:a@b.example", "body", false, null],
  ]);
});

test("extractPage: changing the footer does not change bodyText; missing title/desc are null", () => {
  const a = extractPage(page({ footer: "<footer>A</footer>" }), { pageUrl: HOST + "/en-gb", isSource: true });
  const b = extractPage(page({ footer: "<footer>Completely different</footer>" }), { pageUrl: HOST + "/en-gb", isSource: true });
  assert.equal(a.bodyText, b.bodyText);
  const c = extractPage("<html><head></head><body><main><p>x</p></main></body></html>", { pageUrl: HOST + "/en-gb", isSource: true });
  assert.equal(c.title, null); assert.equal(c.description, null); assert.equal(c.canonical, null); assert.equal(c.noindex, false);
});

test("extractPage: no main / multiple main", () => {
  const none = extractPage("<html><body><p>x</p><a href='/a'>a</a></body></html>", { pageUrl: HOST + "/en-gb", isSource: true });
  assert.equal(none.problem, "no_main"); assert.equal(none.bodyText, null); assert.deepEqual(none.headings, []); assert.equal(none.translated, null); assert.equal(none.links[0].area, "chrome");
  const two = extractPage("<html><body><main>a</main><main>b</main></body></html>", { pageUrl: HOST + "/en-gb", isSource: true });
  assert.equal(two.problem, "multiple_main"); assert.equal(two.bodyText, null);
});

test("extractPage: translated / fallbackElements", () => {
  const main = '<main lang="en"><p lang="en-GB">a</p><p data-i18n-fallback>b</p><p lang="de">c</p></main>';
  const t = extractPage(page({ main }), { pageUrl: HOST + "/de-de", isSource: false });
  assert.equal(t.fallbackElements, 2); assert.equal(t.translated, false);
  const s = extractPage(page({ main }), { pageUrl: HOST + "/en-gb", isSource: true });
  assert.equal(s.fallbackElements, 0); assert.equal(s.translated, true);
  const ok = extractPage(page({ main: "<main><p>x</p></main>" }), { pageUrl: HOST + "/de-de", isSource: false });
  assert.equal(ok.translated, true);
});

test("parseSitemapLocs decodes entities", () => {
  assert.deepEqual(parseSitemapLocs("<loc>https://a/x?a=1&amp;b=2</loc><loc>https://a/y</loc>"), ["https://a/x?a=1&b=2", "https://a/y"]);
});

test("buildInventory: rows, header, locales, translated, redirect row path", () => {
  const inv = run(std());
  assert.equal(inv.schemaVersion, "1.3"); assert.equal(inv.buildSha, "abc"); assert.equal(inv.deployRunId, "7");
  assert.equal(inv.computedAt, "2030-01-02T03:04:05Z");
  assert.deepEqual(inv.rows.map((r) => r.path), ["/de-de", "/en-gb", "/en-gb/blog/"]);
  assert.deepEqual(inv.locales, [{ code: "en-gb", bcp47: "en-GB", dir: "ltr", humanReviewed: false }, { code: "de-de", bcp47: "de-DE", dir: "ltr", humanReviewed: true }]);
  const de = inv.rows[0];
  assert.equal(de.locale, "de-de"); assert.equal(de.translated, false); assert.equal(de.fallbackElements, 1);
  assert.equal(inv.rows[2].kind, "blog");
  assert.deepEqual(Object.keys(inv), ["schemaVersion", "buildSha", "deployRunId", "computedAt", "contentSha256", "locales", "problems", "declaredOwners", "wordingRules", "contentPaths", "indexNow", "rows"]);
  assert.deepEqual(Object.keys(de), ["path", "locale", "kind", "noindex", "title", "description", "canonical", "hreflang", "headings", "bodyText", "links", "translated", "fallbackElements", "faqQuestions", "jsonLd", "sourcePath"]);
  assert.match(inv.contentSha256, /^[0-9a-f]{64}$/);
});

test("buildInventory: no build sha -> problem; unknown locale -> problem", () => {
  const fx = fixture({ files: { "xx-yy/index.html": page() }, routes: [{ route: "/xx-yy", rewrite: "/xx-yy/index.html" }], locs: [`${HOST}/xx-yy`] });
  const inv = run(fx, { env: {}, gitSha: () => null });
  const codes = inv.problems.map((p) => p.code);
  assert.ok(codes.includes("no_build_sha")); assert.ok(codes.includes("unknown_locale"));
  assert.equal(inv.buildSha, null); assert.equal(inv.deployRunId, null); assert.equal(inv.rows[0].locale, null);
});

test("buildInventory: no_main is a problem, row still emitted", () => {
  const fx = fixture({ files: { "en-gb/index.html": "<html><body>x</body></html>" }, routes: [{ route: "/en-gb", rewrite: "/en-gb/index.html" }], locs: [`${HOST}/en-gb`] });
  const inv = run(fx);
  assert.equal(inv.rows.length, 1);
  assert.deepEqual(inv.problems.find((p) => p.code === "no_main").path, "/en-gb");
});

test("buildInventory: build failures", () => {
  const base = { files: { "en-gb/index.html": page() }, routes: [{ route: "/en-gb", rewrite: "/en-gb/index.html" }, { route: "/r", redirect: "/en-gb", statusCode: 301 }] };
  assert.throws(() => run(fixture({ ...base, locs: [`${HOST}/en-gb/missing`] })), /missing/);
  assert.throws(() => run(fixture({ ...base, locs: [`${HOST}/r`] })), /redirect/i);
  assert.throws(() => run(fixture({ ...base, locs: ["https://evil.example/en-gb"] })), /evil\.example/);
  assert.throws(() => run(fixture({ ...base, locs: ["http://www.universaltill.com/en-gb"] })), /https/);
  assert.throws(() => run(fixture({ ...base, locs: [`${HOST}/en-gb`, `${HOST}/en-gb`] })), /duplicate/i);
  assert.throws(() => run(fixture({ ...base, locs: [] })), /sitemap/i);
  const empty = fixture({ ...base, locs: [] }); fs.rmSync(path.join(empty.distDir, "sitemap.xml"));
  assert.throws(() => run(empty), /sitemap/i);
});

test("buildInventory: size cap", () => {
  assert.throws(() => run(std(), { maxBytes: 100 }), /31457280|100|bytes/);
  assert.doesNotThrow(() => run(std()));
});

test("validateKeywordMap", () => {
  const urls = ["en-gb", "de-de"];
  const ok = { schemaVersion: "1.0", terms: [{ term: "Free Till", locale: "en-gb", owner: "/", supporting: ["/blog/x/"], card: "ut-docs#4320" }] };
  assert.doesNotThrow(() => validateKeywordMap(ok, urls));
  const bad = (t) => assert.throws(() => validateKeywordMap({ schemaVersion: "1.0", terms: [{ ...ok.terms[0], ...t }] }, urls));
  bad({ term: "  " }); bad({ locale: "fr-fr" }); bad({ owner: "download" }); bad({ supporting: ["x"] }); bad({ card: "#12" });
  assert.throws(() => validateKeywordMap({ ...ok, schemaVersion: "2.0" }, urls));
  assert.throws(() => validateKeywordMap({ schemaVersion: "1.0", terms: [ok.terms[0], { ...ok.terms[0], term: "free till" }] }, urls), /duplicate/i);
});

test("declaredOwners: full paths, sorted, owner_not_in_sitemap problem", () => {
  const map = { schemaVersion: "1.0", terms: [
    { term: "b", locale: "en-gb", owner: "/", supporting: ["/blog/x/"], card: "ut-docs#1" },
    { term: "a", locale: "en-gb", owner: "/nowhere", supporting: [], card: "ut-docs#1" },
  ] };
  const d = declaredOwners(map, new Set(["/en-gb"]));
  assert.deepEqual(d.owners.map((o) => o.term), ["a", "b"]);
  assert.deepEqual(d.owners[1], { term: "b", locale: "en-gb", owner: "/en-gb", supporting: ["/en-gb/blog/x/"], card: "ut-docs#1" });
  assert.deepEqual(d.problems, [{ path: "/en-gb/nowhere", code: "owner_not_in_sitemap", message: d.problems[0].message }]);
  const inv = run(std(), { map });
  assert.ok(inv.problems.some((p) => p.code === "owner_not_in_sitemap"));
  assert.equal(inv.declaredOwners.length, 2);
});

test("determinism: only computedAt / deployRunId differ", () => {
  const fx = std();
  const a = run(fx, { now: new Date("2030-01-01T00:00:00Z"), env: { GITHUB_SHA: "abc", GITHUB_RUN_ID: "1" } });
  const b = run(fx, { now: new Date("2031-05-05T05:05:05Z"), env: { GITHUB_SHA: "abc", GITHUB_RUN_ID: "2" } });
  assert.equal(a.contentSha256, b.contentSha256);
  assert.deepEqual(a.rows, b.rows);
  const strip = (o) => ({ ...o, computedAt: 0, deployRunId: 0 });
  assert.equal(serializeInventory(strip(a)), serializeInventory(strip(b)));
  assert.ok(serializeInventory(a).endsWith("}\n"));
});

// Tester additions (ut-docs#6887): mutations that survived the Dev's suite.
test("problems are sorted by path then code, independent of sitemap order", () => {
  const fx = fixture({
    files: { "zz-zz/index.html": "<html><body>x</body></html>", "aa-aa/index.html": "<html><body>y</body></html>" },
    routes: [{ route: "/zz-zz", rewrite: "/zz-zz/index.html" }, { route: "/aa-aa", rewrite: "/aa-aa/index.html" }],
    locs: [`${HOST}/zz-zz`, `${HOST}/aa-aa`],
  });
  const inv = run(fx);
  assert.deepEqual(inv.problems.map((p) => [p.path, p.code]), [
    ["/aa-aa", "no_main"], ["/aa-aa", "unknown_locale"], ["/zz-zz", "no_main"], ["/zz-zz", "unknown_locale"],
  ]);
});

test("text fields are NFC-normalised", () => {
  const r = extractPage(page({ title: "Cafe\u0301", main: "<main><h1>Cafe\u0301</h1></main>" }), { pageUrl: HOST + "/en-gb", isSource: true });
  assert.equal(r.title, "Caf\u00e9"); assert.equal(r.bodyText, "Caf\u00e9"); assert.equal(r.headings[0].text, "Caf\u00e9");
});

// Reviewer addition (ut-docs#6887): a percent-encoded sitemap path resolves to
// its decoded file name, as on Azure and in serve-site.js; the row keeps the
// sitemap's encoded path.
test("buildInventory: percent-encoded sitemap path resolves to the decoded file", () => {
  const fx = fixture({ files: { "en-gb/blog/caf\u00e9/index.html": page() }, routes: [], locs: [`${HOST}/en-gb/blog/caf%C3%A9/`] });
  assert.deepEqual(run(fx).rows.map((r) => r.path), ["/en-gb/blog/caf%C3%A9/"]);
  assert.throws(() => run(fixture({ files: {}, routes: [], locs: [`${HOST}/en-gb/%E0%A4%A`] })), /percent-encoding/);
});

// ---- inventory 1.1 (ut-docs#6891): faqQuestions + jsonLd ----------------------
const FAQ6 = '<main><h1>Home</h1><section id="faq" class="section"><h2>Questions</h2><div class="faq">' +
  [1, 2, 3, 4, 5, 6].map((i) => `<details class="faq-item"><summary>Q${i}?</summary><p>A${i}.</p></details>`).join("") + "</div></section></main>";
const ld = (o) => `<script type="application/ld+json">${typeof o === "string" ? o : JSON.stringify(o)}</script>`;

test("extractPage: faqQuestions counts details inside a .faq container in main", () => {
  const ex = (html) => extractPage(html, { pageUrl: HOST + "/en-gb", isSource: true });
  assert.equal(ex(page({ main: FAQ6 })).faqQuestions, 6);
  assert.equal(ex(page()).faqQuestions, 0);
  // details outside a .faq container, or a .faq outside main, do not count
  assert.equal(ex(page({ main: '<main><details><summary>x</summary></details></main>', extra: '<div class="faq"><details><summary>y</summary></details></div>' })).faqQuestions, 0);
  // class list match, not substring
  assert.equal(ex(page({ main: '<main><div class="faqs"><details></details></div><div class="x faq y"><details></details><div><details></details></div></div></main>' })).faqQuestions, 2);
  assert.equal(ex("<html><body><div class=faq><details></details></div></body></html>").faqQuestions, null);
  assert.equal(ex("<html><body><main><div class=faq><details></details></div></main><main></main></body></html>").faqQuestions, null);
});

test("extractPage: jsonLd is the raw text of each ld+json script, head and body, in order, NFC", () => {
  const a = { "@context": "https://schema.org", "@type": "FAQPage", mainEntity: [] };
  const r = extractPage(page({ head: ld(a) + '<script type="text/javascript">var x</script>' + '<script type=" Application/LD+JSON ; charset=utf-8">{"b":"Cafe\u0301"}</script>', main: '<main><p>x</p>' + ld("  {\"c\":1}  ") + '</main>' }), { pageUrl: HOST + "/en-gb", isSource: true });
  assert.deepEqual(r.jsonLd, [JSON.stringify(a), '{"b":"Cafe\u0301"}'.normalize("NFC"), '  {"c":1}  ']);
  const nfc = extractPage(page({ head: ld('{"n":"Cafe\u0301"}') }), { pageUrl: HOST + "/en-gb", isSource: true });
  assert.equal(nfc.jsonLd[0], '{"n":"Caf\u00e9"}');
  assert.deepEqual(extractPage(page(), { pageUrl: HOST + "/en-gb", isSource: true }).jsonLd, []);
  const nul = extractPage(page({ head: '<script type="application/ld+json">{"a":"x\u0000y"}</script>' }), { pageUrl: HOST + "/en-gb", isSource: true });
  assert.equal(nul.jsonLd[0], "{\"a\":\"x\uFFFDy\"}");
  // no main: jsonLd still read (whole document)
  assert.equal(extractPage("<html><head>" + ld({}) + "</head><body></body></html>", { pageUrl: HOST + "/en-gb", isSource: true }).jsonLd.length, 1);
});

test("buildInventory: jsonLd limits (>8 dropped json_ld_too_many, >64 KiB dropped json_ld_too_large)", () => {
  const nine = Array.from({ length: 9 }, (_, i) => ld({ i })).join("");
  const big = "{\"x\":\"" + "\u00e9".repeat(32768) + "\"}"; // 65,544 UTF-8 bytes, 32,776 chars
  const edge = "{\"x\":\"" + "a".repeat(65536 - 8) + "\"}"; // exactly 65,536 bytes: kept
  const fx = fixture({
    files: { "en-gb/index.html": page({ head: nine, main: FAQ6 }), "en-gb/pricing/index.html": page({ head: ld(big) + ld(edge) }) },
    routes: [{ route: "/en-gb", rewrite: "/en-gb/index.html" }],
    locs: [`${HOST}/en-gb`, `${HOST}/en-gb/pricing/`],
  });
  const inv = run(fx);
  const [home, pricing] = inv.rows;
  assert.equal(home.faqQuestions, 6); assert.equal(pricing.faqQuestions, 0);
  assert.deepEqual(home.jsonLd, Array.from({ length: 8 }, (_, i) => JSON.stringify({ i })));
  assert.deepEqual(pricing.jsonLd, [edge]);
  assert.equal(Buffer.byteLength(edge), 65536);
  const p = inv.problems.filter((x) => x.code.startsWith("json_ld"));
  assert.deepEqual(p.map((x) => [x.path, x.code]), [["/en-gb", "json_ld_too_many"], ["/en-gb/pricing/", "json_ld_too_large"]]);
  for (const x of p) assert.ok(typeof x.message === "string" && x.message.length > 0);
});

test("keyword map stays at its own schemaVersion 1.0", () => {
  assert.doesNotThrow(() => validateKeywordMap({ schemaVersion: "1.0", terms: [] }, ["en-gb"]));
});

// ---- inventory 1.2 (ut-docs#6893): indexNow[] ------------------------------------
test("buildInventory 1.2: indexNow is carried as given and stays outside contentSha256", () => {
  const fx = std();
  const plain = run(fx);
  const item = { id: "123-1", submittedAt: "2030-01-01T00:00:00Z", buildSha: "a".repeat(40), endpoint: "api.indexnow.org", urlCount: 1, httpStatus: 200, outcome: "accepted", message: null, paths: ["/en-gb"], pathsOmitted: 0 };
  const withLog = run(fx, { indexNow: [item] });
  assert.equal(withLog.schemaVersion, "1.3");
  assert.deepEqual(withLog.indexNow, [item]);
  assert.equal(withLog.contentSha256, plain.contentSha256);
  assert.deepEqual(plain.indexNow, []);
});

test("indexNowFor: merges the cache log and the live copy's items; missing or broken files are empty", async () => {
  const { indexNowFor } = await import("./lib/seo-inventory.mjs");
  const now = new Date("2030-01-02T00:00:00Z");
  const it = (id) => ({ id, submittedAt: "2030-01-01T00:00:00Z", buildSha: "a".repeat(40), endpoint: "api.indexnow.org", urlCount: 0, httpStatus: null, outcome: "no_changes", message: null, paths: [], pathsOmitted: 0 });
  const dir = fs.mkdtempSync(path.join(tmp, "in-"));
  fs.writeFileSync(path.join(dir, "log.json"), JSON.stringify([it("2-1")]));
  fs.writeFileSync(path.join(dir, "prev.json"), JSON.stringify({ schemaVersion: "1.2", indexNow: [it("1-1"), it("2-1"), { id: "bad" }] }));
  fs.writeFileSync(path.join(dir, "broken.json"), "{");
  assert.deepEqual(indexNowFor({ SEO_INDEXNOW_LOG: path.join(dir, "log.json"), SEO_PREV_INVENTORY: path.join(dir, "prev.json") }, now).map((x) => x.id), ["2-1", "1-1"]);
  assert.deepEqual(indexNowFor({}, now), []);
  assert.deepEqual(indexNowFor({ SEO_INDEXNOW_LOG: path.join(dir, "nope.json"), SEO_PREV_INVENTORY: path.join(dir, "broken.json") }, now), []);
});

// ---- 1.3 (ut-docs#6899): wordingRules, contentPaths, sourcePath -------------------------
/** A dist plus a repo root holding the content files that exist (de-de has no translation of "a-post"). */
function contentFixture() {
  const routes = [];
  const files = {};
  const locs = [];
  const add = (p) => { files[`${p.slice(1)}/index.html`] = page({ canonical: p }); locs.push(`${HOST}${p}/`); };
  for (const p of ["/en-gb", "/en-gb/blog/a-post", "/de-de/blog/a-post", "/en-gb/legal/privacy", "/de-de/legal/privacy", "/en-gb/claude", "/de-de/claude", "/en-gb/support", "/en-gb/help/x", "/en-gb/plugins/y", "/en-gb/download"]) add(p);
  const fx = fixture({ files, routes, locs });
  const repo = path.join(tmp, `repo${n++}`);
  for (const f of ["src/content/blog/en-gb/a-post.mdx", "src/content/legal/en-gb/privacy.mdx", "src/content/connector/en-gb/claude.mdx", "src/content/connector/de-de/claude.mdx", "src/content/support/en-gb/support.mdx"]) {
    fs.mkdirSync(path.dirname(path.join(repo, f)), { recursive: true });
    fs.writeFileSync(path.join(repo, f), "---\ntitle: x\n---\n");
  }
  return { ...fx, repoRoot: repo };
}
const byPath = (inv) => Object.fromEntries(inv.rows.map((r) => [r.path.replace(/\/$/, ""), r]));

test("1.3: sourcePath is the content file of a content-collection page; null for marketing, help, plugin and an English fallback", () => {
  const inv = run(contentFixture());
  const r = byPath(inv);
  assert.equal(r["/en-gb/blog/a-post"].sourcePath, "src/content/blog/en-gb/a-post.mdx");
  assert.equal(r["/en-gb/legal/privacy"].sourcePath, "src/content/legal/en-gb/privacy.mdx");
  assert.equal(r["/en-gb/claude"].sourcePath, "src/content/connector/en-gb/claude.mdx");
  assert.equal(r["/de-de/claude"].sourcePath, "src/content/connector/de-de/claude.mdx");
  assert.equal(r["/en-gb/support"].sourcePath, "src/content/support/en-gb/support.mdx");
  assert.equal(r["/en-gb/support"].kind, "support");
  // de-de serves the English post as a fallback: no de-de file, so no source path.
  assert.equal(r["/de-de/blog/a-post"].sourcePath, null);
  assert.equal(r["/de-de/legal/privacy"].sourcePath, null);
  for (const p of ["/en-gb", "/en-gb/help/x", "/en-gb/plugins/y", "/en-gb/download"]) assert.equal(r[p].sourcePath, null, p);
});

test("1.3: contentPaths are the content collections, and every sourcePath matches its kind's file pattern", () => {
  const inv = run(contentFixture());
  assert.deepEqual(inv.contentPaths, CONTENT_PATHS);
  assert.deepEqual(inv.contentPaths.map((c) => c.kind), ["blog", "legal", "connector", "support"]);
  for (const c of inv.contentPaths) {
    assert.match(c.file, /^src\/content\/.*\{locale\}.*\{slug\}.*\.mdx$/);
    assert.match(c.url, /^\//);
  }
  const rows = inv.rows.filter((r) => r.sourcePath !== null);
  assert.equal(rows.length, 5);
  for (const r of rows) {
    const c = inv.contentPaths.find((x) => x.kind === r.kind);
    assert.ok(c, r.path);
    const re = new RegExp("^" + c.file.replace(/[.]/g, "\\.").replace("{locale}", r.locale).replace("{slug}", "[a-z0-9][a-z0-9-]{0,79}") + "$");
    assert.match(r.sourcePath, re);
    assert.match(r.sourcePath, /^src\/content\/[A-Za-z0-9._/-]{1,280}$/);
    assert.ok(!r.sourcePath.includes(".."));
  }
});

test("1.3: the real content tree: every content file on disk matches a contentPaths pattern", () => {
  const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), "..");
  for (const c of CONTENT_PATHS) {
    const dir = path.join(root, c.file.split("/{locale}")[0]);
    assert.ok(fs.existsSync(dir), dir);
    for (const loc of fs.readdirSync(dir)) for (const f of fs.readdirSync(path.join(dir, loc))) {
      assert.match(loc, /^[a-z]{2,3}-[a-z0-9]{2,8}$/);
      assert.match(f.replace(/\.mdx$/, ""), /^[a-z0-9][a-z0-9-]{0,79}$/, `${c.kind}/${loc}/${f}`);
    }
  }
});

test("1.3: wordingRules is the expansion of data/wording-rules.json, the guards' exact term lists", () => {
  const inv = run(std());
  assert.deepEqual(inv.wordingRules, publishedWordingRules(loadWordingRules()));
  assert.deepEqual(inv.wordingRules.rules.map((r) => r.id), ["compliance", "competitor-imitation"]);
});

test("1.3: contentSha256 covers wordingRules and contentPaths, so a rule change alone makes a new batch", () => {
  const fx = std();
  const base = run(fx);
  const wr = structuredClone(base.wordingRules);
  wr.rules[0].terms.push("zz-new");
  assert.notEqual(run(fx, { wordingRules: wr }).contentSha256, base.contentSha256);
  assert.notEqual(run(fx, { contentPaths: CONTENT_PATHS.slice(1) }).contentSha256, base.contentSha256);
  assert.equal(run(fx).contentSha256, base.contentSha256);
});
