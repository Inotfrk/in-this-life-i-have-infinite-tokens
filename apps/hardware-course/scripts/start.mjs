/**
 * 启动 Electron：优先用本目录的 electron，其次复用 pc-builder 的，
 * 最后才交给 PATH 上的 electron。避免为了跑一个 demo 去联网装 100MB。
 */
import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const bin = process.platform === 'win32' ? 'electron.cmd' : 'electron';

const candidates = [
  path.join(root, 'node_modules', '.bin', bin),
  path.join(root, '..', 'pc-builder', 'node_modules', '.bin', bin)
];
const local = candidates.find((candidate) => existsSync(candidate));

const args = [root, ...process.argv.slice(2)];
const child = local
  ? spawn(local, args, { stdio: 'inherit' })
  : spawn('electron', args, { stdio: 'inherit' });

child.on('error', (error) => {
  console.error('启动 Electron 失败：', error.message);
  console.error('可以：①在本目录 npm install --save-dev electron；②或先装好 apps/pc-builder 的依赖（本脚本会复用）。');
  process.exit(1);
});
child.on('exit', (code) => process.exit(code ?? 0));
