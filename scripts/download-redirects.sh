#!/usr/bin/env bash
# Serve till installers straight from GitHub releases (ut-docs#2489). Nothing
# is copied onto the site: each stable /downloads/<name> path is a 302 to the
# versioned release asset, which GitHub sends as an attachment — so a click
# starts the download immediately. latest.json lists the same GitHub URLs.
# Copying the installers here outgrew Azure SWA's 250MB cap (ut-docs#2486).
#
# A till release is published before its Mac file is built (ut-docs#2917). A
# file this release lacks keeps its link to the newest version that has it, and
# latest.json's "versions" says which version each link gives (ut-docs#8981).
#
# usage: download-redirects.sh <version> <file-listing-release-asset-names> <site-dir> [<older>]
# <older>: "version<TAB>asset name" lines of the published releases, any order.
# Only versions below <version> are used: a newer release that was taken back
# (an earlier one marked as latest again) must not come in through this door.
set -euo pipefail
ver=$1 assets=$2 site=$3 older=${4:-/dev/null}
base="https://github.com/universaltill/universal-till/releases/download"
cfg="$site/staticwebapp.config.json"
mkdir -p "$site/downloads"

# The table of links: scripts/lib/download-entries.sh.
# shellcheck source=scripts/lib/download-entries.sh
source "$(dirname "${BASH_SOURCE[0]}")/lib/download-entries.sh"
entries=$(download_entries "$ver")

lower=$(mktemp); trap 'rm -f "$lower"' EXIT
{ cat "$older"; printf '%s\tthis\n' "$ver"; } | sort -t $'\t' -k1,1Vr -s | awk -F '\t' -v v="$ver" 'seen && $1 != v; $1 == v {seen=1}' > "$lower"

downloads='{}' versions='{}' routes='[]'
while IFS='|' read -r key stable asset fallback; do
  if ! grep -qxF "$asset" "$assets" && [ -n "$fallback" ] && grep -qxF "$fallback" "$assets"; then
    echo "fallback  $asset not in release, using $fallback"; asset=$fallback
  fi
  from=$ver
  if ! grep -qxF "$asset" "$assets"; then
    from=''
    while IFS=$'\t' read -r v name; do
      if [ -n "$v" ] && [ "$name" = "${asset//"$ver"/$v}" ]; then
        echo "older     $asset not in release, using $name"; from=$v asset=$name; break
      fi
    done <"$lower"
  fi
  if [ -z "$from" ]; then
    downloads=$(jq --arg k "$key" '.[$k]=null' <<<"$downloads"); versions=$(jq --arg k "$key" '.[$k]=null' <<<"$versions")
    echo "missing   $asset"; continue
  fi
  url="$base/v$from/$asset"
  downloads=$(jq --arg k "$key" --arg u "$url" '.[$k]=$u' <<<"$downloads")
  versions=$(jq --arg k "$key" --arg v "$from" '.[$k]=$v' <<<"$versions")
  routes=$(jq --arg r "/downloads/$stable" --arg u "$url" '.+[{route:$r,redirect:$u,statusCode:302}]' <<<"$routes")
  echo "redirect  /downloads/$stable -> $asset"
done <<<"$entries"

# Redirects go first so they win over any catch-all route.
jq -c --argjson r "$routes" '.routes = ($r + (.routes // []))' "$cfg" >"$cfg.tmp" && mv "$cfg.tmp" "$cfg"
jq -n --arg v "$ver" --arg t "$(date -u +%Y-%m-%dT%H:%M:%SZ)" --argjson d "$downloads" --argjson f "$versions" \
  '{version:$v, released:$t, downloads:$d, versions:$f}' >"$site/downloads/latest.json"
