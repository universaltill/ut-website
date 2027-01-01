#!/usr/bin/env node
// Fills the three open days in the legal pages (ut-docs#6399). Until then the
// build fails, so the pages cannot go out without them.
//
//   node scripts/fill-legal-days.mjs <day of the 25-day release> <day the GitHub change went live> <day the account deletion page goes out>
//
// All as YYYY-MM-DD. "updated" and the version line keep that form, a sentence
// gets "2 January 2027". Delete this file once the pages are out.
import fs from "node:fs";

const DIR = "src/content/legal/en-gb";
const names = ["{{day of the 25-day release}}", "{{day the GitHub change went live}}", "{{day the account deletion page goes out}}"];
const days = process.argv.slice(2);
const real = (d) => /^20\d\d-\d\d-\d\d$/.test(d) && !Number.isNaN(Date.parse(d)) && new Date(d).toISOString().startsWith(d);
if (days.length !== names.length || !days.every(real)) {
  console.error("usage: node scripts/fill-legal-days.mjs YYYY-MM-DD YYYY-MM-DD YYYY-MM-DD");
  process.exit(2);
}
const long = (d) => new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(d));
let filled = 0;
for (const file of fs.readdirSync(DIR).filter((f) => f.endsWith(".mdx"))) {
  const before = fs.readFileSync(`${DIR}/${file}`, "utf8").split("\n");
  const after = before.map((line, i) => {
    let out = line;
    names.forEach((name, n) => {
      out = out.replaceAll(name, /^(updated:|Version )/.test(line) ? days[n] : long(days[n]));
    });
    if (out !== line) {
      filled++;
      console.log(`${DIR}/${file}:${i + 1}`);
    }
    return out;
  });
  fs.writeFileSync(`${DIR}/${file}`, after.join("\n"));
}
console.log(`${filled} lines filled`);
if (filled === 0) process.exit(1);
