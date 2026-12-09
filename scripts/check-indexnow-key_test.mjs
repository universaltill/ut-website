// Self-test of the IndexNow key guard (ut-docs#6893). Run: node --test scripts/check-indexnow-key_test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { checkKey } from "./check-indexnow-key.mjs";

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "ut-inkey-"));
process.on("exit", () => fs.rmSync(tmp, { recursive: true, force: true }));
const KEY = "0123456789abcdef0123456789abcdef";
let n = 0;
function repo(files) {
  const root = path.join(tmp, `r${n++}`);
  for (const [f, b] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), b); }
  fs.mkdirSync(path.join(root, "site"), { recursive: true });
  return { root, files: Object.keys(files) };
}

test("one key file, nowhere else: ok", () => {
  assert.deepEqual(checkKey(repo({ [`site/${KEY}.txt`]: KEY, "README.md": "nothing" })), []);
});
test("no key file", () => {
  assert.match(checkKey(repo({ "site/robots.txt": "x" }))[0], /no IndexNow key file/);
});
test("two key files", () => {
  assert.match(checkKey(repo({ [`site/${KEY}.txt`]: KEY, [`site/${"f".repeat(32)}.txt`]: "f".repeat(32) }))[0], /more than one/);
});
test("content is not the name", () => {
  assert.match(checkKey(repo({ [`site/${KEY}.txt`]: "abc" }))[0], /does not hold its own name/);
});
test("the key elsewhere in the repo", () => {
  const p = checkKey(repo({ [`site/${KEY}.txt`]: KEY, "scripts/x.mjs": `const k = "${KEY}"` }));
  assert.equal(p.length, 1); assert.match(p[0], /scripts\/x\.mjs/);
});
test("the sitemap or inventory lists it", () => {
  const r = repo({ [`site/${KEY}.txt`]: KEY });
  const dist = path.join(r.root, "dist"); fs.mkdirSync(path.join(dist, "seo"), { recursive: true });
  fs.writeFileSync(path.join(dist, "sitemap-0.xml"), `<loc>https://www.universaltill.com/${KEY}.txt</loc>`);
  fs.writeFileSync(path.join(dist, "seo", "inventory.json"), "{}");
  const p = checkKey({ ...r, dist });
  assert.equal(p.length, 1); assert.match(p[0], /sitemap-0\.xml/);
});
