/**
 * 离线复用依赖：把 apps/pc-builder/node_modules/three 软链到本模块的 node_modules/。
 *
 * 理由：单测（shaders.test.js）要用 three 的 Color / ShaderMaterial，但仓库不提交
 * node_modules，也不为了跑测试去联网装依赖。pc-builder 已经把 three 装好了，直接复用。
 * 找不到就提示怎么装，不自动联网。
 */
import { existsSync, mkdirSync, symlinkSync, readlinkSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '..');
const source = path.resolve(root, '..', 'pc-builder', 'node_modules', 'three');

if (!existsSync(source)) {
  console.error('找不到 apps/pc-builder/node_modules/three。');
  console.error('先在 apps/pc-builder 里 npm install，或在本模块 npm install three。');
  process.exit(1);
}

const modules = path.join(root, 'node_modules');
mkdirSync(modules, { recursive: true });
const target = path.join(modules, 'three');

if (existsSync(target)) {
  try {
    const current = readlinkSync(target);
    if (path.resolve(modules, current) === source) process.exit(0);
  } catch {
    // 不是软链（可能是真实目录）也当作已就绪
    process.exit(0);
  }
}

try {
  symlinkSync(source, target, 'junction');
  console.log('已复用 three：' + source);
} catch (error) {
  console.error('创建软链失败：' + error.message);
  console.error('可以手动：ln -s ' + source + ' ' + target);
  process.exit(1);
}
