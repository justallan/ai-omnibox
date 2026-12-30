#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd -- "$SCRIPT_DIR/.." && pwd)"

cd "$ROOT_DIR"

VERSION="$(node -p "require('./manifest.json').version")"
OUT_DIR="dist"
OUT_FILE="${OUT_DIR}/ai-omnibox-v${VERSION}.zip"

FILES=(
  manifest.json
  content.js
  popup.html
  popup.js
  icons
)

mkdir -p "$OUT_DIR"
rm -f "$OUT_FILE"

zip -r "$OUT_FILE" "${FILES[@]}"

echo "Packaged ${OUT_FILE}"
