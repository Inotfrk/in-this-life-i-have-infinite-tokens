import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const APP_ROOT = fileURLToPath(new URL('..', import.meta.url));
const REPO_ROOT = path.resolve(APP_ROOT, '..', '..');

function readJson(filePath: string): Record<string, unknown> {
  const raw = fs.readFileSync(filePath, 'utf8');
  return JSON.parse(raw) as Record<string, unknown>;
}

function collectFiles(dir: string, exts: ReadonlySet<string>): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (entry.name === 'node_modules' || entry.name === '.git' || entry.name === '.expo' || entry.name === 'dist') {
      continue;
    }
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectFiles(full, exts));
    } else if (entry.isFile() && (exts.has(path.extname(entry.name)) || entry.name.startsWith('.env'))) {
      out.push(full);
    }
  }
  return out;
}

test('package.json satisfies Node 24 ESM-ts compatibility and Expo SDK 52 dependencies', () => {
  const pkg = readJson(path.join(APP_ROOT, 'package.json'));
  assert.notEqual(pkg.type, 'module', 'package.json must omit "type": "module" for Expo/Metro');

  const deps = (pkg.dependencies ?? {}) as Record<string, string>;
  const devDeps = (pkg.devDependencies ?? {}) as Record<string, string>;
  const scripts = (pkg.scripts ?? {}) as Record<string, string>;

  for (const requiredDep of [
    'expo',
    'react',
    'react-native',
    'expo-status-bar',
    'expo-haptics',
    'react-native-safe-area-context',
    'react-native-webview',
    'react-native-svg',
    '@expo/vector-icons',
  ]) {
    assert.ok(deps[requiredDep], `Missing dependency ${requiredDep}`);
  }

  assert.ok(devDeps['@types/node'] || deps['@types/node'], '@types/node is required for node:test');
  assert.ok(devDeps.typescript, 'typescript is required in devDependencies');
  assert.ok(scripts.test, 'scripts.test must be defined');
  assert.ok(scripts.typecheck, 'scripts.typecheck must be defined');
  assert.ok(scripts.start, 'scripts.start must be defined');
});

test('app.json configures iPad tablet support and orientation rotation', () => {
  const appJson = readJson(path.join(APP_ROOT, 'app.json'));
  const expo = (appJson.expo ?? {}) as Record<string, unknown>;
  const ios = (expo.ios ?? {}) as Record<string, unknown>;
  const android = (expo.android ?? {}) as Record<string, unknown>;
  const splash = (expo.splash ?? {}) as Record<string, unknown>;

  assert.equal(ios.supportsTablet, true);
  assert.equal(expo.orientation, 'default');
  assert.equal(expo.userInterfaceStyle, 'light');
  assert.equal(splash.backgroundColor, '#FAF5E8');
  assert.ok(typeof ios.bundleIdentifier === 'string' && ios.bundleIdentifier.length > 0);
  assert.ok(typeof android.package === 'string' && android.package.length > 0);
});

test('tsconfig.json enables strict, allowImportingTsExtensions, bundler resolution, and node types', () => {
  const tsconfig = readJson(path.join(APP_ROOT, 'tsconfig.json'));
  const compilerOptions = (tsconfig.compilerOptions ?? {}) as Record<string, unknown>;

  assert.equal(tsconfig.extends, 'expo/tsconfig.base');
  assert.equal(compilerOptions.strict, true);
  assert.equal(compilerOptions.allowImportingTsExtensions, true);
  assert.equal(compilerOptions.noEmit, true);
  assert.equal(compilerOptions.moduleResolution, 'bundler');
  assert.ok(
    Array.isArray(compilerOptions.types) && compilerOptions.types.includes('node'),
    'tsconfig.json compilerOptions.types must include "node"',
  );
});

test('.env.example, .gitignore, and source files contain zero leaked DeepSeek API keys', () => {
  const envExamplePath = path.join(APP_ROOT, '.env.example');
  assert.equal(fs.existsSync(envExamplePath), true, '.env.example must exist');
  const envExample = fs.readFileSync(envExamplePath, 'utf8');
  assert.ok(envExample.includes('EXPO_PUBLIC_DEEPSEEK_API_KEY'));
  assert.ok(envExample.includes('EXPO_PUBLIC_DEEPSEEK_MODEL'));

  const gitignorePath = path.join(APP_ROOT, '.gitignore');
  assert.equal(fs.existsSync(gitignorePath), true, '.gitignore must exist');
  const gitignore = fs.readFileSync(gitignorePath, 'utf8');
  for (const pattern of ['.env', '.env.local', 'node_modules', '.expo']) {
    assert.ok(gitignore.includes(pattern), `.gitignore should ignore ${pattern}`);
  }

  const secretRegex = new RegExp('sk' + '-[A-Za-z0-9_-]{12,}');
  const placeholderRegex = new RegExp('sk' + '-(your|placeholder|example)', 'i');

  const textExts = new Set(['.ts', '.tsx', '.js', '.jsx', '.json', '.md', '.ps1', '.sh', '.yml', '.yaml']);
  const filesToScan = [
    ...collectFiles(path.join(APP_ROOT, 'src'), textExts),
    ...collectFiles(path.join(APP_ROOT, 'tests'), textExts),
    path.join(APP_ROOT, 'App.tsx'),
    path.join(APP_ROOT, 'package.json'),
    path.join(APP_ROOT, 'app.json'),
    path.join(APP_ROOT, 'tsconfig.json'),
    path.join(APP_ROOT, 'babel.config.js'),
    envExamplePath,
    ...collectFiles(path.join(REPO_ROOT, 'docs', 'competition'), textExts),
    ...collectFiles(path.join(REPO_ROOT, 'scripts'), textExts),
    path.join(REPO_ROOT, 'README.md'),
    path.join(REPO_ROOT, 'README.en.md'),
    path.join(REPO_ROOT, 'AGENTS.md'),
    path.join(REPO_ROOT, 'TODO.md'),
  ];

  for (const file of filesToScan) {
    if (!fs.existsSync(file)) continue;
    const content = fs.readFileSync(file, 'utf8');
    const match = content.match(secretRegex);
    if (match && !placeholderRegex.test(match[0])) {
      assert.fail(`Potential leaked API key literal found in ${file}`);
    }
  }
});
