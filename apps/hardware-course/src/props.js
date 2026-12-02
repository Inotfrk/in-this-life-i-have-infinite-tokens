/**
 * 硬件课的道具：圆角低模 + 卡通配色。
 *
 * 所有尺寸都是「舞台单位」（约等于厘米的 1/2），原点在道具底部中心，
 * 摆放时直接改 group.position。零件由 Box / RoundedBox / Cylinder / Torus 拼出来，
 * 不依赖任何外部模型文件（离线可跑、无授权问题）。
 */
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

export const PALETTE = {
  ink: 0x1a2024,
  paper: 0xf4ead4,
  paperDeep: 0xe4d4b4,
  gold: 0xe3b04b,
  goldDeep: 0xb97f2c,
  teal: 0x2f6d5f,
  tealDeep: 0x1f4a43,
  sky: 0x3f7f91,
  wood: 0x9a6b45,
  woodDeep: 0x6f4a2f,
  body: 0x3b444c,
  bodyLight: 0x59646d,
  bodyDark: 0x252c33,
  screenOff: 0x141d24,
  screenOn: 0x9fe0cb,
  red: 0xc4553f,
  blue: 0x4a7fb5,
  green: 0x4f8a5b,
  white: 0xf6f2e6,
  board: 0x2c5a45,
  boardDeep: 0x1d3b2e,
  chip: 0x8d9aa3,
  copper: 0xc0854a
};

const geometryCache = new Map();

/** 圆角盒：参数相同的共用几何，几百个零件也不会把显存吃满 */
export function rboxGeometry(w, h, d, r = 0.5, seg = 2) {
  const radius = Math.max(0.05, Math.min(r, Math.min(w, h, d) / 2 - 0.05));
  const key = [w, h, d, radius, seg].join('|');
  if (!geometryCache.has(key)) {
    geometryCache.set(key, new RoundedBoxGeometry(w, h, d, seg, radius));
  }
  return geometryCache.get(key);
}

export function std(color, extra = {}) {
  return new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.06, ...extra });
}

export function rbox(w, h, d, color, x = 0, y = 0, z = 0, options = {}) {
  const { r = 0.5, seg = 2, ...rest } = options;
  const mesh = new THREE.Mesh(rboxGeometry(w, h, d, r, seg), std(color, rest));
  mesh.position.set(x, y, z);
  return mesh;
}

export function box(w, h, d, color, x = 0, y = 0, z = 0, extra = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(color, extra));
  mesh.position.set(x, y, z);
  return mesh;
}

export function cyl(radius, height, color, x = 0, y = 0, z = 0, segments = 20, extra = {}) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, segments), std(color, extra));
  mesh.position.set(x, y, z);
  return mesh;
}

export function torus(radius, tube, color, x = 0, y = 0, z = 0, extra = {}) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 36), std(color, extra));
  mesh.position.set(x, y, z);
  return mesh;
}

/** 发光件：不参与 toon 转换，颜色压到 HDR（>1）交给泛光去糊 */
export function glow(w, h, d, color, x = 0, y = 0, z = 0) {
  const material = new THREE.MeshBasicMaterial({ color });
  material.color.multiplyScalar(2.4);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  mesh.userData.noToon = true;
  mesh.userData.noOutline = true;
  mesh.userData.glow = true;
  return mesh;
}

export function plane(w, h, color, x = 0, y = 0, z = 0, extra = {}) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std(color, { side: THREE.DoubleSide, ...extra }));
  mesh.position.set(x, y, z);
  return mesh;
}

/** 点选热区：透明平面，不参与 toon / 描边 / 泛光，只负责射线命中 */
export function hitPad(w, h, x = 0, y = 0, z = 0, rotationX = 0) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  mesh.position.set(x, y, z);
  mesh.rotation.x = rotationX;
  mesh.userData.noToon = true;
  mesh.userData.hitPad = true;
  return mesh;
}

/** 面朝相机的文字牌：Canvas 贴图 → Sprite，中文直出 */
export function textSprite(text, {
  bg = 'rgba(246,240,226,0.96)',
  color = '#242a2e',
  border = '#c9b083',
  scale = 1,
  font = 'bold 46px "Noto Sans CJK SC", "PingFang SC", system-ui, sans-serif',
  pad = 26
} = {}) {
  const canvas = document.createElement('canvas');
  const probe = canvas.getContext('2d');
  probe.font = font;
  const width = Math.ceil(probe.measureText(text).width) + pad * 2;
  canvas.width = Math.max(96, width);
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  const r = 22;
  ctx.fillStyle = bg;
  ctx.beginPath();
  ctx.moveTo(r, 4);
  ctx.arcTo(canvas.width - 4, 4, canvas.width - 4, 92, r);
  ctx.arcTo(canvas.width - 4, 92, 4, 92, r);
  ctx.arcTo(4, 92, 4, 4, r);
  ctx.arcTo(4, 4, canvas.width - 4, 4, r);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 4;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, 50);

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 2;
  texture.colorSpace = THREE.SRGBColorSpace;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  const height = 5.2 * scale;
  sprite.scale.set(height * (canvas.width / canvas.height), height, 1);
  sprite.userData.noToon = true;
  return sprite;
}

/** 接触阴影：跟地面贴合的软圆斑，代替实时阴影 */
let shadowTexture = null;
function getShadowTexture() {
  if (shadowTexture) return shadowTexture;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(10,18,24,0.5)');
  gradient.addColorStop(0.55, 'rgba(10,18,24,0.2)');
  gradient.addColorStop(1, 'rgba(10,18,24,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  shadowTexture = new THREE.CanvasTexture(canvas);
  return shadowTexture;
}

export function contactShadow(w, d, x = 0, z = 0, opacity = 1) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: getShadowTexture(), transparent: true, opacity, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.04, z);
  mesh.userData.noToon = true;
  return mesh;
}

// ---------------------------------------------------------------- 桌面设备

export const DEVICE_NAMES = { host: '主机', monitor: '显示器', keyboard: '键盘', mouse: '鼠标', laptop: '笔记本', console: '游戏主机' };

export function monitor({ screenColor = PALETTE.screenOff, width = 40 } = {}) {
  const g = new THREE.Group();
  g.add(rbox(19, 1.4, 12, PALETTE.bodyDark, 0, 0.7, 0, { r: 0.5 }));
  g.add(cyl(1.6, 8.5, PALETTE.bodyLight, 0, 5.4, 0, 16));
  g.add(rbox(width, 25, 2.2, PALETTE.body, 0, 22, 0, { r: 0.7 }));
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(width - 3.4, 20.4),
    new THREE.MeshBasicMaterial({ color: screenColor })
  );
  face.position.set(0, 22, 1.16);
  face.name = 'screenFace';
  face.userData.screenFace = true;
  face.userData.noToon = true;
  g.add(face);
  g.add(glow(1.4, 0.7, 0.5, 0x9fe0cb, width / 2 - 3, 10.6, 1.2));
  g.userData.top = 40;
  g.userData.screenFace = face;
  return g;
}

export function host() {
  const g = new THREE.Group();
  g.add(rbox(21, 40, 22, PALETTE.body, 0, 20, 0, { r: 0.8 }));
  g.add(rbox(18.6, 34, 0.9, PALETTE.bodyDark, 0, 19, 11.4, { r: 0.4 }));
  g.add(rbox(15, 24, 0.5, 0x2a3d46, 0, 19, 11.9, { r: 0.3 }));
  g.add(glow(1.6, 1.6, 0.7, 0x7fe3c4, 7.8, 35, 11.8));
  for (let i = 0; i < 3; i += 1) g.add(rbox(13, 0.9, 0.5, PALETTE.ink, 0, 9 + i * 3.2, 11.9, { r: 0.2 }));
  g.add(rbox(2, 1, 2, PALETTE.bodyDark, -8, 0.5, -8, { r: 0.2 }));
  g.add(rbox(2, 1, 2, PALETTE.bodyDark, 8, 0.5, -8, { r: 0.2 }));
  g.userData.top = 42;
  return g;
}

export function keyboard() {
  const g = new THREE.Group();
  g.add(rbox(40, 1.8, 13, PALETTE.bodyDark, 0, 0.9, 0, { r: 0.7 }));
  for (let row = 0; row < 3; row += 1) {
    for (let col = 0; col < 13; col += 1) {
      g.add(rbox(2.35, 0.6, 2.9, PALETTE.paper, -17.5 + col * 2.9, 2, -3.4 + row * 3.4, { r: 0.25, seg: 1 }));
    }
  }
  g.add(rbox(12, 0.6, 2.9, PALETTE.paper, 0, 2, 6.8, { r: 0.25, seg: 1 }));
  g.userData.top = 12;
  return g;
}

export function mouse() {
  const g = new THREE.Group();
  g.add(rbox(9, 4.4, 14, PALETTE.paper, 0, 2.2, 0, { r: 1.8, seg: 3 }));
  g.add(rbox(0.5, 0.4, 4.4, PALETTE.paperDeep, 0, 4.3, -1, { r: 0.15, seg: 1 }));
  g.add(glow(0.5, 0.4, 0.5, 0xe3b04b, 0, 4.4, 4.6));
  g.userData.top = 9;
  return g;
}

export function laptop() {
  const g = new THREE.Group();
  g.add(rbox(34, 1.8, 24, PALETTE.bodyLight, 0, 0.9, 0, { r: 0.8 }));
  g.add(rbox(28, 0.4, 12, PALETTE.bodyDark, 0, 1.9, 3, { r: 0.3 }));
  const lid = new THREE.Group();
  lid.position.set(0, 1.6, -11.6);
  lid.rotation.x = -0.26;
  lid.add(rbox(34, 21, 1.2, PALETTE.body, 0, 10.5, 0, { r: 0.7 }));
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(30, 17.4),
    new THREE.MeshBasicMaterial({ color: PALETTE.screenOff })
  );
  face.position.set(0, 10.8, 0.66);
  face.name = 'screenFace';
  face.userData.noToon = true;
  lid.add(face);
  g.add(lid);
  g.userData.top = 28;
  g.userData.screenFace = face;
  return g;
}

export function consoleBox() {
  const g = new THREE.Group();
  g.add(rbox(30, 9, 30, PALETTE.body, 0, 4.5, 0, { r: 1.2 }));
  g.add(rbox(26, 1.2, 26, PALETTE.bodyLight, 0, 9.4, 0, { r: 0.5 }));
  g.add(cyl(8, 0.5, PALETTE.bodyDark, 0, 10, 0, 24));
  g.add(glow(8, 0.5, 0.8, 0x6fd0ff, 0, 4.5, 15.2));
  g.userData.top = 20;
  return g;
}

// ---------------------------------------------------------------- 认识电脑

export function cardTile(color, glyph, label) {
  const g = new THREE.Group();
  g.add(rbox(13, 9.4, 1.4, color, 0, 0, 0, { r: 0.8 }));
  const icon = textSprite(glyph, { bg: 'rgba(0,0,0,0)', color: '#243036', border: 'rgba(0,0,0,0)', scale: 0.62, font: 'bold 52px system-ui, sans-serif', pad: 8 });
  icon.position.set(0, 2, 1.1);
  g.add(icon);
  const name = textSprite(label, { bg: 'rgba(246,240,226,0.92)', color: '#243036', scale: 0.34, pad: 18 });
  name.position.set(0, -3.2, 1.1);
  g.add(name);
  return g;
}

export function bin(label, color = PALETTE.paperDeep) {
  const g = new THREE.Group();
  g.add(rbox(19, 1.2, 17, color, 0, 0.6, 0, { r: 0.4 }));
  g.add(rbox(19, 13, 1.2, color, 0, 7, -8, { r: 0.4 }));
  g.add(rbox(19, 13, 1.2, color, 0, 7, 8, { r: 0.4 }));
  g.add(rbox(1.2, 13, 17, color, -9, 7, 0, { r: 0.4 }));
  g.add(rbox(1.2, 13, 17, color, 9, 7, 0, { r: 0.4 }));
  const tag = textSprite(label, { bg: 'rgba(246,240,226,0.96)', color: '#243036', scale: 0.4 });
  tag.position.set(0, 17.5, 0);
  g.add(tag);
  g.userData.top = 20;
  return g;
}

// ---------------------------------------------------------------- 连线

export function cableSpool(color, label) {
  const g = new THREE.Group();
  const spool = new THREE.Group();
  spool.add(torus(6, 1.9, color, 0, 0, 0, { roughness: 0.7 }));
  spool.add(cyl(4.4, 2.4, PALETTE.bodyDark, 0, 0, 0, 20));
  spool.rotation.x = Math.PI / 2;
  g.add(spool);
  const tag = textSprite(label, { scale: 0.4 });
  tag.position.set(0, 9, 0);
  g.add(tag);
  g.userData.top = 12;
  return g;
}

export function portBlock(label, color = PALETTE.boardDeep) {
  const g = new THREE.Group();
  g.add(rbox(6.4, 3.6, 1.2, color, 0, 0, 0, { r: 0.3 }));
  g.add(glow(4.2, 1.2, 0.4, 0x6fd0ff, 0, 0, 0.8));
  const tag = textSprite(label, { scale: 0.3, pad: 16 });
  tag.position.set(0, 3.6, 0.4);
  g.add(tag);
  g.userData.top = 6;
  return g;
}

export function cableTube(points, color, radius = 0.42) {
  const curve = new THREE.CatmullRomCurve3(points);
  const geometry = new THREE.TubeGeometry(curve, 36, radius, 8, false);
  const mesh = new THREE.Mesh(geometry, std(color, { roughness: 0.6 }));
  mesh.userData.noOutline = true;
  mesh.userData.noToon = false;
  return mesh;
}

// ---------------------------------------------------------------- 保养

export function cloth() {
  const g = new THREE.Group();
  const colors = [0x9fd7c8, 0x86c6b7, 0xb4e1d3];
  for (let i = 0; i < 3; i += 1) {
    g.add(rbox(12 - i * 0.8, 1.1, 12 - i * 0.8, colors[i], 0, 0.6 + i * 1.05, 0, { r: 0.4, seg: 2 }));
  }
  g.userData.top = 5;
  return g;
}

export function sprayBottle() {
  const g = new THREE.Group();
  g.add(cyl(3.6, 10, PALETTE.sky, 0, 5, 0, 20));
  g.add(cyl(1.4, 3, PALETTE.paper, 0, 11.4, 0, 16));
  g.add(rbox(2.2, 1.2, 4.2, PALETTE.paperDeep, 0, 12.6, 1.4, { r: 0.4 }));
  g.userData.top = 14;
  return g;
}

export function paperStack() {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i += 1) {
    g.add(rbox(11, 0.5, 11, 0xf7f3e8, 0, 0.3 + i * 0.5, 0, { r: 0.15, seg: 1 }));
  }
  g.userData.top = 4;
  return g;
}

export function corrosiveBottle() {
  const g = new THREE.Group();
  g.add(cyl(3.4, 11, PALETTE.red, 0, 5.5, 0, 18));
  g.add(cyl(1.6, 2, PALETTE.paper, 0, 12, 0, 14));
  g.add(glow(3.6, 3.6, 0.4, 0xffb347, 0, 6, 3.6));
  g.userData.top = 14;
  return g;
}

export function powerButton() {
  const g = new THREE.Group();
  g.add(rbox(9, 9, 2, PALETTE.body, 0, 4.5, 0, { r: 1 }));
  g.add(glow(3.2, 3.2, 1, 0x6fd0ff, 0, 4.5, 1.2));
  g.userData.top = 10;
  return g;
}

export function plug() {
  const g = new THREE.Group();
  g.add(rbox(8, 6, 4, PALETTE.paperDeep, 0, 3, 0, { r: 0.8 }));
  g.add(box(1, 1.4, 3, PALETTE.copper, -2.2, 6.6, 0));
  g.add(box(1, 1.4, 3, PALETTE.copper, 2.2, 6.6, 0));
  g.add(cyl(0.5, 8, PALETTE.ink, 0, -4, 0, 10));
  g.userData.top = 9;
  return g;
}

export function stain(kind = 'dirty') {
  const color = { dirty: 0x5b6a5f, mark: 0xb0614f, water: 0x7fa8c9, hazard: 0xa8433c }[kind] ?? 0x5b6a5f;
  const mesh = new THREE.Mesh(
    new THREE.CircleGeometry(2.4, 20),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.55, depthWrite: false })
  );
  mesh.userData.noToon = true;
  return mesh;
}

// ---------------------------------------------------------------- 装机

export function motherboard() {
  const g = new THREE.Group();
  g.add(rbox(46, 54, 1.6, PALETTE.board, 0, 27, 0, { r: 0.4 }));
  // 插座 + CPU 空缺 + 扣具
  g.add(rbox(13, 13, 1.4, PALETTE.boardDeep, -8, 36, 1.1, { r: 0.4 }));
  g.add(rbox(15, 15, 0.6, PALETTE.chip, -8, 36, 1.6, { r: 0.3 }));
  // 四条内存槽
  for (let i = 0; i < 4; i += 1) {
    g.add(rbox(2.2, 26, 1.2, PALETTE.boardDeep, 4 + i * 3.4, 32, 1.2, { r: 0.2 }));
  }
  // PCIe 显卡槽
  g.add(rbox(30, 2.6, 2, PALETTE.bodyDark, 0, 16, 1.4, { r: 0.2 }));
  // 芯片组、供电、接口
  g.add(rbox(9, 9, 0.8, PALETTE.chip, 14, 6, 1.2, { r: 0.4 }));
  for (let i = 0; i < 3; i += 1) g.add(cyl(1.6, 2.2, PALETTE.bodyLight, -18 + i * 4.4, 50, 1.4, 12));
  g.add(rbox(8, 4, 2, PALETTE.bodyDark, 18, 50, 1.2, { r: 0.3 }));
  g.userData.top = 56;
  return g;
}

export function cpuChip() {
  const g = new THREE.Group();
  g.add(rbox(11, 1.4, 11, PALETTE.boardDeep, 0, 0.7, 0, { r: 0.2 }));
  g.add(rbox(8.4, 1, 8.4, PALETTE.chip, 0, 1.8, 0, { r: 0.2 }));
  g.add(glow(8, 0.3, 8, 0xd9e8ef, 0, 2.4, 0));
  g.userData.top = 4;
  return g;
}

export function ramStick() {
  const g = new THREE.Group();
  g.add(rbox(33, 4.4, 1.4, PALETTE.teal, 0, 2.4, 0, { r: 0.3 }));
  g.add(rbox(30, 2.4, 1.8, PALETTE.gold, 0, 2.4, 0, { r: 0.2 }));
  g.add(glow(31, 0.5, 0.4, 0x9fe0cb, 0, 4.8, 0.8));
  g.userData.top = 6;
  return g;
}

export function gpuCard() {
  const g = new THREE.Group();
  g.add(rbox(37, 13, 4, PALETTE.body, 0, 6.5, 0, { r: 0.6 }));
  g.add(rbox(37, 2, 7.2, PALETTE.bodyDark, 0, 1, 0.6, { r: 0.4 }));
  for (let i = 0; i < 3; i += 1) {
    g.add(cyl(4.3, 1, PALETTE.bodyLight, -11 + i * 11, 6.4, 3.2, 20));
    g.add(glow(1.6, 1.6, 0.2, 0x6fd0ff, -11 + i * 11, 6.4, 4.2));
  }
  g.userData.top = 14;
  return g;
}

export function partTray() {
  const g = new THREE.Group();
  g.add(rbox(74, 1.6, 20, PALETTE.wood, 0, 0.8, 0, { r: 0.6 }));
  g.add(rbox(70, 0.5, 16, PALETTE.woodDeep, 0, 1.7, 0, { r: 0.3 }));
  return g;
}

// ---------------------------------------------------------------- 课程大厅

export function lantern(color = 0xe3b04b) {
  const g = new THREE.Group();
  g.add(cyl(0.45, 10, PALETTE.bodyDark, 0, 5, 0, 8));
  g.add(rbox(5, 7, 5, PALETTE.paperDeep, 0, 12, 0, { r: 1.2 }));
  g.add(glow(3, 4.6, 3, color, 0, 12, 0));
  g.add(rbox(6, 0.8, 6, PALETTE.goldDeep, 0, 16, 0, { r: 0.3 }));
  g.userData.top = 18;
  return g;
}

export function pillar(height = 60) {
  const g = new THREE.Group();
  g.add(rbox(10, height, 10, PALETTE.paperDeep, 0, height / 2, 0, { r: 0.8 }));
  g.add(rbox(14, 2.4, 14, PALETTE.goldDeep, 0, 1.2, 0, { r: 0.4 }));
  g.add(rbox(14, 2.4, 14, PALETTE.goldDeep, 0, height - 1.2, 0, { r: 0.4 }));
  return g;
}

export function banner(text, color = PALETTE.tealDeep) {
  const g = new THREE.Group();
  g.add(rbox(34, 40, 1.2, color, 0, 22, 0, { r: 0.4 }));
  g.add(rbox(30, 0.8, 1.4, PALETTE.gold, 0, 40.6, 0, { r: 0.2 }));
  const tag = textSprite(text, { bg: 'rgba(0,0,0,0)', color: '#fff6df', border: 'rgba(0,0,0,0)', scale: 1.35, pad: 10 });
  tag.position.set(0, 23, 0.9);
  g.add(tag);
  g.add(rbox(36, 1.4, 2, PALETTE.gold, 0, 43, 0, { r: 0.4 }));
  return g;
}

export function questMarker(color = PALETTE.gold) {
  const g = new THREE.Group();
  const diamond = new THREE.Mesh(new THREE.OctahedronGeometry(2.2, 0), new THREE.MeshBasicMaterial({ color }));
  diamond.userData.noToon = true;
  diamond.userData.noOutline = true;
  g.add(diamond);
  const halo = new THREE.Mesh(
    new THREE.TorusGeometry(3.4, 0.28, 8, 28),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.7 })
  );
  halo.rotation.x = Math.PI / 2;
  halo.userData.noToon = true;
  g.add(halo);
  g.userData.spin = true;
  return g;
}
