#!/usr/bin/env bash
#
# Guard: this site's port of universal-till's
# scripts/ci/guard-compliance-claims.sh (ut-docs#702, immediate follow-up to
# ut-docs#681/#667 per that card's own acceptance criteria: "Extend to
# ut-website in the same change or an immediate follow-up — the website is
# the surface most likely to carry marketing claims"). Enforces the same
# product-owner-approved fiscal-compliance wording denylist (ut-docs#667,
# approved 2026-08-13) here too — this is the public marketing site, sales
# copy rather than product UI, so if anything the risk is higher, not lower.
#
# We may describe what the software DOES (a factual capability). We may NOT
# promise a legal OUTCOME, because the outcome depends on how the shop
# actually operates — see universal-till/CLAUDE.md's "Compliance wording"
# section and ADR-0040 for the full rationale; this script only enforces the
# approved list, it does not re-derive the reasoning.
#
# Scans this repo's actual content surfaces (it has no per-locale JSON files
# or web/help,web/ui dirs the way universal-till does — see this repo's own
# README for the real layout):
#   - i18n/*.json                — every locale's UI copy (English source plus
#                                   one approved-strings file per published
#                                   locale, ADR-0177)
#   - src/content/blog/**/*.mdx  — blog post content, per locale, the
#                                   CMS-editable surface most likely to
#                                   accumulate a claim over time
#   - site/*.html                — the plain-HTML marketing pages
#   - src/**/*.astro             — Astro-rendered pages AND layouts (a
#                                   literal here would bypass data-i18n
#                                   entirely, same blind spot guard-i18n.sh's
#                                   own check 5 documents in universal-till)
#   - src/content/legal/**/*.mdx — Impressum/privacy/terms content
#                                   (ut-docs#1552): long-form legal prose,
#                                   arguably the single surface most likely
#                                   to ever state a compliance outcome, and
#                                   NOT covered by the src/**/*.astro glob
#                                   above (that only matches *.astro, never
#                                   *.mdx) — its own surface, not folded into
#                                   ASTRO_DIR, so it fails closed on its own
#                                   too.
#
# Case- and language-insensitive: the German forms are where the actual
# pilot risk sits, not the English ones (ut-docs#667) — deliberate emphasis.
#
# Escape hatch: a same-line `compliance-claim:allow` marker, same convention
# as universal-till's guard — for a reviewed exception, e.g. a blog post
# explaining IN PROSE why we do not use a forbidden term. Does NOT apply to
# site/i18n.js: like universal-till's per-locale JSON, this file holds
# translated UI copy with no legitimate reason to quote a forbidden phrase,
# so a false positive there means rewriting the string, not suppressing the
# check — same rationale as universal-till's own locales-dir exclusion, even
# though .js syntactically supports comments.
#
# Known detection gaps, accepted (same as universal-till's guard, ut-docs#681
# review): this is a line-based literal-substring check, so it cannot see a
# forbidden term split across a line wrap, split by an HTML tag or Astro
# expression, separated by doubled/non-breaking whitespace, or spelled with a
# Unicode look-alike hyphen/dash instead of ASCII "-". Not worth the
# complexity to fix — this checks a denylist, it is not a copy reviewer.
#
# Explicit-args form for fixture-based testing (see
# guard-compliance-claims_test.sh): args are locales file, blog dir, site
# html dir, astro dir.
set -euo pipefail

# ut-docs#662-class locale bug: `grep -i` only case-folds non-ASCII letters
# (e.g. Ü→ü) in a UTF-8 locale. Force UTF-8 regardless of the runner's own
# environment, same fix universal-till's guard already applies — one of the
# 19 forbidden terms has a cased umlaut, and this check exists specifically
# to catch the German forms.
export LC_ALL=C.UTF-8

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
# Since the ADR-0177 cutover the UI copy lives in i18n/en.json plus one
# i18n/<locale>.json per published locale (site/i18n.js is logic only). The
# default scans all of them; the explicit-args form scans just the one file.
LOCALES_FILE="${ROOT_DIR}/i18n/en.json"
EXTRA_LOCALE_FILES=()
while IFS= read -r f; do EXTRA_LOCALE_FILES+=("$f"); done < <(find "${ROOT_DIR}/i18n" -maxdepth 1 -name '??-??.json' | sort)
BLOG_DIR="${ROOT_DIR}/src/content/blog"
HTML_DIR="${ROOT_DIR}/site"
ASTRO_DIR="${ROOT_DIR}/src"
# ut-docs#1552: the Impressum/privacy/terms content collection — same kind of
# long-form prose surface as the blog, and the one most likely to accumulate
# a legal-outcome claim, so it gets its own surface rather than silently
# riding along inside ASTRO_DIR (which only globs *.astro, never *.mdx).
LEGAL_DIR="${ROOT_DIR}/src/content/legal"

if [ "$#" -ge 1 ]; then LOCALES_FILE="$1"; EXTRA_LOCALE_FILES=(); fi
if [ "$#" -ge 2 ]; then BLOG_DIR="$2"; fi
if [ "$#" -ge 3 ]; then HTML_DIR="$3"; fi
if [ "$#" -ge 4 ]; then ASTRO_DIR="$4"; fi
if [ "$#" -ge 5 ]; then LEGAL_DIR="$5"; fi

if [ ! -f "$LOCALES_FILE" ]; then
  echo "❌ compliance-claims guard: ${LOCALES_FILE} does not exist" >&2
  exit 1
fi
for d in "$BLOG_DIR" "$HTML_DIR" "$ASTRO_DIR" "$LEGAL_DIR"; do
  if [ ! -d "$d" ]; then
    echo "❌ compliance-claims guard: ${d} does not exist" >&2
    exit 1
  fi
done

# ut-docs#667's approved forbidden list, verbatim, lives in
# data/wording-rules.json (`compliance.terms`, ut-docs#6899): the one list
# this guard and the SEO inventory's published `wordingRules` both read, so
# the AI-draft check in the SEO panel matches CI exactly. Kept in sync BY
# HAND with universal-till/scripts/ci/guard-compliance-claims.sh —
# duplicating the list across the two repos is fine per ut-docs#702's own
# acceptance criteria ("duplicating is fine for two repos, revisit if a third
# ever needs it"). WORDING_RULES_FILE points at another file (tests only).

ALLOW_MARKER="compliance-claim:allow"

failed=0

# One term-per-line pattern file for a single `grep -n -i -F -f` pass per
# scanned file (same rationale as universal-till's guard: a per-line
# tr/grep loop takes minutes over a real tree of any size).
TERMS_FILE="$(mktemp)"
trap 'rm -f "${TERMS_FILE}"' EXIT
# Fail closed: an unreadable or invalid rules file is an error, never an
# empty list that passes everything.
if ! node "${ROOT_DIR}/scripts/lib/wording-rules.mjs" compliance >"${TERMS_FILE}"; then
  echo "❌ compliance-claims guard: could not read the terms from data/wording-rules.json" >&2
  exit 1
fi
if [ ! -s "${TERMS_FILE}" ]; then
  echo "❌ compliance-claims guard: data/wording-rules.json gave no compliance terms" >&2
  exit 1
fi

# scan_file PATH ALLOW_HATCH — ALLOW_HATCH=1 lets a same-line
# compliance-claim:allow marker suppress a match (blog/html/astro); 0 does
# not (site/i18n.js — see the header comment above for why).
scan_file() {
  local file="$1" allow_hatch="$2"
  local rel="${file#"${ROOT_DIR}/"}"
  local matches lineno content
  matches="$(grep -n -i -F -f "$TERMS_FILE" "$file" || true)"
  [ -z "$matches" ] && return
  while IFS= read -r m; do
    lineno="${m%%:*}"
    content="${m#*:}"
    if [ "$allow_hatch" = "1" ] && printf '%s' "$content" | grep -qF -- "$ALLOW_MARKER"; then
      continue
    fi
    echo "❌ compliance-claims guard: ${rel}:${lineno} contains a forbidden compliance claim:" >&2
    echo "   ${content}" >&2
    echo "   (ut-docs#667 approved wording list — this asserts a legal outcome" >&2
    echo "   we are not entitled to claim). Rephrase as a factual capability," >&2
    echo "   or mark a reviewed exception with a same-line ${ALLOW_MARKER}." >&2
    failed=1
  done <<<"$matches"
}

scan_file "$LOCALES_FILE" 0
for f in "${EXTRA_LOCALE_FILES[@]+"${EXTRA_LOCALE_FILES[@]}"}"; do scan_file "$f" 0; done

# Fail closed PER SURFACE (mirrors universal-till's guard, ut-docs#681
# review finding): one surface going empty (renamed extension, moved tree)
# must fail on its own, not only when every surface vanishes together.
blog_checked=0
while IFS= read -r -d '' f; do
  blog_checked=$((blog_checked + 1))
  scan_file "$f" 1
done < <(find "$BLOG_DIR" -name '*.mdx' -print0)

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

legal_checked=0
while IFS= read -r -d '' f; do
  legal_checked=$((legal_checked + 1))
  scan_file "$f" 1
done < <(find "$LEGAL_DIR" -name '*.mdx' -print0)

if [ "$blog_checked" -eq 0 ]; then
  echo "❌ compliance-claims guard: no *.mdx files found under ${BLOG_DIR#"${ROOT_DIR}/"} — blog content is no longer being scanned." >&2
  exit 1
fi
if [ "$html_checked" -eq 0 ]; then
  echo "❌ compliance-claims guard: no *.html files found under ${HTML_DIR#"${ROOT_DIR}/"} — marketing pages are no longer being scanned." >&2
  exit 1
fi
if [ "$astro_checked" -eq 0 ]; then
  echo "❌ compliance-claims guard: no *.astro files found under ${ASTRO_DIR#"${ROOT_DIR}/"} — Astro pages/layouts are no longer being scanned." >&2
  exit 1
fi
if [ "$legal_checked" -eq 0 ]; then
  echo "❌ compliance-claims guard: no *.mdx files found under ${LEGAL_DIR#"${ROOT_DIR}/"} — legal pages are no longer being scanned." >&2
  exit 1
fi

checked=$((1 + blog_checked + html_checked + astro_checked + legal_checked))

if [ "$failed" -ne 0 ]; then
  exit 1
fi

echo "✓ compliance-claims guard: ${checked} file(s) scanned, no forbidden fiscal-compliance claims found"
