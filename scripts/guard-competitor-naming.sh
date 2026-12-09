#!/usr/bin/env bash
#
# Guard: this site's port of universal-till's
# scripts/ci/guard-competitor-naming.sh (ADR-0106 Decision D, ut-docs#1905),
# added by ut-docs#6899. ADR-0211 §5.6 assumed the website already ran it; it
# did not, and the SEO panel's AI drafts are checked against the same list.
#
# IMITATION TIER ONLY: "SumUp-style", "like Zettle", "wie ready2order",
# "inspired by Lightspeed", "Shopify look", … are forbidden. A bare name is
# fine here: the website names the card providers it integrates and the
# systems it imports from (and says whose trade marks they are). The
# bare-name tier stays a presentation-plugin rule in universal-till.
#
# The names, product names, prefixes, suffixes and the ambiguous Square/Toast
# forms live in data/wording-rules.json (`competitor`), the one list the SEO
# inventory publishes as `wordingRules`; scripts/lib/wording-rules.mjs
# expands them exactly as universal-till's guard does. Kept in sync BY HAND
# with that guard (ut-docs#702). WORDING_RULES_FILE: another file, tests only.
#
# Surfaces:
#   - i18n/*.json              — every locale's UI copy (no escape hatch:
#                                 plain JSON, no comment syntax)
#   - src/content/**/*.mdx     — blog, legal, connector, support, … pages
#   - site/*.html              — the plain-HTML marketing pages
#   - src/**/*.astro           — Astro pages and layouts
#
# Escape hatch: a same-line `naming-rule:allow` marker, for a reviewed
# exception that QUOTES a phrasing to explain the rule. Not honoured in
# i18n JSON.
#
# Known detection gaps, accepted (as universal-till's guard): a line-based
# literal-substring check cannot see a phrase split across a line, an HTML
# tag or a JSON \n escape; "unlike SumUp" contains "like sumup" (rephrase or
# mark it). The SEO panel's server check adds a normalised pass for drafts.
#
# Explicit-args form for fixture-based testing (see
# guard-competitor-naming_test.sh): args are i18n dir, content dir, html dir,
# astro dir.
set -euo pipefail

# ut-docs#662: `grep -i` only case-folds non-ASCII letters in a UTF-8 locale.
export LC_ALL=C.UTF-8

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
I18N_DIR="${ROOT_DIR}/i18n"
CONTENT_DIR="${ROOT_DIR}/src/content"
HTML_DIR="${ROOT_DIR}/site"
ASTRO_DIR="${ROOT_DIR}/src"

if [ "$#" -ge 1 ]; then I18N_DIR="$1"; fi
if [ "$#" -ge 2 ]; then CONTENT_DIR="$2"; fi
if [ "$#" -ge 3 ]; then HTML_DIR="$3"; fi
if [ "$#" -ge 4 ]; then ASTRO_DIR="$4"; fi

for d in "$I18N_DIR" "$CONTENT_DIR" "$HTML_DIR" "$ASTRO_DIR"; do
  if [ ! -d "$d" ]; then
    echo "❌ competitor-naming guard: ${d} does not exist" >&2
    exit 1
  fi
done

ALLOW_MARKER="naming-rule:allow"
TERMS_FILE="$(mktemp)"
trap 'rm -f "${TERMS_FILE}"' EXIT
# Fail closed: an unreadable or invalid rules file is an error, never an
# empty list that passes everything.
if ! node "${ROOT_DIR}/scripts/lib/wording-rules.mjs" competitor-imitation >"${TERMS_FILE}"; then
  echo "❌ competitor-naming guard: could not read the terms from data/wording-rules.json" >&2
  exit 1
fi
if [ ! -s "${TERMS_FILE}" ]; then
  echo "❌ competitor-naming guard: data/wording-rules.json gave no competitor terms" >&2
  exit 1
fi

failed=0

# scan_file PATH ALLOW_HATCH — ALLOW_HATCH=1 lets a same-line marker
# suppress a match; 0 does not (i18n JSON).
scan_file() {
  local file="$1" allow_hatch="$2"
  local rel="${file#"${ROOT_DIR}/"}"
  local matches lineno content
  matches="$(grep -n -i -F -f "$TERMS_FILE" "$file" || true)"
  [ -z "$matches" ] && return
  while IFS= read -r m; do
    lineno="${m%%:*}"
    content="${m#*:}"
    if [ "$allow_hatch" = "1" ] && grep -qF -- "$ALLOW_MARKER" <<<"$content"; then
      continue
    fi
    echo "❌ competitor-naming guard: ${rel}:${lineno} describes the product as imitating a competitor:" >&2
    echo "   ${content}" >&2
    echo "   (ADR-0106 Decision D — we are named for what we do, never for who we" >&2
    echo "   resemble; naming a provider we integrate is fine). Rephrase it, or mark" >&2
    echo "   a reviewed exception with a same-line ${ALLOW_MARKER} (not in i18n JSON)." >&2
    failed=1
  done <<<"$matches"
}

i18n_checked=0
while IFS= read -r -d '' f; do
  i18n_checked=$((i18n_checked + 1))
  scan_file "$f" 0
done < <(find "$I18N_DIR" -maxdepth 1 -name '*.json' -print0)

content_checked=0
while IFS= read -r -d '' f; do
  content_checked=$((content_checked + 1))
  scan_file "$f" 1
done < <(find "$CONTENT_DIR" -name '*.mdx' -print0)

html_checked=0
while IFS= read -r -d '' f; do
  html_checked=$((html_checked + 1))
  scan_file "$f" 1
done < <(find "$HTML_DIR" -maxdepth 1 -name '*.html' -print0)

astro_checked=0
while IFS= read -r -d '' f; do
  astro_checked=$((astro_checked + 1))
  scan_file "$f" 1
done < <(find "$ASTRO_DIR" -name '*.astro' -print0)

# Fail closed PER SURFACE (ut-docs#681 review finding).
for pair in "i18n:${i18n_checked}:*.json:${I18N_DIR}" "content:${content_checked}:*.mdx:${CONTENT_DIR}" "html:${html_checked}:*.html:${HTML_DIR}" "astro:${astro_checked}:*.astro:${ASTRO_DIR}"; do
  IFS=: read -r name count glob dir <<<"$pair"
  if [ "$count" -eq 0 ]; then
    echo "❌ competitor-naming guard: no ${glob} files found under ${dir#"${ROOT_DIR}/"} — the ${name} surface is no longer being scanned." >&2
    exit 1
  fi
done

if [ "$failed" -ne 0 ]; then
  exit 1
fi
checked=$((i18n_checked + content_checked + html_checked + astro_checked))
echo "✓ competitor-naming guard: ${checked} file(s) scanned, no imitation of a competitor found"
