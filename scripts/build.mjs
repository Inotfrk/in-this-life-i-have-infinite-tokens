// Shared Godot validation entry point. No Expo dependencies or archive extraction.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';

const root = fileURLToPath(new URL('../', import.meta.url));
const game = path.join(root, 'game');
const task = process.argv[2] ?? 'build';
const runRoot = path.join(root, '.sandbox-runs');
const archiveName = 'pc-coach-expo-2026-12-09.rar';

function checkArchive() {
  const archive = fs.readFileSync(path.join(root, 'archive', archiveName));
  const expected = fs.readFileSync(path.join(root, 'archive', `${archiveName}.sha256`), 'utf8').trim();
  if (!/^[a-f0-9]{64}$/.test(expected) || createHash('sha256').update(archive).digest('hex') !== expected) {
    throw new Error('Expo RAR checksum mismatch. Restore the original archive; do not unpack it into game/.');
  }
  if (!archive.subarray(0, 8).equals(Buffer.from([0x52, 0x61, 0x72, 0x21, 0x1a, 0x07, 0x01, 0x00]))) {
    throw new Error('Expo archive is not a RAR 5 file.');
  }
  console.log('[archive] RAR signature and SHA-256 verified; no extraction needed.');
}

function checkHygiene() {
  const skip = new Set(['.git', '.godot', 'node_modules', '.expo', '.expo-shared', 'dist', 'build', 'web-build', '.sandbox-runs', '.capture']);
  const tracked = spawnSync('git', ['ls-files', '-z'], { cwd: root, encoding: 'utf8' });
  if (tracked.status !== 0) throw new Error('git ls-files failed during secret-hygiene check.');
  const trackedFiles = new Set(tracked.stdout.split('\0'));
  const violations = [];
  function walk(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(root, full).split(path.sep).join('/');
      if (entry.isDirectory()) {
        if (!skip.has(entry.name)) walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      if (entry.name.startsWith('.env') && entry.name !== '.env.example') {
        const ignored = spawnSync('git', ['check-ignore', '-q', '--', rel], { cwd: root });
        if (trackedFiles.has(rel) || ignored.status !== 0) violations.push(`${rel}: tracked or unignored environment file`);
        continue;
      }
      if (/\.(rar|zip|png|jpe?g|gif|ico|webp|woff2?|ttf|otf|pdf|exe|dll|so|dylib|pck)$/i.test(entry.name)) continue;
      if (/\bsk-[A-Za-z0-9_-]{20,}\b/.test(fs.readFileSync(full, 'utf8'))) violations.push(`${rel}: key-like literal`);
    }
  }
  walk(root);
  if (violations.length) throw new Error(`Secret hygiene failed:\n${violations.join('\n')}`);
  console.log('[hygiene] PASS: no exposed key literals or tracked/unignored secret environment files.');
}

function findGodot() {
  const candidates = process.env.GODOT_BIN ? [process.env.GODOT_BIN] : [
    path.join(game, '.godot', 'codex-baseline-4574e19', 'engine', 'Godot_v4.6-stable_win64.exe'),
    'godot', 'godot4',
  ];
  for (const binary of candidates) {
    const result = spawnSync(binary, ['--version'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
    if (result.error?.code === 'ENOENT') continue;
    if (result.status !== 0 || !/^4\.6\.stable\b/.test(result.stdout.trim())) {
      throw new Error(`Godot 4.6-stable required: ${binary}: ${result.error?.message ?? result.stdout + result.stderr}`);
    }
    console.log(`[godot] ${result.stdout.trim()}`);
    return binary;
  }
  throw new Error('Godot 4.6-stable not found. Set GODOT_BIN to the engine executable or install it on PATH. Expo is archived and is not a fallback.');
}

function runGodot(binary, args, expectPass = false) {
  const env = {
    ...process.env,
    APPDATA: path.join(runRoot, 'appdata'),
    LOCALAPPDATA: path.join(runRoot, 'localappdata'),
    XDG_DATA_HOME: path.join(runRoot, 'xdg-data'),
    XDG_CONFIG_HOME: path.join(runRoot, 'xdg-config'),
    XDG_CACHE_HOME: path.join(runRoot, 'xdg-cache'),
  };
  for (const dir of [env.APPDATA, env.LOCALAPPDATA, env.XDG_DATA_HOME, env.XDG_CONFIG_HOME, env.XDG_CACHE_HOME]) fs.mkdirSync(dir, { recursive: true });
  const result = spawnSync(binary, ['--headless', '--path', game, ...args], {
    cwd: root, env, encoding: 'utf8', timeout: 120000, maxBuffer: 8 * 1024 * 1024, windowsHide: true,
  });
  process.stdout.write(result.stdout ?? '');
  process.stderr.write(result.stderr ?? '');
  const output = (result.stdout ?? '') + (result.stderr ?? '');
  if (result.error || result.status !== 0 || /SCRIPT ERROR:|Parse Error:|^ERROR:/m.test(output) || (expectPass && !/\bPASS\b/.test(result.stdout))) {
    throw new Error(`Godot validation failed (${args.join(' ')}): ${result.error?.message ?? `exit ${result.status}`}`);
  }
}

function clean() {
  // Preserve the local engine, imported editor data, user data and the RAR.
  for (const rel of ['build', 'dist', 'game/build']) {
    const full = path.resolve(root, rel);
    if (!full.startsWith(root)) throw new Error(`Cleanup target escapes workspace: ${full}`);
    fs.rmSync(full, { recursive: true, force: true });
  }
  console.log('[clean] Removed build outputs; Godot engine and Expo RAR preserved.');
}

try {
  if (!['build', 'test', 'clean', 'hygiene'].includes(task)) throw new Error('Usage: node scripts/build.mjs [build|test|clean|hygiene]');
  if (task === 'clean') {
    clean();
  } else {
    checkArchive();
    checkHygiene();
    if (task !== 'hygiene') {
      const binary = findGodot();
      runGodot(binary, ['--editor', '--import']);
      if (task === 'test') {
        const tests = fs.readdirSync(path.join(game, 'tests')).filter(name => /^test_.*\.gd$/.test(name)).sort();
        if (!tests.length) throw new Error('No Godot tests found.');
        for (const name of tests) {
          console.log(`[test] ${name}`);
          runGodot(binary, ['--script', `res://tests/${name}`], true);
        }
        console.log(`[test] PASS: ${tests.length} Godot test scripts.`);
      }
      console.log(`[${task}] Godot validation passed.`);
    }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
