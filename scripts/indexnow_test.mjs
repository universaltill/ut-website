// Unit tests for IndexNow on the website (ut-docs#6893, ADR-0211 amendment
// #6893 section 3). No network: fetch is a function parameter.
// Run: node --test scripts/indexnow_test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  ENDPOINT, HOST, KEY_FILE_RE, signature, changedPaths, mapStatus, entry, validItem, mergeLog, findKey, submit, runSubmit,
} from "./lib/indexnow.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ut-indexnow-"));
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));
let n = 0;
const KEY = "0123456789abcdef0123456789abcdef";
const SHA = "a".repeat(40);
const NOW = new Date("2026-12-09T10:00:00Z");

const row = (p, extra = {}) => ({
  path: p, locale: "en-gb", kind: "marketing", noindex: false, title: "T " + p, description: null, canonical: null, hreflang: [], headings: [],
  bodyText: "body " + p, links: [{ href: "https://www.universaltill.com/en-gb/download", area: "chrome", internal: true, rel: null }, { href: "https://www.universaltill.com/en-gb/x", area: "body", internal: true, rel: null }],
  translated: null, fallbackElements: null, ...extra,
});
const inv = (rows, extra = {}) => ({ schemaVersion: "1.2", buildSha: SHA, rows, indexNow: [], ...extra });

test("changedPaths: added, changed, removed; chrome links ignored; body links count", () => {
  const prev = inv([row("/en-gb/a"), row("/en-gb/b"), row("/en-gb/c")]);
  const chromeOnly = row("/en-gb/a"); chromeOnly.links = [{ ...chromeOnly.links[0], href: "https://www.universaltill.com/en-gb/new-nav" }, chromeOnly.links[1]];
  const bodyLink = row("/en-gb/b"); bodyLink.links = [bodyLink.links[0], { ...bodyLink.links[1], href: "https://www.universaltill.com/en-gb/y" }];
  const next = inv([chromeOnly, bodyLink, row("/en-gb/d")]);
  const d = changedPaths(prev, next);
  assert.deepEqual(d, { ok: true, added: ["/en-gb/d"], changed: ["/en-gb/b"], removed: ["/en-gb/c"] });
  assert.equal(signature(row("/x")), signature(row("/x")));
});

test("changedPaths: no baseline for a missing, major-2 or broken previous copy", () => {
  const next = inv([row("/a")]);
  for (const prev of [null, undefined, {}, { schemaVersion: "2.0", rows: [] }, { schemaVersion: "1.1" }, "x", { schemaVersion: "1.1", rows: [{}] }]) {
    assert.deepEqual(changedPaths(prev, next), { ok: false, reason: "no_baseline" }, JSON.stringify(prev));
  }
  assert.deepEqual(changedPaths(inv([row("/a")], { schemaVersion: "1.0" }), next), { ok: true, added: [], changed: [], removed: [] });
});

test("mapStatus", () => {
  const want = { 200: "accepted", 202: "accepted", 400: "rejected", 403: "rejected", 422: "rejected", 429: "rate_limited", 500: "failed", 503: "failed", 404: "failed" };
  for (const [s, o] of Object.entries(want)) assert.equal(mapStatus(Number(s)), o, s);
});

test("entry and validItem follow the contract 1.2 item", () => {
  const e = entry({ id: "123-1", submittedAt: NOW, buildSha: SHA, urlCount: 150, httpStatus: 200, outcome: "accepted", message: "x".repeat(400), paths: Array.from({ length: 150 }, (_, i) => `/p${String(i).padStart(3, "0")}`) });
  assert.equal(e.endpoint, "api.indexnow.org");
  assert.equal(e.submittedAt, "2026-12-09T10:00:00Z");
  assert.equal(e.paths.length, 100);
  assert.equal(e.pathsOmitted, 50);
  assert.equal(e.message.length, 300);
  assert.ok(validItem(e));
  for (const bad of [{ ...e, id: "x" }, { ...e, outcome: "maybe" }, { ...e, buildSha: "A".repeat(40) }, { ...e, paths: ["rel"] }, { ...e, urlCount: 10001 }, { ...e, httpStatus: 99 }]) {
    assert.equal(validItem(bad), false, JSON.stringify(bad).slice(0, 80));
  }
});

test("mergeLog: valid only, dedupe by id, 90 days, newest 50", () => {
  const it = (id, daysAgo) => entry({ id, submittedAt: new Date(NOW.getTime() - daysAgo * 86400000), buildSha: SHA, urlCount: 0, httpStatus: null, outcome: "no_changes", message: null, paths: [] });
  const cache = [it("1-1", 1), it("2-1", 2), { id: "bad" }, it("3-1", 91)];
  const live = [it("1-1", 1), it("4-1", 3)];
  const out = mergeLog(cache, live, NOW);
  assert.deepEqual(out.map((x) => x.id), ["1-1", "2-1", "4-1"]);
  const many = Array.from({ length: 70 }, (_, i) => it(`${100 + i}-1`, i / 10));
  assert.equal(mergeLog(many, "not an array", NOW).length, 50);
  assert.equal(mergeLog(many, [], NOW)[0].id, "100-1");
});

test("findKey: exactly one 32-hex key file whose content is the key", () => {
  const dir = (files) => { const d = path.join(tmp, `k${n++}`); fs.mkdirSync(d); for (const [f, b] of Object.entries(files)) fs.writeFileSync(path.join(d, f), b); return d; };
  assert.equal(findKey(dir({ [KEY + ".txt"]: KEY + "\n", "robots.txt": "x" })), KEY);
  assert.throws(() => findKey(dir({})), /no IndexNow key file/);
  assert.throws(() => findKey(dir({ [KEY + ".txt"]: KEY, ["f".repeat(32) + ".txt"]: "f".repeat(32) })), /more than one/);
  assert.throws(() => findKey(dir({ [KEY + ".txt"]: "other" })), /does not hold its own name/);
  assert.ok(KEY_FILE_RE.test(KEY + ".txt"));
});

// A fake fetch: answers the key-file GET and the POST from queues.
function fakeFetch({ keyStatus = 200, keyBody = KEY, posts = [] } = {}) {
  const calls = [];
  const fn = async (url, init = {}) => {
    calls.push({ url: String(url), init });
    if (String(url) === `https://${HOST}/${KEY}.txt`) return new Response(keyBody, { status: keyStatus });
    if (String(url) === ENDPOINT) {
      const p = posts.shift();
      if (p instanceof Error) throw p;
      return new Response(p?.body ?? "", { status: p?.status ?? 200 });
    }
    throw new Error("unexpected URL " + url);
  };
  return { fn, calls, posts: () => calls.filter((c) => c.url === ENDPOINT) };
}

const base = { id: "123-1", buildSha: SHA, key: KEY, now: () => NOW, sleep: async () => {} };
const prev = inv([row("/en-gb/a"), row("/en-gb/gone")]);
const next = inv([row("/en-gb/a", { title: "changed" }), row("/en-gb/new")]);

test("submit: the exact body, then each answer's outcome", async () => {
  const f = fakeFetch({ posts: [{ status: 200 }] });
  const e = await submit({ ...base, prev, next, fetch: f.fn });
  assert.equal(e.outcome, "accepted");
  assert.equal(e.httpStatus, 200);
  assert.equal(e.urlCount, 3);
  assert.deepEqual(e.paths, ["/en-gb/a", "/en-gb/gone", "/en-gb/new"]);
  const post = f.posts()[0];
  assert.equal(post.init.method, "POST");
  assert.equal(post.init.headers["Content-Type"], "application/json; charset=utf-8");
  const body = JSON.parse(post.init.body);
  assert.deepEqual(Object.keys(body).sort(), ["host", "key", "urlList"]);
  assert.equal(body.host, "www.universaltill.com");
  assert.equal(body.key, KEY);
  assert.deepEqual(body.urlList, ["https://www.universaltill.com/en-gb/a", "https://www.universaltill.com/en-gb/gone", "https://www.universaltill.com/en-gb/new"]);
  assert.ok(validItem(e));

  const cases = [[202, "accepted", 1], [400, "rejected", 1], [403, "rejected", 1], [422, "rejected", 1], [429, "rate_limited", 1]];
  for (const [status, outcome, posts] of cases) {
    const g = fakeFetch({ posts: [{ status, body: "answer " + status }] });
    const r = await submit({ ...base, prev, next, fetch: g.fn });
    assert.equal(r.outcome, outcome, String(status));
    assert.equal(r.httpStatus, status);
    assert.equal(g.posts().length, posts, String(status));
    assert.equal(r.message, status === 202 ? "answer 202" : "answer " + status);
  }
  // 500 is retried once; a second 500 is failed.
  const h = fakeFetch({ posts: [{ status: 500 }, { status: 200 }] });
  assert.equal((await submit({ ...base, prev, next, fetch: h.fn })).outcome, "accepted");
  assert.equal(h.posts().length, 2);
  const h2 = fakeFetch({ posts: [{ status: 503 }, { status: 502, body: "bad gateway" }] });
  const r2 = await submit({ ...base, prev, next, fetch: h2.fn });
  assert.equal(r2.outcome, "failed"); assert.equal(r2.httpStatus, 502); assert.equal(h2.posts().length, 2);
  // A network error twice, and a timeout: failed, no status.
  const net = fakeFetch({ posts: [new TypeError("fetch failed"), new TypeError("fetch failed")] });
  const r3 = await submit({ ...base, prev, next, fetch: net.fn });
  assert.equal(r3.outcome, "failed"); assert.equal(r3.httpStatus, null); assert.match(r3.message, /fetch failed/);
  const to = fakeFetch({ posts: [Object.assign(new Error("timed out"), { name: "TimeoutError" }), Object.assign(new Error("timed out"), { name: "TimeoutError" })] });
  assert.equal((await submit({ ...base, prev, next, fetch: to.fn })).outcome, "failed");
});

test("submit: no POST when nothing changed, no baseline, too many, or the key file is not live", async () => {
  const f = fakeFetch();
  assert.equal((await submit({ ...base, prev: next, next, fetch: f.fn })).outcome, "no_changes");
  assert.equal((await submit({ ...base, prev: null, next, fetch: f.fn })).outcome, "no_baseline");
  const big = inv(Array.from({ length: 10001 }, (_, i) => row(`/p${i}`)));
  const tm = await submit({ ...base, prev: inv([]), next: big, fetch: f.fn });
  assert.equal(tm.outcome, "too_many"); assert.equal(tm.urlCount, 0); assert.ok(validItem(tm));
  assert.equal(f.calls.length, 0);
  for (const k of [{ keyStatus: 404 }, { keyBody: "different" }]) {
    const g = fakeFetch(k);
    const r = await submit({ ...base, prev, next, fetch: g.fn });
    assert.equal(r.outcome, "key_file_unreachable");
    assert.equal(g.posts().length, 0);
    assert.ok(validItem(r));
  }
});

test("runSubmit: writes the merged log, warns, never throws", async () => {
  const d = path.join(tmp, `r${n++}`); fs.mkdirSync(path.join(d, "dist", "seo"), { recursive: true });
  fs.writeFileSync(path.join(d, "dist", KEY + ".txt"), KEY);
  fs.writeFileSync(path.join(d, "dist", "seo", "inventory.json"), JSON.stringify(next));
  fs.writeFileSync(path.join(d, "prev.json"), JSON.stringify(prev));
  const logs = [];
  const args = { prev: path.join(d, "prev.json"), next: path.join(d, "dist", "seo", "inventory.json"), logIn: path.join(d, "log.json"), logOut: path.join(d, "log.json"), dist: path.join(d, "dist") };
  const env = { GITHUB_RUN_ID: "123", GITHUB_RUN_ATTEMPT: "2", GITHUB_SHA: SHA };
  const e = await runSubmit({ ...args, env, fetch: fakeFetch({ posts: [{ status: 429 }] }).fn, now: () => NOW, sleep: async () => {}, log: (s) => logs.push(s) });
  assert.equal(e.outcome, "rate_limited");
  assert.equal(e.id, "123-2");
  const written = JSON.parse(fs.readFileSync(args.logOut, "utf8"));
  assert.deepEqual(written.map((x) => x.id), ["123-2"]);
  assert.ok(logs.some((s) => s.startsWith("::warning::")));
  // A thrown error (no key file) still writes a failed entry and returns.
  fs.rmSync(path.join(d, "dist", KEY + ".txt"));
  const e2 = await runSubmit({ ...args, env: { ...env, GITHUB_RUN_ID: "124", GITHUB_RUN_ATTEMPT: "1" }, fetch: () => { throw new Error("no network in tests"); }, now: () => NOW, sleep: async () => {}, log: (s) => logs.push(s) });
  assert.equal(e2.outcome, "failed");
  assert.match(e2.message, /no IndexNow key file/);
  assert.deepEqual(JSON.parse(fs.readFileSync(args.logOut, "utf8")).map((x) => x.id), ["124-1", "123-2"]);
});

// ---- review round 1 (Fable 5.2) -----------------------------------------------------
import { workflowText, SIGNATURE_FIELDS } from "./lib/indexnow.mjs";

test("L3: third-party text can't start a workflow command", () => {
  assert.equal(workflowText("ok\r\n::error::boom\n::add-mask::x"), "ok error::boom add-mask::x");
  assert.equal(workflowText("::warning::x"), "warning::x");
  assert.equal(workflowText(null), "");
});

test("L3: runSubmit prints IndexNow's answer on one line, never as a command", async () => {
  const d = path.join(tmp, `w${n++}`); fs.mkdirSync(path.join(d, "dist", "seo"), { recursive: true });
  fs.writeFileSync(path.join(d, "dist", KEY + ".txt"), KEY);
  fs.writeFileSync(path.join(d, "dist", "seo", "inventory.json"), JSON.stringify(next));
  fs.writeFileSync(path.join(d, "prev.json"), JSON.stringify(prev));
  const logs = [];
  await runSubmit({ prev: path.join(d, "prev.json"), next: path.join(d, "dist", "seo", "inventory.json"), logIn: path.join(d, "l.json"), logOut: path.join(d, "l.json"), dist: path.join(d, "dist"),
    env: { GITHUB_RUN_ID: "9", GITHUB_RUN_ATTEMPT: "1", GITHUB_SHA: SHA }, fetch: fakeFetch({ posts: [{ status: 403, body: "bad\n::set-output name=x::y\r\n::error::pwned" }] }).fn, now: () => NOW, sleep: async () => {}, log: (s) => logs.push(s) });
  for (const l of logs.flatMap((s) => s.split(/\r?\n/))) {
    assert.ok(!/^::(?!warning::IndexNow )/.test(l), `a line starts a command: ${l}`);
  }
});

test("L5: a new row field doesn't mark every page changed; a listed field does", () => {
  const a = row("/x");
  assert.equal(signature({ ...a, laterField: 1 }), signature(a));
  for (const f of SIGNATURE_FIELDS) {
    if (f === "path" || f === "links") continue;
    assert.notEqual(signature({ ...a, [f]: "different" }), signature(a), f);
  }
  const prevInv = inv([row("/a")], { schemaVersion: "1.1" });
  const nextInv = inv([{ ...row("/a"), aFieldOfVersion1_3: [] }]);
  assert.deepEqual(changedPaths(prevInv, nextInv), { ok: true, added: [], changed: [], removed: [] });
});

test("contract paths and a future submittedAt", () => {
  const e = entry({ id: "1-1", submittedAt: NOW, buildSha: SHA, urlCount: 1, outcome: "accepted", httpStatus: 200, paths: ["/a b"] });
  assert.equal(validItem(e), false);
  const fut = entry({ id: "2-1", submittedAt: new Date(NOW.getTime() + 3600e3), buildSha: SHA, urlCount: 0, outcome: "no_changes" });
  assert.deepEqual(mergeLog([fut], [], NOW), []);
});

// ---- review round 2 (Fable 5.2) -----------------------------------------------------
test("L1: control characters never reach the record", () => {
  const e = entry({ id: "1-1", submittedAt: NOW, buildSha: SHA, urlCount: 0, outcome: "failed", message: "a\u0000b\u001bc\u0085d\te\nf" });
  assert.equal(e.message, "abcd\te\nf");
  assert.ok(validItem(e));
  assert.equal(validItem({ ...e, message: "x\u0000" }), false);
});

test("L2: legacy ##[ commands and control characters are neutralised", () => {
  for (const [input, want] of [
    ["##[add-mask]x", "add-mask]x"], ["x ##[error]y", "x error]y"], ["a\u001b[31mred", "a[31mred"], ["b\u009bc", "bc"], ["::error::z", "error::z"],
  ]) assert.equal(workflowText(input), want, JSON.stringify(input));
  assert.doesNotMatch(workflowText("##[group]a ##[endgroup] ::x::y"), /##\[|(^|\s)::/);
});

test("signature: key order inside objects doesn't matter; jsonLd and faqQuestions count", () => {
  const a = row("/x", { hreflang: [{ hreflang: "de-DE", href: "/de" }] });
  const b = row("/x", { hreflang: [{ href: "/de", hreflang: "de-DE" }] });
  assert.equal(signature(a), signature(b));
  assert.notEqual(signature({ ...a, jsonLd: ["{}"] }), signature({ ...a, jsonLd: [] }));
  assert.notEqual(signature({ ...a, faqQuestions: 2 }), signature({ ...a, faqQuestions: 3 }));
  assert.equal(signature({ ...a, translated: true }), signature({ ...a, translated: false }));
});
