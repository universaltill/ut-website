#!/usr/bin/env bash
#
# Regression test for guard-competitor-naming.sh (ut-docs#6899): the website
# port of universal-till's ADR-0106 D guard, imitation tier only. Proves an
# imitation phrasing fails on every surface (case-insensitive, German
# included), a bare competitor name passes (the site names providers it
# integrates or imports from), the same-line naming-rule:allow marker works
# except in i18n JSON, the terms come from data/wording-rules.json, and each
# surface fails closed on its own.
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "${ROOT_DIR}"

GUARD="scripts/guard-competitor-naming.sh"
FAIL_COUNT=0
TMPDIR="$(mktemp -d)"
trap 'rm -rf "${TMPDIR}"' EXIT
OUT="${TMPDIR}/out"

# fixture TAG → prints "i18n content html astro" dirs, each with a clean baseline file.
fixture() {
  local b="${TMPDIR}/$1"
  mkdir -p "$b/i18n" "$b/content/blog/en-gb" "$b/html" "$b/astro"
  echo '{ "pay.d": "SumUp, Stripe or any standalone card reader." }' >"$b/i18n/en.json"
  printf -- '---\ntitle: "Import"\n---\nImport an export from SumUp, Square or Shopify.\n' >"$b/content/blog/en-gb/import.mdx"
  echo '<p>Works next to a SumUp card reader.</p>' >"$b/html/index.html"
  echo '<p>SumUp and Shopify are trade marks of their owners.</p>' >"$b/astro/tour.astro"
  printf '%s %s %s %s\n' "$b/i18n" "$b/content" "$b/html" "$b/astro"
}

expect() {
  local want="$1" label="$2"; shift 2
  if bash "${GUARD}" "$@" >"${OUT}" 2>&1; then got=pass; else got=fail; fi
  if [ "$got" = "$want" ]; then
    echo "✓ guard correctly ${want}ed ${label}"
  else
    echo "❌ FAIL: expected ${want} for ${label}, got ${got}" >&2
    cat "${OUT}" >&2
    FAIL_COUNT=$((FAIL_COUNT + 1))
  fi
}

read -r i c h a <<<"$(fixture ok)"
expect pass "bare competitor names on every surface" "$i" "$c" "$h" "$a"

n=0
for phrase in "A SumUp-style layout" "Ein Kassenlayout wie ready2order" "Inspired by Lightspeed" "a ZETTLE-LIKE grid" "the Shopify look" "SQUARE-STYLE buttons" "similar to Toast POS"; do
  n=$((n + 1))
  read -r i c h a <<<"$(fixture "html$n")"
  echo "<p>${phrase}</p>" >"$h/page.html"
  expect fail "\"${phrase}\" in a marketing page" "$i" "$c" "$h" "$a"
done

read -r i c h a <<<"$(fixture mdx)"
printf -- '---\ntitle: "x"\n---\nOur grid is SumUp-style.\n' >"$c/blog/en-gb/x.mdx"
expect fail "an imitation phrasing in a blog post" "$i" "$c" "$h" "$a"

read -r i c h a <<<"$(fixture legal)"
mkdir -p "$c/legal/en-gb"; echo 'A layout modelled on Shopify.' >"$c/legal/en-gb/terms.mdx"
expect fail "an imitation phrasing in another content collection" "$i" "$c" "$h" "$a"

read -r i c h a <<<"$(fixture astro)"
echo '<p>wie SumUp</p>' >"$a/x.astro"
expect fail "an imitation phrasing in an Astro page" "$i" "$c" "$h" "$a"

read -r i c h a <<<"$(fixture i18n)"
echo '{ "x": "Like Zettle, but yours" }' >"$i/de-de.json"
expect fail "an imitation phrasing in i18n JSON" "$i" "$c" "$h" "$a"

read -r i c h a <<<"$(fixture allow)"
printf -- '---\ntitle: "x"\n---\nWe never ship a "SumUp-style" preset. {/* naming-rule:allow quoting the rule */}\n' >"$c/blog/en-gb/rule.mdx"
echo '<p>No "Shopify look" here.</p> <!-- naming-rule:allow -->' >"$h/rule.html"
expect pass "imitation phrasings with a same-line naming-rule:allow marker" "$i" "$c" "$h" "$a"

read -r i c h a <<<"$(fixture allow_json)"
echo '{ "x": "SumUp-style layout naming-rule:allow" }' >"$i/de-de.json"
expect fail "the marker in i18n JSON (not honoured there)" "$i" "$c" "$h" "$a"

# The terms come from data/wording-rules.json (WORDING_RULES_FILE: tests only).
read -r i c h a <<<"$(fixture rules)"
echo '<p>A Loyverse-style grid.</p>' >"$h/x.html"
expect pass "a name that is not on the real list" "$i" "$c" "$h" "$a"
rules_new="${TMPDIR}/wr.json"
node -e 'const fs=require("fs");const r=JSON.parse(fs.readFileSync("data/wording-rules.json","utf8"));r.competitor.names.push("loyverse");fs.writeFileSync(process.argv[1],JSON.stringify(r))' "${rules_new}"
WORDING_RULES_FILE="${rules_new}" expect fail "the same phrase once the name is added to data/wording-rules.json" "$i" "$c" "$h" "$a"
echo '{"version":1}' >"${TMPDIR}/broken.json"
read -r i c h a <<<"$(fixture broken)"
WORDING_RULES_FILE="${TMPDIR}/broken.json" expect fail "a broken rules file (fails closed)" "$i" "$c" "$h" "$a"

# Fail closed per surface.
for k in 1 2 3 4; do
  read -r i c h a <<<"$(fixture "empty$k")"
  case $k in
    1) rm "$i"/*.json; what="i18n" ;;
    2) rm -r "$c/blog"; what="content" ;;
    3) rm "$h"/*.html; what="html" ;;
    4) rm "$a"/*.astro; what="astro" ;;
  esac
  expect fail "an empty ${what} surface alone" "$i" "$c" "$h" "$a"
done
read -r i c h a <<<"$(fixture missing)"
expect fail "a missing directory" "$i" "${TMPDIR}/nope" "$h" "$a"

expect pass "the real repo tree"

if [ "${FAIL_COUNT}" -ne 0 ]; then
  echo "${FAIL_COUNT} guard-competitor-naming_test.sh assertion(s) failed" >&2
  exit 1
fi
echo "✓ guard-competitor-naming_test.sh: all assertions passed"
