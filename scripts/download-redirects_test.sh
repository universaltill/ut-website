#!/usr/bin/env bash
# Tests for scripts/download-redirects.sh (ut-docs#2489): installers are served
# straight from GitHub releases — every /downloads/ path is a 302, nothing copied.
set -euo pipefail
here=$(cd "$(dirname "$0")" && pwd)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
fail() { echo "FAIL: $*"; exit 1; }

site="$tmp/site"; mkdir -p "$site"
echo '{"routes":[{"route":"/en-gb","rewrite":"/index.html"}]}' > "$site/staticwebapp.config.json"
printf '%s\n' unitill-pos_9.9.9_windows_amd64.zip unitill-pos_9.9.9_darwin_arm64.tar.gz \
  unitill-pos_9.9.9_linux_arm64.deb unitill-pos_9.9.9_linux_amd64.deb unitill-pos_9.9.9_linux_amd64.tar.gz \
  unitill-pos_9.9.9_linux_arm64.tar.gz unitill-pos_9.9.9_android.apk \
  unitill-pos_9.9.9_android-arm64.apk unitill-pos_9.9.9_android-armv7.apk unitill-pos-setup-9.9.9.exe unitill-pos-9.9.9-macOS-arm64.dmg > "$tmp/assets"

bash "$here/download-redirects.sh" 9.9.9 "$tmp/assets" "$site" >/dev/null

gh="https://github.com/universaltill/universal-till/releases/download/v9.9.9"
cfg="$site/staticwebapp.config.json"
[ -z "$(find "$site/downloads" -type f ! -name latest.json)" ] || fail "no installer may be copied onto the site"
for s in windows_amd64.zip darwin_arm64.tar.gz linux_arm64.deb linux_amd64.deb linux_amd64.tar.gz linux_arm64.tar.gz android.apk android-arm64.apk android-armv7.apk; do
  r=$(jq -r --arg p "/downloads/unitill-pos_$s" '.routes[]|select(.route==$p)|"\(.redirect) \(.statusCode)"' "$cfg")
  [ "$r" = "$gh/unitill-pos_9.9.9_$s 302" ] || fail "redirect for $s wrong: '$r'"
done
r=$(jq -r '.routes[]|select(.route=="/downloads/unitill-pos-setup.exe")|.redirect' "$cfg")
[ "$r" = "$gh/unitill-pos-setup-9.9.9.exe" ] || fail "Setup.exe redirect wrong: '$r'"
r=$(jq -r '.routes[]|select(.route=="/downloads/unitill-pos-macOS-arm64.dmg")|.redirect' "$cfg")
[ "$r" = "$gh/unitill-pos-9.9.9-macOS-arm64.dmg" ] || fail ".dmg redirect wrong: '$r'"
[ "$(jq -r '.routes[-1].route' "$cfg")" = "/en-gb" ] || fail "existing routes must be kept, after the redirects"
m="$site/downloads/latest.json"
[ "$(jq -r .version "$m")" = 9.9.9 ] || fail "manifest version"
[ "$(jq -r .downloads.windows_amd64 "$m")" = "$gh/unitill-pos_9.9.9_windows_amd64.zip" ] || fail "manifest windows url"
[ "$(jq -r .downloads.android "$m")" = "$gh/unitill-pos_9.9.9_android.apk" ] || fail "manifest android url"
[ "$(jq -r .downloads.android_arm64 "$m")" = "$gh/unitill-pos_9.9.9_android-arm64.apk" ] || fail "manifest android arm64 url"
[ "$(jq -r .downloads.android_armv7 "$m")" = "$gh/unitill-pos_9.9.9_android-armv7.apk" ] || fail "manifest android armv7 url"

# an asset missing from the release gets no route and a null manifest entry
grep -v darwin "$tmp/assets" > "$tmp/assets2"; rm -rf "$site/downloads"
echo '{"routes":[]}' > "$cfg"
bash "$here/download-redirects.sh" 9.9.9 "$tmp/assets2" "$site" >/dev/null
[ "$(jq -r '.downloads.darwin_arm64' "$site/downloads/latest.json")" = null ] || fail "missing asset should be null"
[ "$(jq '[.routes[]|select(.route=="/downloads/unitill-pos_darwin_arm64.tar.gz")]|length' "$cfg")" = 0 ] || fail "missing asset must get no route"

# ut-docs#1541 transition: a release from before the per-ABI APKs has only the
# universal android.apk — the per-ABI stable paths must still resolve (to the
# universal asset), never 404.
grep -v 'android-' "$tmp/assets" > "$tmp/assets3"; rm -rf "$site/downloads"
echo '{"routes":[]}' > "$cfg"
bash "$here/download-redirects.sh" 9.9.9 "$tmp/assets3" "$site" >/dev/null
for s in android-arm64 android-armv7; do
  r=$(jq -r --arg p "/downloads/unitill-pos_$s.apk" '.routes[]|select(.route==$p)|.redirect' "$cfg")
  [ "$r" = "$gh/unitill-pos_9.9.9_android.apk" ] || fail "$s must fall back to the universal apk, got '$r'"
done
[ "$(jq -r .downloads.android_arm64 "$site/downloads/latest.json")" = "$gh/unitill-pos_9.9.9_android.apk" ] || fail "manifest arm64 fallback"
# a release with no android asset at all: no android routes, nulls in the manifest
grep -v android "$tmp/assets" > "$tmp/assets4"; rm -rf "$site/downloads"
echo '{"routes":[]}' > "$cfg"
bash "$here/download-redirects.sh" 9.9.9 "$tmp/assets4" "$site" >/dev/null
[ "$(jq '[.routes[]|select(.route|test("android"))]|length' "$cfg")" = 0 ] || fail "no android asset -> no android routes"
[ "$(jq -r .downloads.android_armv7 "$site/downloads/latest.json")" = null ] || fail "no android asset -> null armv7"

# ut-docs#8981: v0.46.3 was published before its Mac file was built. A file
# the newest release lacks keeps its link to the newest version that has it;
# latest.json says which version each link really gives.
grep -v 'dmg' "$tmp/assets" > "$tmp/assets5"; rm -rf "$site/downloads"
printf '%s\t%s\n' 9.9.8 unitill-pos_9.9.8_linux_amd64.deb \
  9.9.7 unitill-pos-9.9.7-macOS-arm64.dmg 9.9.7 unitill-pos_9.9.7_linux_amd64.deb \
  9.9.6 unitill-pos-9.9.6-macOS-arm64.dmg > "$tmp/older"
echo '{"routes":[]}' > "$cfg"
bash "$here/download-redirects.sh" 9.9.9 "$tmp/assets5" "$site" "$tmp/older" >/dev/null
old="https://github.com/universaltill/universal-till/releases/download/v9.9.7/unitill-pos-9.9.7-macOS-arm64.dmg"
r=$(jq -r '.routes[]|select(.route=="/downloads/unitill-pos-macOS-arm64.dmg")|"\(.redirect) \(.statusCode)"' "$cfg")
[ "$r" = "$old 302" ] || fail "a missing .dmg must keep the newest version that has it, got '$r'"
[ "$(jq -r .downloads.darwin_dmg "$m")" = "$old" ] || fail "manifest must name the older .dmg"
[ "$(jq -r .version "$m")" = 9.9.9 ] || fail "manifest version stays the newest release"
[ "$(jq -r .versions.darwin_dmg "$m")" = 9.9.7 ] || fail "manifest must say the .dmg is 9.9.7"
[ "$(jq -r .versions.linux_amd64_deb "$m")" = 9.9.9 ] || fail "a file the release has is never taken from an older one"
# "older" also lists a newer release that was taken back: never use that one,
# and the highest lower version wins whatever the order of the list
printf '%s\t%s\n' 9.9.10 unitill-pos-9.9.10-macOS-arm64.dmg 9.9.7 unitill-pos-9.9.7-macOS-arm64.dmg \
  9.9.8 unitill-pos-9.9.8-macOS-arm64.dmg > "$tmp/older3"
rm -rf "$site/downloads"; echo '{"routes":[]}' > "$cfg"
bash "$here/download-redirects.sh" 9.9.9 "$tmp/assets5" "$site" "$tmp/older3" >/dev/null
[ "$(jq -r .versions.darwin_dmg "$m")" = 9.9.8 ] || fail "want the newest version below 9.9.9, got $(jq -r .versions.darwin_dmg "$m")"
# the same release's universal apk beats an older release's own-ABI one
grep -v 'android-' "$tmp/assets" > "$tmp/assets6"; rm -rf "$site/downloads"
printf '%s\t%s\n' 9.9.8 unitill-pos_9.9.8_android-arm64.apk > "$tmp/older2"
echo '{"routes":[]}' > "$cfg"
bash "$here/download-redirects.sh" 9.9.9 "$tmp/assets6" "$site" "$tmp/older2" >/dev/null
[ "$(jq -r .downloads.android_arm64 "$m")" = "$gh/unitill-pos_9.9.9_android.apk" ] || fail "same release's universal apk first"
# in no release at all: no link, no version
grep -v 'windows_amd64' "$tmp/assets" > "$tmp/assets7"; rm -rf "$site/downloads"
echo '{"routes":[]}' > "$cfg"
bash "$here/download-redirects.sh" 9.9.9 "$tmp/assets7" "$site" "$tmp/older" >/dev/null
[ "$(jq -r '"\(.downloads.windows_amd64) \(.versions.windows_amd64)"' "$m")" = "null null" ] || fail "in no release: null"

# downloads-stale.sh: does the hourly job have to deploy? "live" is what a
# deploy with the given files writes.
stale() { bash "$here/downloads-stale.sh" "$tmp/live.json" "$1" "$2"; }
live() { # <assets> [older]
  rm -rf "$site/downloads"; echo '{"routes":[]}' > "$cfg"
  bash "$here/download-redirects.sh" 9.9.9 "$1" "$site" "${2:-/dev/null}" >/dev/null; cp "$m" "$tmp/live.json"
}
live "$tmp/assets5" "$tmp/older"
[ "$(stale 9.9.9 "$tmp/assets5")" = false ] || fail "the .dmg is still missing: nothing to deploy yet"
[ "$(stale 9.9.9 "$tmp/assets")" = true ] || fail "the .dmg has arrived: deploy"
live "$tmp/assets5"
[ "$(stale 9.9.9 "$tmp/assets")" = true ] || fail "a link that was dead gets its file: deploy"
jq 'del(.versions)' "$tmp/live.json" > "$tmp/l" && mv "$tmp/l" "$tmp/live.json" # a site from before "versions"
[ "$(stale 9.9.9 "$tmp/assets5")" = false ] || fail "old manifest, .dmg still missing"
[ "$(stale 9.9.9 "$tmp/assets")" = true ] || fail "old manifest with a dead .dmg link, file has arrived: deploy"
live "$tmp/assets3"
[ "$(stale 9.9.9 "$tmp/assets3")" = false ] || fail "universal apk for all: nothing to deploy"
[ "$(stale 9.9.9 "$tmp/assets")" = true ] || fail "the per-ABI apks have arrived: deploy"
live "$tmp/assets"
[ "$(stale 9.9.9 "$tmp/assets")" = false ] || fail "all links current: no deploy"
[ "$(stale 9.9.10 "$tmp/assets")" = true ] || fail "a newer release: deploy"
echo '{"version":"9.9.9"}' > "$tmp/live.json"
[ "$(stale 9.9.9 "$tmp/assets")" = true ] || fail "a manifest that does not say what its links give: deploy"
echo 'not json' > "$tmp/live.json"
[ "$(stale 9.9.9 "$tmp/assets")" = true ] || fail "an unreadable manifest: deploy"
echo "download-redirects: all tests passed"
