// Unit tests for data/wording-rules.json and scripts/lib/wording-rules.mjs (ut-docs#6899).
// Run: node --test scripts/wording-rules_test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { RULES_FILE, loadWordingRules, termsFor, publishedWordingRules, validateWordingRules } from "./lib/wording-rules.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const src = loadWordingRules();

test("the rules file is the repo's data/wording-rules.json and validates", () => {
  assert.equal(RULES_FILE, path.join(ROOT, "data", "wording-rules.json"));
  assert.doesNotThrow(() => validateWordingRules(src));
  assert.equal(src.version, 1);
});

test("compliance: the ut-docs#667 list, 20 terms, lowercase, the umlaut form included", () => {
  const t = termsFor(src, "compliance");
  assert.equal(t.length, 20);
  assert.ok(t.includes("gobd-konform"));
  assert.ok(t.includes("wir übernehmen ihre §146a-anmeldung"));
  for (const x of t) assert.equal(x, x.toLowerCase());
});

test("competitor-imitation: names × suffixes/prefixes, then the ambiguous forms, in the bash guard's order", () => {
  const c = src.competitor;
  const want = [];
  for (const n of [...c.names, ...c.productNames]) {
    for (const s of c.suffixes) want.push(n + s);
    for (const p of c.prefixes) want.push(p + n);
  }
  want.push(...c.ambiguous);
  const got = termsFor(src, "competitor-imitation");
  assert.deepEqual(got, want);
  assert.ok(got.includes("sumup-style"));
  assert.ok(got.includes("wie ready2order"));
  assert.ok(!got.includes("sumup"), "the bare name is not an imitation term");
});

test("published rules: version, two rules with literal terms, the markers", () => {
  const p = publishedWordingRules(src);
  assert.equal(p.version, 1);
  assert.deepEqual(p.rules.map((r) => r.id), ["compliance", "competitor-imitation"]);
  assert.deepEqual(p.rules.map((r) => r.source), ["ut-docs#667", "ADR-0106 D"]);
  assert.deepEqual(p.rules[0].terms, termsFor(src, "compliance"));
  assert.deepEqual(p.rules[1].terms, termsFor(src, "competitor-imitation"));
  assert.deepEqual(p.markers, ["compliance-claim:allow", "naming-rule:allow", "plan-name:allow", "claim-ok"]);
  // Inside the contract limits (ut-docs reference/contracts/seo-inventory.md 1.3).
  assert.ok(p.rules.length <= 8);
  assert.ok(p.rules.reduce((a, r) => a + r.terms.length, 0) <= 1000);
  for (const r of p.rules) for (const t of r.terms) assert.ok([...t].length >= 1 && [...t].length <= 100);
});

test("validate: refuses an empty term, a control character, an upper-case term, a missing list", () => {
  const bad = (f) => { const x = structuredClone(src); f(x); return () => validateWordingRules(x); };
  assert.throws(bad((x) => x.compliance.terms.push("")), /empty/);
  assert.throws(bad((x) => x.compliance.terms.push("a\u0007b")), /control/);
  assert.throws(bad((x) => x.compliance.terms.push("Fully")), /lower/);
  assert.throws(bad((x) => delete x.competitor.names), /names/);
  assert.throws(bad((x) => { x.version = 2; }), /version/);
});

test("CLI prints one term per line for a rule id, reading WORDING_RULES_FILE when set", () => {
  const cli = path.join(ROOT, "scripts", "lib", "wording-rules.mjs");
  const out = execFileSync(process.execPath, [cli, "compliance"], { encoding: "utf8" });
  assert.deepEqual(out.trimEnd().split("\n"), termsFor(src, "compliance"));
  const tmp = fs.mkdtempSync(path.join(ROOT, ".tmp-wr-"));
  try {
    const f = path.join(tmp, "r.json");
    const x = structuredClone(src); x.compliance.terms.push("zzz-new-term");
    fs.writeFileSync(f, JSON.stringify(x));
    const out2 = execFileSync(process.execPath, [cli, "compliance"], { encoding: "utf8", env: { ...process.env, WORDING_RULES_FILE: f } });
    assert.ok(out2.split("\n").includes("zzz-new-term"));
    assert.throws(() => execFileSync(process.execPath, [cli, "nope"], { stdio: "pipe" }));
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
