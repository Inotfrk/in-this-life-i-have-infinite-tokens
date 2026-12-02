/**
 * 打包：把 src/app.js 打成单文件 dist/app.js。
 *
 * Electron 用 file:// 加载页面，Chromium 对 file:// 下的 ES module 有 CORS 限制，
 * 所以和 pc-builder 一样出一个 IIFE 包；浏览器（npm run serve）也用同一份产物。
 *
 * 离线优先：优先用本目录的 esbuild，其次复用 pc-builder 里已经装好的那份，
 * 都没有才报错并说明怎么办（不自动联网安装）。
 */
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');

const candidates = [
  path.join(root, 'node_modules', '.bin', process.platform === 'win32' ? 'esbuild.cmd' : 'esbuild'),
  path.join(root, '..', 'pc-builder', 'node_modules', '.bin', process.platform === 'win32' ? 'esbuild.cmd' : 'esbuild')
];

const esbuild = candidates.find((candidate) => existsSync(candidate));
if (!esbuild) {
  console.error('找不到 esbuild。可以：①在本目录 npm install --save-dev esbuild；');
  console.error('②或先按 apps/pc-builder/README 装好那边的依赖（本脚本会复用）。');
  process.exit(1);
}

mkdirSync(path.join(root, 'dist'), { recursive: true });

// 三渲二要用 three：本目录没装就复用 pc-builder 的（离线优先，不自动联网）
const threeCandidates = [
  path.join(root, 'node_modules', 'three'),
  path.join(root, '..', 'pc-builder', 'node_modules', 'three')
];
const threeDir = threeCandidates.find((candidate) => existsSync(candidate));
const args = [
  path.join(root, 'src', 'app.js'),
  '--bundle',
  '--format=iife',
  '--target=chrome120',
  '--outfile=' + path.join(root, 'dist', 'app.js'),
  '--sourcemap'
];
if (threeDir) args.push('--alias:three=' + threeDir);
else console.warn('警告：没有找到 three，三渲二场景会被跳过（只能跑纯 DOM 版本）。');

const result = spawnSync(esbuild, args, { stdio: 'inherit' });

process.exit(result.status ?? 1);
