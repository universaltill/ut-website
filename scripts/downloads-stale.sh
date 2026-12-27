#!/usr/bin/env bash
# Does the hourly job have to deploy the site? Prints true or false.
# true: a newer till release is out, or a link that gives an older version (or
# nothing) could now give the newest one. Comparing versions alone missed the
# second case: v0.46.3 came out before its Mac file (ut-docs#8981).
#
# usage: downloads-stale.sh <live latest.json> <newest version> <file-listing-release-asset-names>
set -euo pipefail
live=$1 ver=$2 assets=$3
# shellcheck source=scripts/lib/download-entries.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/download-entries.sh"

[ "$(jq -r '.version // "none"' "$live" 2>/dev/null)" = "$ver" ] || { echo true; exit 0; }
entries=$(download_entries "$ver")
while IFS='|' read -r key _ asset fallback; do
  # The version the live link gives. A manifest without "versions" (before
  # ut-docs#8981) only ever linked its own version, or nothing.
  has=$(jq -r --arg k "$key" 'if has("versions") then .versions else (.downloads // {} | map_values(if . then "own" else null end)) end
    | if has($k) then .[$k] // "none" else "unknown" end' "$live")
  case "$has" in "$ver" | own | unknown) continue ;; esac
  if grep -qxF "$asset" "$assets" || { [ -n "$fallback" ] && grep -qxF "$fallback" "$assets"; }; then
    echo true; exit 0
  fi
done <<<"$entries"
echo false
