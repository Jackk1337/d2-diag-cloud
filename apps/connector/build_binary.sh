#!/usr/bin/env bash
# Build the single-file d2connector binary (bundling the web UI) for THIS OS.
# On Windows, run the same two commands in PowerShell (npm run build; pyinstaller ...).
set -euo pipefail
repo="$(cd "$(dirname "$0")/../.." && pwd)"

echo "› building web UI"
(cd "$repo" && npm run build)

echo "› installing pyinstaller"
python3 -m pip install -q pyinstaller
# For a live (car) binary, also: python3 -m pip install -e "$repo/../discovery2-diag"

echo "› building binary"
cd "$repo/apps/connector"
python3 -m PyInstaller --clean -y d2connector.spec

echo "✓ built: apps/connector/dist/d2connector  (run: ./dist/d2connector serve --mock --open)"
