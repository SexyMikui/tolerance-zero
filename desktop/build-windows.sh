#!/usr/bin/env bash
# Fabrique « Tolerance-Zero-Windows.zip » (dossier avec Tolerance Zero.exe) à partir du jeu du dépôt.
# Usage : bash desktop/build-windows.sh   (depuis la racine du dépôt ; Node.js requis)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$ROOT/desktop/.build"
rm -rf "$WORK" && mkdir -p "$WORK/app/game"
cp "$ROOT/desktop/main.js" "$ROOT/desktop/package.json" "$WORK/app/"
cp -r "$ROOT/index.html" "$ROOT/js" "$ROOT/lib" "$WORK/app/game/"
cd "$WORK"
npx --yes @electron/packager@18.3.6 app "Tolerance Zero" --platform=win32 --arch=x64 \
  --electron-version=33.2.1 --out out --overwrite --app-copyright="Jeu de fan — atelier GMP"
cd out && rm -f "$ROOT/desktop/Tolerance-Zero-Windows.zip"
zip -qr -9 "$ROOT/desktop/Tolerance-Zero-Windows.zip" "Tolerance Zero-win32-x64"
echo "OK : $ROOT/desktop/Tolerance-Zero-Windows.zip"
