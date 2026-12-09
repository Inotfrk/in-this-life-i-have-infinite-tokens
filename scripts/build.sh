#!/usr/bin/env bash
# Godot validation (macOS / Linux, Node 24+, Godot 4.6-stable).
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
exec node "$ROOT/scripts/build.mjs" "${1:-build}"
