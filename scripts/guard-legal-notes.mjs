#!/usr/bin/env node
// Fails when a published legal page still carries an internal drafting note,
// such as "[Owner to confirm ...]" or "[Retention period to be set by the
// owner]". The app privacy notice was live with nine of them until 2026-12-31.
//
//   node scripts/guard-legal-notes.mjs    scan src/content/legal (every locale)
//
// Two rules, on the text a visitor sees (MDX comments are not rendered and
// are skipped):
//   1. square brackets are only for links: [text](target);
//   2. a drafting phrase is refused with or without brackets.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const LEGAL_DIR = "src/content/legal";

const PHRASES = [
  /\bowner to (confirm|decide|approve|set|check)\b/i,
  /\b(to be|not yet) (set|confirmed|decided|approved|agreed) by the owner\b/i,
  /\b(to be (confirmed|decided|completed|added)|still (confirming|to confirm))\b/i,
  /\bneeds? owner approval\b/i,
  /\bconfirm before publication\b/i,
  /\bfigure is unconfirmed\b/i,
  /\b(TODO|TBD|TBC|FIXME|XXX+)\b/,
  /\blorem ipsum\b/i,
];
// A bracket pair that is not a link. The text of a link may not hold brackets.
const BRACKET = /\[[^\[\]]*\](?!\()/g;

const blank = (s) => s.replace(/[^\n]/g, " ");

export function findings(text, file) {
  const visible = text.replace(/\{\/\*[\s\S]*?\*\/\}/g, blank);
  const out = [];
  const add = (index, what, found) => {
    const line = visible.slice(0, index).split("\n").length;
    out.push(`${file}:${line}: ${what}: ${found.replace(/\s+/g, " ").slice(0, 120)}`);
  };
  for (const m of visible.matchAll(BRACKET)) add(m.index, "square brackets that are not a link", m[0]);
  for (const re of PHRASES) {
    // Spaces and line breaks are the same thing to a reader.
    const wide = new RegExp(re.source.replace(/ /g, "\\s+"), re.flags + "g");
    for (const m of visible.matchAll(wide)) add(m.index, "drafting note", m[0]);
  }
  return out;
}

function* walk(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) yield* walk(p);
    else if (/\.mdx?$/.test(e.name)) yield p;
  }
}

export function scan(root) {
  const files = [...walk(path.join(root, LEGAL_DIR))];
  // An empty scan would pass for ever after a folder move.
  if (files.length === 0) return [`${LEGAL_DIR}: no legal page found to check`];
  return files.flatMap((f) => findings(fs.readFileSync(f, "utf8"), path.relative(root, f)));
}

if (process.argv[1] && fs.realpathSync(process.argv[1]) === fs.realpathSync(fileURLToPath(import.meta.url))) {
  const bad = scan(path.resolve(path.dirname(fileURLToPath(import.meta.url)), ".."));
  if (bad.length) {
    console.error("guard-legal-notes: FAIL\n" + bad.join("\n") +
      "\nA published legal page must not carry drafting notes. Settle the point, then write the final sentence.");
    process.exit(1);
  }
  console.log("guard-legal-notes: ok");
}
