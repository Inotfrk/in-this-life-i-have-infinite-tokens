# Unified build, syntax check, offline test, and cleanup script (Windows PowerShell 5.1+ & Node 24+)
# Usage: powershell -ExecutionPolicy Bypass -File scripts\build.ps1 -Task [build|test|clean]
param(
    [ValidateSet('build', 'test', 'clean')]
    [string]$Task = 'build'
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot

function Assert-Command {
    param([string]$Name)
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        throw "Required command not found: $Name"
    }
}

function Invoke-NodeScript {
    param([string[]]$NodeArgs)
    & node @NodeArgs
    if ($LASTEXITCODE -ne 0) {
        throw "node $($NodeArgs -join ' ') failed with exit code $LASTEXITCODE"
    }
}

function Invoke-SecretHygieneCheck {
    Write-Host '[hygiene] Scanning workspace for exposed sk- keys and secret .env files...'
    $nodeCheck = @'
const fs = require('fs');
const path = require('path');

const root = process.argv[1];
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
'@
    Invoke-NodeScript -NodeArgs @('-e', $nodeCheck, $root)
}

function Invoke-BuildAndSyntax {
    Assert-Command 'node'
    Write-Host '[build] Validating JSON configs and JS/TS syntax...'

    $jsonTargets = @(
        'apps/pc-coach-mobile/package.json',
        'apps/pc-coach-mobile/app.json',
        'apps/pc-coach-mobile/tsconfig.json',
        'apps/hardware-course/package.json',
        'apps/hardware-course/module.json',
        'apps/pc-builder/package.json',
        'apps/pc-builder/module.json'
    )
    $jsonCheck = @'
const fs = require('fs');
const path = require('path');
const root = process.argv[1];
const files = process.argv.slice(2);
for (const rel of files) {
  const full = path.join(root, rel);
  if (!fs.existsSync(full)) {
    throw new Error(`Missing required config: ${rel}`);
  }
  JSON.parse(fs.readFileSync(full, 'utf8'));
  console.log(`[json] OK: ${rel}`);
}
'@
    Invoke-NodeScript -NodeArgs (@('-e', $jsonCheck, $root) + $jsonTargets)

    $jsTargets = @(
        'apps/pc-coach-mobile/babel.config.js',
        'apps/hardware-course/main.js',
        'apps/hardware-course/scripts/build.mjs',
        'apps/hardware-course/scripts/start.mjs',
        'apps/pc-builder/main.js'
    )
    foreach ($dir in @('apps/hardware-course/src', 'apps/pc-builder/src')) {
        $fullDir = Join-Path $root $dir
        if (Test-Path $fullDir) {
            Get-ChildItem -Path $fullDir -Filter '*.js' -File | ForEach-Object {
                $jsTargets += "$dir/$($_.Name)"
            }
        }
    }
    foreach ($rel in $jsTargets) {
        $full = Join-Path $root $rel
        if (Test-Path $full) {
            Invoke-NodeScript -NodeArgs @('--check', $full)
            Write-Host "[js] OK: $rel"
        }
    }

    $tsCheck = @'
const fs = require('fs');
const path = require('path');
const { stripTypeScriptTypes } = require('module');
const root = process.argv[1];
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
  console.log(`[ts-strip] OK: ${path.relative(root, file).replace(/\\/g, '/')}`);
}
for (const file of tsxFiles) {
  const code = fs.readFileSync(file, 'utf8');
  if (!code.trim()) throw new Error(`Empty TSX file: ${file}`);
  console.log(`[tsx-utf8] OK: ${path.relative(root, file).replace(/\\/g, '/')}`);
}
'@
    Invoke-NodeScript -NodeArgs @('--no-warnings', '-e', $tsCheck, $root)

    $tscBin = Join-Path $root 'apps\pc-coach-mobile\node_modules\.bin\tsc.cmd'
    if (Test-Path $tscBin) {
        Push-Location (Join-Path $root 'apps\pc-coach-mobile')
        try {
            & $tscBin --noEmit
            if ($LASTEXITCODE -ne 0) { throw 'pc-coach-mobile tsc --noEmit failed' }
            Write-Host '[tsc] OK: apps/pc-coach-mobile typecheck passed'
        } finally {
            Pop-Location
        }
    } else {
        Write-Host '[tsc] Skipped full .tsx typecheck (apps/pc-coach-mobile/node_modules not installed; run npm install outside offline sandbox).'
    }

    Invoke-SecretHygieneCheck
    Write-Host '[build] All build and syntax checks passed.'
}

function Invoke-Tests {
    Assert-Command 'node'
    Invoke-BuildAndSyntax

    $coachTestsDir = Join-Path $root 'apps\pc-coach-mobile\tests'
    $coachTests = @(Get-ChildItem -Path $coachTestsDir -Filter '*.test.ts' -File -ErrorAction SilentlyContinue | Sort-Object Name | ForEach-Object { $_.FullName })
    if ($coachTests.Count -eq 0) {
        throw "No test files found under $coachTestsDir"
    }
    Write-Host "[test] Running apps/pc-coach-mobile ($($coachTests.Count) files)..."
    Invoke-NodeScript -NodeArgs (@('--no-warnings', '--test') + $coachTests)

    Write-Host '[test] Running apps/hardware-course offline suite...'
    Push-Location (Join-Path $root 'apps\hardware-course')
    try {
        $hcTests = @(Get-ChildItem -Path 'tests' -Filter '*.test.js' -File | Sort-Object Name | ForEach-Object { $_.FullName })
        Invoke-NodeScript -NodeArgs (@('--test') + $hcTests)
    } finally {
        Pop-Location
    }

    $pbRoot = Join-Path $root 'apps\pc-builder'
    $pbModules = Join-Path $pbRoot 'node_modules'
    Push-Location $pbRoot
    try {
        if (Test-Path $pbModules) {
            Write-Host '[test] Running apps/pc-builder full suite (node_modules present)...'
            $pbTests = @(Get-ChildItem -Path 'tests' -Filter '*.test.js' -File | Sort-Object Name | ForEach-Object { $_.FullName })
            Invoke-NodeScript -NodeArgs (@('--test') + $pbTests)
        } else {
            Write-Host '[test] Running apps/pc-builder pure non-three offline suite (node_modules absent)...'
            $purePbTests = @(
                'tests\catalog.test.js',
                'tests\compat.test.js',
                'tests\perf.test.js',
                'tests\physics.test.js',
                'tests\tutorial.test.js'
            ) | ForEach-Object { Join-Path $pbRoot $_ }
            Invoke-NodeScript -NodeArgs (@('--test') + $purePbTests)
        }
    } finally {
        Pop-Location
    }

    Write-Host '[test] All test suites and secret-hygiene checks passed.'
}

function Invoke-Clean {
    $targets = @(
        'build',
        'dist',
        'apps\pc-coach-mobile\.expo',
        'apps\pc-coach-mobile\.expo-shared',
        'apps\pc-coach-mobile\dist',
        'apps\pc-coach-mobile\web-build',
        'apps\hardware-course\dist',
        'apps\pc-builder\dist'
    )
    foreach ($rel in $targets) {
        $full = Join-Path $root $rel
        if (Test-Path $full) {
            Remove-Item -Path $full -Recurse -Force
            Write-Host "[clean] Removed $rel"
        }
    }
    Write-Host '[clean] Done.'
}

switch ($Task) {
    'build' { Invoke-BuildAndSyntax }
    'test'  { Invoke-Tests }
    'clean' { Invoke-Clean }
}
