// IndexNow on the website (ut-docs#6893, ADR-0211 amendment #6893 section 3).
// After a deploy, the URLs that deploy changed (rows added, rows whose content
// changed, rows removed; navigation links ignored) are sent in one POST to
// api.indexnow.org, which shares them with every participating engine. The
// result becomes one indexNow[] item (inventory contract 1.2) that the next
// build carries into its inventory, where ut-cloud reads it.
//
// Nothing here is secret: the key is public by design (it is served at
// /<key>.txt). No token, no call to ut-cloud. Pure functions plus submit(),
// whose fetch, clock and sleep are parameters (tests never touch the network).
import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

export const ENDPOINT = "https://api.indexnow.org/indexnow";
export const ENDPOINT_HOST = "api.indexnow.org";
export const HOST = "www.universaltill.com";
export const SITE = "https://" + HOST;
export const KEY_RE = /^[0-9a-f]{32}$/;
export const KEY_FILE_RE = /^[0-9a-f]{32}\.txt$/;
export const MAX_URLS = 10000;
export const MAX_PATHS = 100;
export const MAX_MESSAGE = 300;
export const MAX_LOG = 50;
export const MAX_AGE_MS = 90 * 24 * 3600 * 1000;
export const TIMEOUT_MS = 30000;
export const RETRY_AFTER_MS = 10000;
export const OUTCOMES = ["accepted", "rejected", "rate_limited", "failed", "no_changes", "no_baseline", "too_many", "key_file_unreachable"];

const cmp = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);

/**
 * The row fields a page's signature covers (review round 1 L5): a fixed list, so a field a later inventory version
 * adds doesn't mark every page changed at once. `links` count without the navigation ("chrome") links, so a menu
 * change resubmits nothing. `jsonLd` and `faqQuestions` are in (review round 2): structured data is what search
 * engines show as rich results, so a change there is worth a recrawl. `translated` and `fallbackElements` are not:
 * they are derived from the text already covered. Add a field here deliberately, knowing the next deploy then
 * resubmits every page that has it.
 */
export const SIGNATURE_FIELDS = ["path", "locale", "kind", "noindex", "title", "description", "canonical", "hreflang", "headings", "bodyText", "links", "faqQuestions", "jsonLd"];

/** JSON with object keys sorted at every level, so key order never changes a signature. */
function canonical(v) {
  if (Array.isArray(v)) return "[" + v.map(canonical).join(",") + "]";
  if (isObj(v)) return "{" + Object.keys(v).sort().map((k) => JSON.stringify(k) + ":" + canonical(v[k])).join(",") + "}";
  return JSON.stringify(v === undefined ? null : v);
}

/** A row's content signature over SIGNATURE_FIELDS (canonical JSON). */
export function signature(row) {
  const pick = {};
  for (const f of SIGNATURE_FIELDS) pick[f] = row[f] === undefined ? null : row[f];
  if (Array.isArray(pick.links)) pick.links = pick.links.filter((l) => !(isObj(l) && l.area === "chrome"));
  return crypto.createHash("sha256").update(canonical(pick)).digest("hex");
}

/** s without C0 controls (tab and newline kept), DEL and C1 controls (review round 2 L1: Postgres refuses NUL). */
export const stripControls = (s) => s.replace(/[\u0000-\u0008\u000b-\u001f\u007f-\u009f]/g, "");

/**
 * Third-party text made safe for the Actions log (review rounds 1–2, L3/L2): one line (CR/LF become spaces), no
 * other control character (ESC, C0, C1), no "::" command at the start of a word and no legacy "##[" command anywhere,
 * so IndexNow's answer can never be read as a workflow command.
 */
export function workflowText(s) {
  return String(s ?? "").replace(/[\r\n]+/g, " ").replace(/[\u0000-\u001f\u007f-\u009f]/g, "")
    .replace(/##\[/g, "").replace(/(^|\s)(::)+/g, "$1").replace(/\s+/g, " ").trim();
}

export const MAX_SKEW_MS = 10 * 60 * 1000;

const usable = (inv) => isObj(inv) && typeof inv.schemaVersion === "string" && /^1\./.test(inv.schemaVersion) &&
  Array.isArray(inv.rows) && inv.rows.every((r) => isObj(r) && typeof r.path === "string" && r.path.startsWith("/"));

/** The paths this build changed against the previous deploy's inventory, sorted; {ok:false} when prev can't be read. */
export function changedPaths(prev, next) {
  if (!usable(prev)) return { ok: false, reason: "no_baseline" };
  if (!usable(next)) throw new Error("indexnow: this build's inventory is not a readable 1.x inventory");
  const before = new Map(prev.rows.map((r) => [r.path, signature(r)]));
  const after = new Map(next.rows.map((r) => [r.path, signature(r)]));
  const added = [], changed = [], removed = [];
  for (const [p, s] of after) {
    if (!before.has(p)) added.push(p);
    else if (before.get(p) !== s) changed.push(p);
  }
  for (const p of before.keys()) if (!after.has(p)) removed.push(p);
  return { ok: true, added: added.sort(cmp), changed: changed.sort(cmp), removed: removed.sort(cmp) };
}

/** IndexNow's HTTP status → the item's outcome. */
export function mapStatus(status) {
  if (status === 200 || status === 202) return "accepted";
  if (status === 400 || status === 403 || status === 422) return "rejected";
  if (status === 429) return "rate_limited";
  return "failed";
}

const iso = (d) => new Date(d).toISOString().replace(/\.\d{3}Z$/, "Z");
const cut = (s) => {
  if (typeof s !== "string") return null;
  const t = [...stripControls(s)].slice(0, MAX_MESSAGE).join("");
  return t === "" ? null : t;
};

/** One indexNow[] item (contract 1.2). paths are the submitted ones; the first 100 are listed. */
export function entry({ id, submittedAt, buildSha, urlCount, httpStatus = null, outcome, message = null, paths = [] }) {
  const sorted = [...paths].sort(cmp);
  return {
    id, submittedAt: iso(submittedAt), buildSha, endpoint: ENDPOINT_HOST, urlCount, httpStatus, outcome,
    message: cut(message), paths: sorted.slice(0, MAX_PATHS), pathsOmitted: Math.max(0, sorted.length - MAX_PATHS),
  };
}

const intIn = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

/** Whether x is a valid contract-1.2 item (the rules ut-cloud checks). */
export function validItem(x) {
  return isObj(x) &&
    typeof x.id === "string" && /^[0-9]{1,20}-[0-9]{1,4}$/.test(x.id) &&
    typeof x.submittedAt === "string" && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(x.submittedAt) && !Number.isNaN(Date.parse(x.submittedAt)) &&
    typeof x.buildSha === "string" && /^[0-9a-f]{40}$/.test(x.buildSha) &&
    typeof x.endpoint === "string" && x.endpoint.length >= 1 && [...x.endpoint].length <= 64 &&
    intIn(x.urlCount, 0, MAX_URLS) &&
    (x.httpStatus === null || intIn(x.httpStatus, 100, 599)) &&
    OUTCOMES.includes(x.outcome) &&
    (x.message === null || (typeof x.message === "string" && [...x.message].length <= MAX_MESSAGE && stripControls(x.message) === x.message)) &&
    Array.isArray(x.paths) && x.paths.length <= MAX_PATHS && x.paths.every((p) => typeof p === "string" && /^\/[\x21-\x7e]*$/.test(p) && p.length <= 2048) &&
    intIn(x.pathsOmitted, 0, Number.MAX_SAFE_INTEGER);
}

/** The log the next build carries: valid items of both lists, one per id, none over 90 days, newest 50. */
export function mergeLog(cacheLog, liveIndexNow, now) {
  const byId = new Map();
  for (const list of [cacheLog, liveIndexNow]) {
    if (!Array.isArray(list)) continue;
    for (const x of list) if (validItem(x) && !byId.has(x.id)) byId.set(x.id, x);
  }
  const oldest = now.getTime() - MAX_AGE_MS;
  const newest = now.getTime() + MAX_SKEW_MS;
  return [...byId.values()].filter((x) => Date.parse(x.submittedAt) >= oldest && Date.parse(x.submittedAt) <= newest)
    .sort((a, b) => cmp(b.submittedAt, a.submittedAt) || cmp(b.id, a.id)).slice(0, MAX_LOG);
}

/** The key: the one <32 hex>.txt file in dir, holding its own name. */
export function findKey(dir) {
  const files = fs.readdirSync(dir).filter((f) => KEY_FILE_RE.test(f));
  if (files.length === 0) throw new Error(`indexnow: no IndexNow key file (<32 hex>.txt) in ${dir}`);
  if (files.length > 1) throw new Error(`indexnow: more than one IndexNow key file in ${dir}`);
  const key = files[0].slice(0, -4);
  if (fs.readFileSync(path.join(dir, files[0]), "utf8").trim() !== key) throw new Error(`indexnow: ${files[0]} does not hold its own name`);
  return key;
}

const errText = (e) => (e && e.name === "TimeoutError" ? "timed out" : String(e?.message || e));

/**
 * One deploy's submission: diff, check the live key file, POST once (one retry after 10 s on a network error or a
 * 5xx; never on 429). Returns the item; never throws for an IndexNow answer.
 */
export async function submit({ prev, next, key, id, buildSha, fetch, now = () => new Date(), sleep = (ms) => new Promise((r) => setTimeout(r, ms)) }) {
  const at = now();
  const make = (o) => entry({ id, submittedAt: at, buildSha, urlCount: 0, ...o });
  const d = changedPaths(prev, next);
  if (!d.ok) return make({ outcome: "no_baseline", message: "no readable previous inventory; nothing submitted" });
  const paths = [...new Set([...d.added, ...d.changed, ...d.removed])].sort(cmp);
  if (paths.length === 0) return make({ outcome: "no_changes" });
  if (paths.length > MAX_URLS) return make({ outcome: "too_many", message: `${paths.length} changed URLs, over IndexNow's ${MAX_URLS}` });
  try {
    const r = await fetch(`${SITE}/${key}.txt`, { signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error" });
    const body = (await r.text()).trim();
    if (r.status !== 200 || body !== key) return make({ outcome: "key_file_unreachable", message: `the key file answered ${r.status}${r.status === 200 ? " with another content" : ""}` });
  } catch (e) {
    return make({ outcome: "key_file_unreachable", message: "the key file could not be fetched: " + errText(e) });
  }
  const body = JSON.stringify({ host: HOST, key, urlList: paths.map((p) => SITE + p) });
  let status = null, message = null;
  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const r = await fetch(ENDPOINT, { method: "POST", headers: { "Content-Type": "application/json; charset=utf-8" }, body, signal: AbortSignal.timeout(TIMEOUT_MS), redirect: "error" });
      status = r.status;
      message = await r.text().catch(() => "");
      if (status < 500) break;
    } catch (e) {
      status = null;
      message = errText(e);
    }
    if (attempt === 1) await sleep(RETRY_AFTER_MS);
  }
  const outcome = status === null ? "failed" : mapStatus(status);
  return make({ urlCount: paths.length, httpStatus: status, outcome, message, paths });
}

const readJSON = (p) => { try { return p ? JSON.parse(fs.readFileSync(p, "utf8")) : null; } catch { return null; } };

/**
 * The deploy step: submit, add the item to the log, write the merged log, print a summary. Always returns (the site
 * is already live; a failed ping fails nothing): a thrown error becomes a `failed` item.
 */
export async function runSubmit({ prev, next, logIn, logOut, dist, env = {}, fetch, now = () => new Date(), sleep, log = console.log }) {
  const id = `${/^\d{1,20}$/.test(env.GITHUB_RUN_ID ?? "") ? env.GITHUB_RUN_ID : "0"}-${/^\d{1,4}$/.test(env.GITHUB_RUN_ATTEMPT ?? "") ? env.GITHUB_RUN_ATTEMPT : "1"}`;
  const nextInv = readJSON(next);
  const buildSha = /^[0-9a-f]{40}$/.test(env.GITHUB_SHA ?? "") ? env.GITHUB_SHA : nextInv?.buildSha;
  let item;
  try {
    const key = findKey(dist ?? path.dirname(path.dirname(next)));
    if (!nextInv) throw new Error("indexnow: this build's inventory can't be read");
    item = await submit({ prev: readJSON(prev), next: nextInv, key, id, buildSha, fetch, now, sleep });
  } catch (e) {
    item = entry({ id, submittedAt: now(), buildSha, urlCount: 0, httpStatus: null, outcome: "failed", message: errText(e), paths: [] });
  }
  const logged = mergeLog([item, ...(Array.isArray(readJSON(logIn)) ? readJSON(logIn) : [])], [], now());
  if (!validItem(item)) log(`::warning::IndexNow: this deploy's record is not valid (build SHA missing?) and is not kept`);
  try {
    fs.mkdirSync(path.dirname(logOut), { recursive: true });
    fs.writeFileSync(logOut, JSON.stringify(logged) + "\n");
  } catch (e) {
    log(`::warning::IndexNow: the log could not be written: ${workflowText(errText(e))}`);
  }
  const msg = item.message ? ": " + workflowText(item.message) : "";
  log(`IndexNow: ${item.outcome}, ${item.urlCount} URLs, HTTP ${item.httpStatus ?? "-"}${msg}`);
  if (item.outcome !== "accepted" && item.outcome !== "no_changes") {
    log(`::warning::IndexNow ${item.outcome}${msg} (the deploy itself succeeded)`);
  }
  return item;
}
