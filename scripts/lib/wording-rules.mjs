#!/usr/bin/env node
// The website's wording rules (ut-docs#6899, ADR-0211 amendment 2026-12-09): data/wording-rules.json is the
// one hand-edited list. guard-compliance-claims.sh and guard-competitor-naming.sh read their terms through
// this module's CLI, and the SEO inventory publishes the same expanded lists as `wordingRules` (contract 1.3),
// so ut-cloud checks AI drafts against exactly what CI checks. Keep the compliance list in sync BY HAND
// with universal-till/scripts/ci/guard-compliance-claims.sh and the competitor list with its
// guard-competitor-naming.sh (ut-docs#702).
//
// CLI: node scripts/lib/wording-rules.mjs <rule id>   → the rule's literal terms, one per line.
// WORDING_RULES_FILE overrides the file (guard tests only).
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const RULES_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "data", "wording-rules.json");
export const RULE_IDS = ["compliance", "competitor-imitation"];

export function loadWordingRules(file = process.env.WORDING_RULES_FILE || RULES_FILE) {
  const src = JSON.parse(fs.readFileSync(file, "utf8"));
  validateWordingRules(src);
  return src;
}

const LISTS = { compliance: ["terms"], competitor: ["names", "productNames", "suffixes", "prefixes", "ambiguous"] };

/** Throws on anything the guards or the inventory contract could not use. */
export function validateWordingRules(src) {
  const bad = (m) => { throw new Error(`wording-rules: ${m}`); };
  if (!src || src.version !== 1) bad("version must be 1");
  for (const [sec, lists] of Object.entries(LISTS)) {
    const s = src[sec];
    if (!s || typeof s !== "object") bad(`${sec} missing`);
    if (typeof s.source !== "string" || !s.source) bad(`${sec}.source missing`);
    for (const l of lists) {
      if (!Array.isArray(s[l]) || !s[l].length) bad(`${sec}.${l} must be a non-empty array`);
      for (const t of s[l]) {
        if (typeof t !== "string" || t.trim() === "") bad(`${sec}.${l}: empty term`);
        // eslint-disable-next-line no-control-regex
        if (/[\u0000-\u001f\u007f-\u009f]/.test(t)) bad(`${sec}.${l}: control character in ${JSON.stringify(t)}`);
        if (t !== t.toLowerCase()) bad(`${sec}.${l}: ${JSON.stringify(t)} must be lower case`);
      }
    }
  }
  if (!Array.isArray(src.markers) || src.markers.some((m) => typeof m !== "string" || !m)) bad("markers must be an array of strings");
  for (const id of RULE_IDS) for (const t of termsFor(src, id)) if ([...t].length > 100) bad(`${id}: ${JSON.stringify(t)} is over 100 characters`);
}

/** The literal, lower-case terms a rule checks, in the guards' order. */
export function termsFor(src, id) {
  if (id === "compliance") return [...src.compliance.terms];
  if (id === "competitor-imitation") {
    const c = src.competitor;
    const out = [];
    for (const n of [...c.names, ...c.productNames]) {
      for (const s of c.suffixes) out.push(n + s);
      for (const p of c.prefixes) out.push(p + n);
    }
    out.push(...c.ambiguous);
    return out;
  }
  throw new Error(`wording-rules: unknown rule ${JSON.stringify(id)}`);
}

/** The inventory header's `wordingRules` (contract 1.3). */
export function publishedWordingRules(src) {
  return {
    version: src.version,
    rules: [
      { id: "compliance", source: src.compliance.source, terms: termsFor(src, "compliance") },
      { id: "competitor-imitation", source: src.competitor.source, terms: termsFor(src, "competitor-imitation") },
    ],
    markers: [...src.markers],
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const id = process.argv[2];
    if (!RULE_IDS.includes(id)) throw new Error(`wording-rules: usage: wording-rules.mjs <${RULE_IDS.join("|")}>`);
    process.stdout.write(termsFor(loadWordingRules(), id).join("\n") + "\n");
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
