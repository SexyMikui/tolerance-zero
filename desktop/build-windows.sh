#!/usr/bin/env bash
# Fabrique « Tolerance-Zero.exe » : un seul fichier, jeu embarqué, fonctionne hors ligne.
# Usage : bash desktop/build-windows.sh   (depuis la racine du dépôt ; Node.js requis)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$ROOT/desktop/.build"
rm -rf "$WORK" && mkdir -p "$WORK/app/game"
cp "$ROOT/desktop/main.js" "$ROOT/desktop/package.json" "$WORK/app/"
cp -r "$ROOT/index.html" "$ROOT/js" "$ROOT/lib" "$WORK/app/game/"
npx --yes electron-builder@25.1.8 --win portable --x64 --projectDir "$WORK/app" --publish never
cp "$WORK/app/dist/Tolerance-Zero.exe" "$ROOT/desktop/Tolerance-Zero.exe"
echo "OK : $ROOT/desktop/Tolerance-Zero.exe"
