#!/usr/bin/env node
// Deploy step (ut-docs#6893): send the URLs this deploy changed to IndexNow and
// record the result for the next build. Always exits 0: the site is already
// live, so a failed ping is a ::warning:: and a log entry, never a failed deploy.
//
// node scripts/indexnow-submit.mjs --prev P --next dist/seo/inventory.json --log-in L --log-out O
import fs from "node:fs";
import path from "node:path";
import { parseArgs } from "node:util";
import { runSubmit, workflowText } from "./lib/indexnow.mjs";

try {
  const { values: a } = parseArgs({ options: { prev: { type: "string" }, next: { type: "string" }, "log-in": { type: "string" }, "log-out": { type: "string" } } });
  const next = a.next ?? "dist/seo/inventory.json";
  const item = await runSubmit({
    prev: a.prev, next, logIn: a["log-in"], logOut: a["log-out"] ?? a["log-in"] ?? "indexnow-log.json",
    dist: path.dirname(path.dirname(path.resolve(next))), env: process.env, fetch: globalThis.fetch,
  });
  if (process.env.GITHUB_STEP_SUMMARY) {
    const cell = (v) => workflowText(v ?? "-").replace(/\|/g, " ").replace(/[<>`]/g, " ");
    fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, [
      "### IndexNow (ut-docs#6893)", "", "| Outcome | URLs | HTTP | Message |", "|---|---|---|---|",
      `| ${cell(item.outcome)} | ${item.urlCount} | ${cell(item.httpStatus)} | ${cell(item.message)} |`, "",
    ].join("\n"));
  }
} catch (e) {
  console.log(`::warning::IndexNow step error: ${workflowText(e?.message || e)} (the deploy itself succeeded)`);
}
process.exit(0);
