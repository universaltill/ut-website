#!/usr/bin/env node
// Fails when a page, string or template of this public site links to a
// github.com/universaltill/<repo> that is not on the public allow-list below
// (ut-docs#7841: the plugins page linked the PRIVATE ut-docs repo — visitors
// got a 404 and an internal repo name leaked). A repo that is not listed is
// treated as private, so a new link needs a deliberate allow-list edit.
//
//   node scripts/guard-private-repo-links.mjs            scan the tree
//   node scripts/guard-private-repo-links.mjs --verify   also check every
//       allow-listed repo is really public (needs `gh`; run by hand, not in CI)
//
// Keep ALLOWED_PUBLIC_REPOS to repos whose visibility is PUBLIC. Plugin repos
// are matched by the ut-plugin-* prefix only when listed in plugins data, so
// they are named here explicitly.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execFileSync } from "node:child_process";

export const ALLOWED_PUBLIC_REPOS = new Set([
  "universal-till", "universal-core", "ut-website", "ut-translations", "ut-uptime", "modernc-libc",
  "ut-plugin-button-nosale", "ut-plugin-channel-demo", "ut-plugin-channel-demo-delivery",
  "ut-plugin-channel-shopify", "ut-plugin-export-mtd-uk", "ut-plugin-faq", "ut-plugin-import-eposnow",
  "ut-plugin-integration-ai", "ut-plugin-integration-webhook", "ut-plugin-language-de",
  "ut-plugin-language-es", "ut-plugin-language-pt", "ut-plugin-page-appointments",
  "ut-plugin-page-service-logbook", "ut-plugin-payment-demo", "ut-plugin-payment-eposnow",
  "ut-plugin-payment-qrpay", "ut-plugin-payment-stripe", "ut-plugin-payment-sumup",
  "ut-plugin-payment-zvt", "ut-plugin-tax-de", "ut-plugin-tax-uk", "ut-plugin-theme-buttons-left",
  "ut-plugin-theme-midnight", "ut-plugin-theme-screen-top", "ut-plugin-themes",
]);

const SCAN_DIRS = ["i18n", "site", "src", "data", "cms"];
const SKIP_DIRS = new Set(["node_modules", ".git", "dist", "test-results", "tests"]);
const EXT = /\.(json|html|js|mjs|ts|astro|md|mdx|txt|xml|yml|yaml|css)$/;
// github.com/<org>/<repo> and the raw/api/pages hosts that name the same repo.
const LINK = /(?:github\.com|raw\.githubusercontent\.com|api\.github\.com\/repos)\/universaltill\/([A-Za-z0-9._-]+)/gi;

export function findings(text, file, allowed = ALLOWED_PUBLIC_REPOS) {
  const out = [];
  for (const m of text.matchAll(LINK)) {
    const repo = m[1].replace(/\.git$/, "");
    if (!allowed.has(repo)) {
      const line = text.slice(0, m.index).split("\n").length;
      out.push(`${file}:${line}: links to non-allow-listed (private?) repo universaltill/${repo}`);
    }
  }
  return out;
}

function* walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(e.name)) continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (EXT.test(e.name)) yield p;
  }
}

export function scan(root) {
  const bad = [];
  for (const d of SCAN_DIRS) for (const f of walk(path.join(root, d))) {
    bad.push(...findings(fs.readFileSync(f, "utf8"), path.relative(root, f)));
  }
  return bad;
}

if (fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const bad = scan(root);
  if (process.argv.includes("--verify")) {
    for (const r of ALLOWED_PUBLIC_REPOS) {
      const v = execFileSync("gh", ["repo", "view", `universaltill/${r}`, "--json", "visibility", "-q", ".visibility"]).toString().trim();
      if (v !== "PUBLIC") bad.push(`allow-list: universaltill/${r} is ${v}, not PUBLIC`);
    }
  }
  if (bad.length) {
    console.error("guard-private-repo-links: FAIL\n" + bad.join("\n") +
      "\nA public page must not link a private repo (404 for visitors). Link a public doc, or drop the link.");
    process.exit(1);
  }
  console.log("guard-private-repo-links: ok");
}
