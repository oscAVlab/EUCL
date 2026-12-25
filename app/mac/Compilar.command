#!/bin/zsh
# EUCL (osc[AV]lab) — compilar la app e instalarla en /Applications/osc[AV]lab
# Requisitos (una vez): xcode-select --install ; brew install cmake
set -e
cd "$(dirname "$0")/.."
echo "== EUCL: configurando (la primera vez descarga JUCE, 1-2 min) =="
cmake -B build -DCMAKE_BUILD_TYPE=Release
echo "== compilando =="
cmake --build build --config Release -j "$(sysctl -n hw.ncpu)"
APP="build/EUCL_artefacts/Release/EUCL.app"
DEST="/Applications/osc[AV]lab"
echo "== instalando en $DEST =="
osascript -e 'quit app "EUCL"' 2>/dev/null || true
mkdir -p "$DEST"
rm -rf "$DEST/EUCL.app"
ditto "$APP" "$DEST/EUCL.app"
rm -rf "/Applications/EUCL.app"   # la copia suelta de antes
echo "Listo. Abriendo EUCL..."
open "$DEST/EUCL.app"
