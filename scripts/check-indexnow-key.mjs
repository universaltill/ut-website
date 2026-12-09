#!/usr/bin/env node
// CI guard (ut-docs#6893): the IndexNow key exists in exactly one place, the
// key file site/<32 hex>.txt holding its own name, and nowhere else in the
// repo; with --dist, the built sitemap and SEO inventory never list it.
// The key is public by design (it is served at /<key>.txt); the guard keeps it
// from being reused or copied around, so rotating it is one file.
import fs from "node:fs";
import path from "node:path";
import { execFileSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { findKey } from "./lib/indexnow.mjs";

/** Problems found (empty = ok). root is the repo; files lists its tracked files; dist is optional. */
export function checkKey({ root, files, dist = null }) {
  const problems = [];
  let key;
  try { key = findKey(path.join(root, "site")); } catch (e) { return [e.message]; }
  const own = `site/${key}.txt`;
  for (const f of files) {
    if (f === own) continue;
    let body;
    try { body = fs.readFileSync(path.join(root, f)); } catch { continue; }
    if (body.includes(key)) problems.push(`the IndexNow key appears in ${f}; it may live only in ${own}`);
  }
  if (dist) {
    const look = fs.readdirSync(dist).filter((f) => /^sitemap.*\.xml$/.test(f)).map((f) => path.join(dist, f));
    look.push(path.join(dist, "seo", "inventory.json"));
    for (const p of look) {
      if (fs.existsSync(p) && fs.readFileSync(p, "utf8").includes(key)) problems.push(`${path.relative(dist, p)} lists the IndexNow key file`);
    }
  }
  return problems;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const files = execFileSync("git", ["ls-files", "-z"], { cwd: root, encoding: "utf8" }).split("\0").filter(Boolean);
  const i = process.argv.indexOf("--dist");
  const problems = checkKey({ root, files, dist: i > 0 ? path.resolve(process.argv[i + 1]) : null });
  for (const p of problems) console.error(`check-indexnow-key: ${p}`);
  if (problems.length) process.exit(1);
  console.log("check-indexnow-key: OK, one key file, the key nowhere else");
}
