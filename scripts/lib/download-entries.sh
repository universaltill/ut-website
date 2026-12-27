#!/usr/bin/env bash
# The till's download links, one table for download-redirects.sh (writes them)
# and downloads-stale.sh (sees when one can move to a newer file).
#
# manifest key | stable path under /downloads/ | versioned release asset name
# [| fallback asset if the release lacks it]
# Android per-ABI APKs (ut-docs#1541) fall back to the universal APK, which
# runs on both ABIs: releases cut before the split have only the universal
# asset, and a stable link must never 404 during that transition.
download_entries() { # <version>
  local ver=$1
  cat <<EOF
windows_setup|unitill-pos-setup.exe|unitill-pos-setup-${ver}.exe
windows_amd64|unitill-pos_windows_amd64.zip|unitill-pos_${ver}_windows_amd64.zip
darwin_dmg|unitill-pos-macOS-arm64.dmg|unitill-pos-${ver}-macOS-arm64.dmg
darwin_arm64|unitill-pos_darwin_arm64.tar.gz|unitill-pos_${ver}_darwin_arm64.tar.gz
linux_arm64_deb|unitill-pos_linux_arm64.deb|unitill-pos_${ver}_linux_arm64.deb
linux_arm64_tar|unitill-pos_linux_arm64.tar.gz|unitill-pos_${ver}_linux_arm64.tar.gz
linux_amd64_deb|unitill-pos_linux_amd64.deb|unitill-pos_${ver}_linux_amd64.deb
linux_amd64_tar|unitill-pos_linux_amd64.tar.gz|unitill-pos_${ver}_linux_amd64.tar.gz
android|unitill-pos_android.apk|unitill-pos_${ver}_android.apk
android_arm64|unitill-pos_android-arm64.apk|unitill-pos_${ver}_android-arm64.apk|unitill-pos_${ver}_android.apk
android_armv7|unitill-pos_android-armv7.apk|unitill-pos_${ver}_android-armv7.apk|unitill-pos_${ver}_android.apk
EOF
}
