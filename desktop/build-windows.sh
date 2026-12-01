#!/usr/bin/env bash
# Fabrique « Dead-By-Castells.exe » : un seul fichier, jeu embarqué, fonctionne hors ligne.
# Usage : bash desktop/build-windows.sh   (depuis la racine du dépôt ; Node.js requis)
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WORK="$ROOT/desktop/.build"
rm -rf "$WORK" && mkdir -p "$WORK/app/game"
cp "$ROOT/desktop/main.js" "$ROOT/desktop/package.json" "$WORK/app/"
cp -r "$ROOT/index.html" "$ROOT/js" "$ROOT/lib" "$WORK/app/game/"
npx --yes electron-builder@25.1.8 --win portable --x64 --projectDir "$WORK/app" --publish never
cp "$WORK/app/dist/Dead-By-Castells.exe" "$ROOT/desktop/Dead-By-Castells.exe"
echo "OK : $ROOT/desktop/Dead-By-Castells.exe"
