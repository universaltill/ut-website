// Guards on .github/workflows/deploy.yml (ut-docs#6893). Run: node --test scripts/deploy-workflow_test.mjs
// Text checks on the indentation the file uses (no YAML dependency).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

const wf = fs.readFileSync(new URL("../.github/workflows/deploy.yml", import.meta.url), "utf8");
const lines = wf.split("\n");
const block = (start, indent) => {
  const i = lines.findIndex((l) => l === start);
  assert.ok(i >= 0, `no line ${JSON.stringify(start)}`);
  const out = [];
  for (const l of lines.slice(i + 1)) { if (l.trim() && !l.startsWith(" ".repeat(indent + 1))) break; out.push(l); }
  return out.join("\n");
};

test("no top-level concurrency: the hourly check-only run never joins (or cancels) a deploy", () => {
  assert.equal(lines.some((l) => /^concurrency:/.test(l)), false);
  assert.doesNotMatch(block("  check:", 2), /concurrency:/);
});

test("the deploy job queues one at a time, never cancelled", () => {
  const deploy = block("  deploy:", 2);
  assert.match(deploy, /\n {4}concurrency:\n {6}group: deploy-website\n {6}cancel-in-progress: false\n/);
  assert.match(deploy, /\n {4}permissions:\n {6}contents: read\n {4}steps:/);
});

test("no pull_request trigger (the IndexNow log cache is written by the deploy only)", () => {
  assert.doesNotMatch(block("on:", 0), /pull_request/);
});

// ut-docs#8981: v0.46.3 came out before its Mac file. Comparing versions alone
// would count the site as current and never pick the file up.
test("the hourly check asks downloads-stale.sh, and the deploy knows the older releases", () => {
  const check = block("  check:", 2), deploy = block("  deploy:", 2);
  assert.match(check, /uses: actions\/checkout@/);
  assert.match(check, /bash scripts\/downloads-stale\.sh /);
  // A file still being uploaded is listed but cannot be downloaded yet.
  assert.match(check, /select\(\.state == "uploaded"\) \| \.name' > \/tmp\/assets\.txt/);
  assert.equal(deploy.match(/select\(\.state == "uploaded"\)/g)?.length, 2);
  assert.match(deploy, /bash scripts\/download-redirects\.sh "\$VER" \S+ site \S+/);
});
