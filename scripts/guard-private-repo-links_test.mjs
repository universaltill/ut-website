import test from "node:test";
import assert from "node:assert/strict";
import { findings, scan, ALLOWED_PUBLIC_REPOS } from "./guard-private-repo-links.mjs";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

test("flags the private ut-docs link in an i18n string", () => {
  const t = `"k": "see <a href=\\"https://github.com/universaltill/ut-docs\\">ut-docs</a>"`;
  const f = findings(t, "i18n/en.json");
  assert.equal(f.length, 1);
  assert.match(f[0], /universaltill\/ut-docs/);
});
test("flags raw and .git forms and other private repos", () => {
  assert.equal(findings("https://raw.githubusercontent.com/universaltill/ut-cloud/main/x", "a").length, 1);
  assert.equal(findings("https://github.com/universaltill/ut-infra.git", "a").length, 1);
  assert.equal(findings("https://github.com/UniversalTill/ut-docs/blob/main/adr", "a").length, 1);
});
test("allows public repos, including plugin repos, and other orgs", () => {
  assert.deepEqual(findings("https://github.com/universaltill/universal-till/blob/main/docs/plugin_guidelines.md", "a"), []);
  assert.deepEqual(findings("https://github.com/universaltill/ut-plugin-faq https://github.com/other/ut-docs", "a"), []);
});
test("a bare mention of a name is not a link", () => {
  assert.deepEqual(findings("ut-docs#4320 and ut-docs/reference/x.md", "a"), []);
});
test("scan fails on a planted link and passes on a clean tree", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "grd-"));
  fs.mkdirSync(path.join(root, "i18n"));
  fs.writeFileSync(path.join(root, "i18n/en.json"), `{"a":"https://github.com/universaltill/universal-till"}`);
  assert.deepEqual(scan(root), []);
  fs.writeFileSync(path.join(root, "i18n/de.json"), `{"a":"https://github.com/universaltill/ut-docs"}`);
  assert.equal(scan(root).length, 1);
});
test("allow-list holds no known private repo", () => {
  for (const r of ["ut-docs", "ut-cloud", "ut-infra", "ut-my-shop", "ut-admin-app", "bug-reports"]) assert.ok(!ALLOWED_PUBLIC_REPOS.has(r));
});
