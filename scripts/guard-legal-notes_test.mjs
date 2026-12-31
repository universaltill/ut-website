import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { findings, scan, LEGAL_DIR } from "./guard-legal-notes.mjs";

test("flags the notes that were live in the app privacy notice", () => {
  for (const t of [
    "[Owner to confirm the transfer wording.]",
    "**How long.** [Retention period to be set by the owner; no automatic deletion is in place yet.]",
    "Server logs: [retention period to be set by the owner; the earlier 90-day figure is unconfirmed].",
    "Items in [square brackets] are details we are still confirming.",
  ]) assert.ok(findings(t, "a.mdx").length > 0, t);
});
test("flags a note without brackets, in any case, and across a line break", () => {
  for (const t of ["Owner to confirm.", "owner\nto confirm", "Period to be set by the owner", "12 months (TBC)", "TODO: date", "The period is to be confirmed."]) {
    assert.ok(findings(t, "a.mdx").length > 0, t);
  }
});
test("names the file and the line", () => {
  assert.match(findings("one\ntwo\n[Owner to confirm.]", "a.mdx")[0], /^a\.mdx:3: /);
});
test("allows links, normal legal wording and comments that are not rendered", () => {
  for (const t of [
    "Email [support@universaltill.com](mailto:support@universaltill.com).",
    "See [the policy](/en-gb/legal/privacy/) and [the DPA](/en-gb/legal/dpa/).",
    "The shop owner confirms the change. We confirm we have it within 5 working days.",
    "{/* [Owner to confirm] is an internal\ncomment */}\nText.",
  ]) assert.deepEqual(findings(t, "a.mdx"), [], t);
});
test("scan fails on a planted note in any locale, passes on a clean tree, and never passes on nothing", () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), "gln-"));
  const dir = (l) => path.join(root, LEGAL_DIR, l);
  fs.mkdirSync(dir("en-gb"), { recursive: true });
  assert.equal(scan(root).length, 1);
  fs.writeFileSync(path.join(dir("en-gb"), "a.mdx"), "Final text.");
  assert.deepEqual(scan(root), []);
  fs.mkdirSync(dir("de-de"));
  fs.writeFileSync(path.join(dir("de-de"), "a.mdx"), "Text [Owner to confirm].");
  assert.equal(scan(root).length, 2);
  fs.rmSync(root, { recursive: true });
});
test("npm run build runs this guard first, so a deploy cannot skip it", () => {
  const pkg = JSON.parse(fs.readFileSync(new URL("../package.json", import.meta.url), "utf8"));
  assert.match(pkg.scripts.build, /^node scripts\/guard-legal-notes\.mjs && /);
});
