#!/usr/bin/env bash
# Unified build, syntax check, offline test, and cleanup script (macOS / Linux, Node 24+)
# Usage: bash scripts/build.sh [build|test|clean]
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
TASK="${1:-build}"

require_node() {
  if ! command -v node >/dev/null 2>&1; then
    echo "Error: node is required (Node 24+ recommended)." >&2
    exit 1
  fi
}

secret_hygiene_check() {
  echo "[hygiene] Scanning workspace for exposed sk- keys and secret .env files..."
  node - "$ROOT" <<'EOF'
const fs = require('fs');
const path = require('path');

const root = process.argv[2];
const skipDirs = new Set(['.git', 'node_modules', '.expo', '.expo-shared', 'dist', 'build', 'web-build', '.sandbox-runs']);
const skipFiles = new Set(['.env', '.env.local']);
const keyPattern = /\bsk-[A-Za-z0-9_-]{20,}\b/g;
const violations = [];

function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(root, full).replace(/\\/g, '/');
    if (entry.isDirectory()) {
      if (!skipDirs.has(entry.name)) walk(full);
      continue;
    }
    if (!entry.isFile()) continue;
    if (skipFiles.has(entry.name) || /^\.env\..+\.local$/i.test(entry.name)) continue;
    if (/\.(png|jpg|jpeg|gif|ico|webp|woff2?|ttf|otf|pdf|zip|exe|dll|so|dylib)$/i.test(entry.name)) continue;
    const text = fs.readFileSync(full, 'utf8');
    const matches = text.match(keyPattern);
    if (matches) {
      violations.push(`${rel}: found ${matches.length} key-like literal(s)`);
    }
  }
}

walk(root);
if (violations.length > 0) {
  console.error('Secret hygiene check FAILED:\n' + violations.join('\n'));
  process.exit(1);
}
console.log('[hygiene] OK: 0 exposed sk- API key literals found.');
EOF
}

build_and_syntax() {
  require_node
  echo "[build] Validating JSON configs and JS/TS syntax..."

  node - "$ROOT" \
    "apps/pc-coach-mobile/package.json" \
    "apps/pc-coach-mobile/app.json" \
    "apps/pc-coach-mobile/tsconfig.json" \
    "apps/hardware-course/package.json" \
    "apps/hardware-course/module.json" \
    "apps/pc-builder/package.json" \
    "apps/pc-builder/module.json" <<'EOF'
const fs = require('fs');
const path = require('path');
const root = process.argv[2];
for (const rel of process.argv.slice(3)) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) throw new Error(`Missing required config: ${rel}`);
  JSON.parse(fs.readFileSync(full, 'utf8'));
  console.log(`[json] OK: ${rel}`);
}
EOF

  local js_files=(
    "$ROOT/apps/pc-coach-mobile/babel.config.js"
    "$ROOT/apps/hardware-course/main.js"
    "$ROOT/apps/hardware-course/scripts/build.mjs"
    "$ROOT/apps/hardware-course/scripts/start.mjs"
    "$ROOT/apps/pc-builder/main.js"
  )
  for dir in "$ROOT/apps/hardware-course/src" "$ROOT/apps/pc-builder/src"; do
    if [ -d "$dir" ]; then
      for f in "$dir"/*.js; do
        [ -f "$f" ] && js_files+=("$f")
      done
    fi
  done
  for f in "${js_files[@]}"; do
    if [ -f "$f" ]; then
      node --check "$f"
      echo "[js] OK: ${f#$ROOT/}"
    fi
  done

  node --no-warnings - "$ROOT" <<'EOF'
const fs = require('fs');
const path = require('path');
const { stripTypeScriptTypes } = require('module');
const root = process.argv[2];
const appDir = path.join(root, 'apps', 'pc-coach-mobile');
const tsFiles = [];
const tsxFiles = [];

function walk(dir) {
  if (!fs.existsSync(dir)) return;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (entry.name !== 'node_modules' && entry.name !== '.expo' && entry.name !== 'dist') walk(full);
    } else if (entry.name.endsWith('.ts')) {
      tsFiles.push(full);
    } else if (entry.name.endsWith('.tsx')) {
      tsxFiles.push(full);
    }
  }
}

walk(path.join(appDir, 'src'));
walk(path.join(appDir, 'tests'));
const rootAppTsx = path.join(appDir, 'App.tsx');
if (fs.existsSync(rootAppTsx)) tsxFiles.push(rootAppTsx);

for (const file of tsFiles) {
  const code = fs.readFileSync(file, 'utf8');
  stripTypeScriptTypes(code, { mode: 'strip' });
  console.log(`[ts-strip] OK: ${path.relative(root, file)}`);
}
for (const file of tsxFiles) {
  const code = fs.readFileSync(file, 'utf8');
  if (!code.trim()) throw new Error(`Empty TSX file: ${file}`);
  console.log(`[tsx-utf8] OK: ${path.relative(root, file)}`);
}
EOF

  if [ -x "$ROOT/apps/pc-coach-mobile/node_modules/.bin/tsc" ]; then
    (cd "$ROOT/apps/pc-coach-mobile" && ./node_modules/.bin/tsc --noEmit)
    echo "[tsc] OK: apps/pc-coach-mobile typecheck passed"
  else
    echo "[tsc] Skipped full .tsx typecheck (apps/pc-coach-mobile/node_modules not installed)."
  fi

  secret_hygiene_check
  echo "[build] All build and syntax checks passed."
}

run_tests() {
  require_node
  build_and_syntax

  shopt -s nullglob
  local coach_tests=("$ROOT/apps/pc-coach-mobile/tests/"*.test.ts)
  shopt -u nullglob
  if [ "${#coach_tests[@]}" -eq 0 ]; then
    echo "Error: no test files found under apps/pc-coach-mobile/tests" >&2
    exit 1
  fi
  echo "[test] Running apps/pc-coach-mobile (${#coach_tests[@]} files)..."
  node --no-warnings --test "${coach_tests[@]}"

  echo "[test] Running apps/hardware-course offline suite..."
  (cd "$ROOT/apps/hardware-course" && node --test tests/*.test.js)

  if [ -d "$ROOT/apps/pc-builder/node_modules" ]; then
    echo "[test] Running apps/pc-builder full suite (node_modules present)..."
    (cd "$ROOT/apps/pc-builder" && node --test)
  else
    echo "[test] Running apps/pc-builder pure non-three offline suite (node_modules absent)..."
    (cd "$ROOT/apps/pc-builder" && node --test tests/catalog.test.js tests/compat.test.js tests/perf.test.js tests/physics.test.js tests/tutorial.test.js)
  fi

  echo "[test] All test suites and secret-hygiene checks passed."
}

clean_artifacts() {
  local targets=(
    "$ROOT/build"
    "$ROOT/dist"
    "$ROOT/apps/pc-coach-mobile/.expo"
    "$ROOT/apps/pc-coach-mobile/.expo-shared"
    "$ROOT/apps/pc-coach-mobile/dist"
    "$ROOT/apps/pc-coach-mobile/web-build"
    "$ROOT/apps/hardware-course/dist"
    "$ROOT/apps/pc-builder/dist"
  )
  for target in "${targets[@]}"; do
    if [ -e "$target" ]; then
      rm -rf "$target"
      echo "[clean] Removed ${target#$ROOT/}"
    fi
  done
  echo "[clean] Done."
}

case "$TASK" in
  build) build_and_syntax ;;
  test) run_tests ;;
  clean) clean_artifacts ;;
  *) echo "Usage: scripts/build.sh [build|test|clean]" >&2; exit 1 ;;
esac
