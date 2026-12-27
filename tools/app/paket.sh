#!/bin/zsh
# paket.sh HEDEF.app [deneme]: vite çıktısını Electron ile tek uygulamaya paketler.
set -e; H="${0:A:h}"; R="$H/../.."; ELD="${ELECTRON_DIST:?Electron.app klasörü}"; OUT="$1"; T="$OUT.yeni"; rm -rf "$T"; cp -cR "$ELD/Electron.app" "$T" 2>/dev/null || cp -R "$ELD/Electron.app" "$T"
A="$T/Contents/Resources/app"; mkdir -p "$A"; rm -f "$T/Contents/Resources/default_app.asar"; cp "$H/package.json" "$H/main.js" "$H/preload.js" "$A/"; [[ "$2" == deneme ]] && cp "$H/test.js" "$A/"; cp -R "$R/dist" "$A/dist"; cp "$R/CREDITS.md" "$ELD/LICENSE" "$A/"
[[ -f "$H/kullanilmayan.txt" ]] && while read -r f; do rm -rf "$A/dist/$f"; done < "$H/kullanilmayan.txt"
cp "$H/icon.icns" "$T/Contents/Resources/electron.icns"; P="$T/Contents/Info.plist"; for kv in "CFBundleName=Hope Street" "CFBundleDisplayName=Hope Street" "CFBundleIdentifier=local.hopestreet.oyun" "CFBundleShortVersionString=1.0.0"; do plutil -replace "${kv%%=*}" -string "${kv#*=}" "$P"; done
xattr -cr "$T"; codesign --force --deep --sign - "$T" 2>&1 | tail -1; codesign --verify --deep "$T"; rm -rf "$OUT"; mv "$T" "$OUT"; du -sh "$OUT"
