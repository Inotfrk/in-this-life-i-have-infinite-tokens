/**
 * 三渲二 · 全屏 3D 剧场。
 *
 * 「整体都是三渲二」：四个环节各自是一整间房间，画布铺满整个工作区。
 * 桌面上的设备、零件盘、分类箱、端口、工具、屏幕分区、主板槽位都是 3D 物体，
 * 直接点它们就能操作（射线拾取）；DOM 只留 HUD、反馈与键盘/读屏用的操作面板。
 *
 * 视觉：卡通分段着色（toon.js）+ 反向外壳描边 + 正交相机（2D 视角）+ 纸面房间。
 */
import * as THREE from 'three';
import { celShade } from './toon.js';

const PALETTE = {
  paper: 0xf3ecdb,
  wall: 0xefe6d2,
  wallTop: 0xf9f3e4,
  desk: 0xdcb98a,
  deskEdge: 0xb9885a,
  ink: 0x2a2721,
  body: 0x3d434b,
  bodyLight: 0x565e68,
  screenOff: 0x2d343a,
  screenOn: 0xbcd8c4,
  key: 0xf3ecdc,
  keyDeep: 0xe0d6c2,
  accent: 0x2f6d4f,
  accent2: 0xc0763f,
  hdmi: 0x2f6d4f,
  dp: 0x3f6d9c,
  board: 0x2f5d45,
  boardSlot: 0x1e2c26,
  chip: 0x8a949d
};

const ZONE_COLORS = {
  dirty: 0x39443d,
  clean: 0xd7ecdd,
  mark: 0xc8796a,
  water: 0x7fa8c9,
  hazard: 0xa8433c
};

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0.04, ...extra });

function box(w, h, d, color, x = 0, y = 0, z = 0, extra = {}) {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), std(color, extra));
  mesh.position.set(x, y, z);
  return mesh;
}

function cyl(radius, height, color, x = 0, y = 0, z = 0, segments = 20) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, height, segments), std(color));
  mesh.position.set(x, y, z);
  return mesh;
}

function plane(w, h, color, x = 0, y = 0, z = 0) {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std(color, { side: THREE.DoubleSide }));
  mesh.position.set(x, y, z);
  return mesh;
}

function hitPad(w, h, x, y, z) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, h),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false })
  );
  mesh.position.set(x, y, z);
  return mesh;
}

function shadowTexture() {
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  const gradient = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
  gradient.addColorStop(0, 'rgba(60,50,34,0.42)');
  gradient.addColorStop(0.55, 'rgba(60,50,34,0.16)');
  gradient.addColorStop(1, 'rgba(60,50,34,0)');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, size, size);
  return new THREE.CanvasTexture(canvas);
}

function contactShadow(w, d, x = 0, z = 0, opacity = 1) {
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, d),
    new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, opacity, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.02, z);
  return mesh;
}

/** 面朝相机的文字贴纸：挂「主机」「放这里」「擦上区」这类标签 */
function tagSprite(text, { bg = '#fffaf0', color = '#2a2721', border = '#cdbf9f', scale = 1 } = {}) {
  const canvas = document.createElement('canvas');
  const probe = canvas.getContext('2d');
  const font = 'bold 44px "Noto Sans CJK SC", system-ui, sans-serif';
  probe.font = font;
  canvas.width = Math.max(96, Math.ceil(probe.measureText(text).width) + 44);
  canvas.height = 92;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  const r = 22;
  ctx.beginPath();
  ctx.moveTo(r, 3);
  ctx.arcTo(canvas.width - 3, 3, canvas.width - 3, 89, r);
  ctx.arcTo(canvas.width - 3, 89, 3, 89, r);
  ctx.arcTo(3, 89, 3, 3, r);
  ctx.arcTo(3, 3, canvas.width - 3, 3, r);
  ctx.fill();
  ctx.strokeStyle = border;
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.font = font;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, canvas.width / 2, 48);

  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 2;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, transparent: true, depthWrite: false }));
  sprite.scale.set((4.6 * canvas.width / canvas.height) * scale, 4.6 * scale, 1);
  return sprite;
}

// ---------------------------------------------------------------- 道具

const DEVICE_BUILDERS = {
  monitor() {
    const g = new THREE.Group();
    g.add(box(18, 1.2, 11, PALETTE.body, 0, 0.6, 0));
    g.add(box(2.6, 9, 2.6, PALETTE.bodyLight, 0, 5.4, 0));
    g.add(box(38, 24, 1.8, PALETTE.body, 0, 22, 0));
    const face = plane(34, 20, PALETTE.screenOff, 0, 22, 1);
    face.name = 'screenFace';
    face.userData.screenFace = true;
    g.add(face);
    g.userData.top = 46;
    return g;
  },
  host() {
    const g = new THREE.Group();
    g.add(box(20, 40, 22, PALETTE.body, 0, 20, 0));
    g.add(box(18, 36, 0.8, PALETTE.bodyLight, 0, 20, 11.2));
    g.add(box(1.6, 1.6, 0.6, PALETTE.accent, 7.6, 36, 11.6));
    for (let i = 0; i < 3; i += 1) g.add(box(13, 0.9, 0.4, PALETTE.ink, 0, 9 + i * 3.2, 11.7));
    g.userData.top = 46;
    return g;
  },
  keyboard() {
    const g = new THREE.Group();
    g.add(box(38, 1.6, 12, PALETTE.keyDeep, 0, 0.8, 0));
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 12; col += 1) {
        g.add(box(2.3, 0.5, 2.6, PALETTE.key, -16.5 + col * 3, 1.7, -3.4 + row * 3.4));
      }
    }
    g.userData.top = 16;
    return g;
  },
  mouse() {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(5.4, 20, 14), std(PALETTE.key));
    shell.scale.set(0.8, 0.44, 1.2);
    shell.position.y = 2.6;
    g.add(shell);
    g.add(box(1.2, 0.4, 3.6, PALETTE.keyDeep, 0, 5, -1));
    g.userData.top = 16;
    return g;
  },
  laptop() {
    const g = new THREE.Group();
    g.add(box(30, 1.4, 21, PALETTE.bodyLight, 0, 0.7, 0));
    const lid = box(30, 18, 1.2, PALETTE.body, 0, 10, -10);
    lid.rotation.x = -0.22;
    g.add(lid);
    const face = plane(27, 16, PALETTE.screenOff, 0, 10.3, -9.2);
    face.rotation.x = -0.22;
    g.add(face);
    g.userData.top = 30;
    return g;
  },
  console() {
    const g = new THREE.Group();
    g.add(box(28, 8, 28, PALETTE.body, 0, 4, 0));
    g.add(box(24, 1.2, 24, PALETTE.bodyLight, 0, 8.4, 0));
    g.add(box(6, 0.8, 0.6, PALETTE.accent2, 0, 4, 14.2));
    g.userData.top = 20;
    return g;
  }
};

const DEVICE_NAMES = { host: '主机', monitor: '显示器', keyboard: '键盘', mouse: '鼠标', laptop: '笔记本' };

function roomShell(group) {
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(360, 240), new THREE.MeshBasicMaterial({ color: PALETTE.wall }));
  wall.position.set(0, 60, -62);
  group.add(wall);
  const band = new THREE.Mesh(new THREE.PlaneGeometry(360, 120), new THREE.MeshBasicMaterial({ color: PALETTE.wallTop }));
  band.position.set(0, 150, -63);
  group.add(band);
  group.add(contactShadow(180, 96, 0, 6, 0.85));
  group.add(box(150, 3, 60, PALETTE.desk, 0, -1.5, 6));
  group.add(box(150, 1.2, 60, PALETTE.deskEdge, 0, -3.4, 6));
}

// ---------------------------------------------------------------- 房间

function buildIntroRoom(hotspot) {
  const group = new THREE.Group();
  roomShell(group);

  const spots = {
    monitor: new THREE.Vector3(8, 0, -8),
    host: new THREE.Vector3(-46, 0, -4),
    keyboard: new THREE.Vector3(-6, 0, 14),
    mouse: new THREE.Vector3(34, 0, 15)
  };
  const trayZ = 34;
  const traySpots = {
    host: new THREE.Vector3(-54, 0, trayZ),
    monitor: new THREE.Vector3(-32, 0, trayZ),
    keyboard: new THREE.Vector3(-10, 0, trayZ),
    mouse: new THREE.Vector3(10, 0, trayZ),
    laptop: new THREE.Vector3(30, 0, trayZ)
  };

  group.add(box(122, 1.6, 22, 0xe8dcc0, 0, 0.4, trayZ));
  group.add(box(122, 0.6, 22, 0xd6c8a8, 0, -0.4, trayZ));

  const devices = {};
  const tags = {};
  // 只摆桌面这一课用得到的五件（console 是连线课的道具，不进零件盘）
  for (const id of ['monitor', 'host', 'keyboard', 'mouse', 'laptop']) {
    const builder = DEVICE_BUILDERS[id];
    const mesh = builder();
    mesh.position.copy(traySpots[id]);
    group.add(mesh);
    devices[id] = mesh;
    hotspot(mesh, { type: 'intro-pick', id }, DEVICE_NAMES[id]);

    const tag = tagSprite(DEVICE_NAMES[id], { bg: '#e9f5ec', color: '#245a3b', border: '#9fc4ac', scale: 0.8 });
    tag.visible = false;
    group.add(tag);
    tags[id] = tag;
  }

  const marks = {};
  for (const [id, spot] of Object.entries(spots)) {
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(9, 11, 32),
      new THREE.MeshBasicMaterial({ color: 0xbfae8c, transparent: true, opacity: 0.5, side: THREE.DoubleSide })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.set(spot.x, 0.06, spot.z);
    group.add(ring);
    const hint = tagSprite('放这里', { bg: '#f7f0dd', color: '#8a7a5c', border: '#cdbf9f', scale: 0.55 });
    hint.position.set(spot.x, 4, spot.z);
    hint.visible = false;
    group.add(hint);
    ring.userData.hint = hint;
    marks[id] = ring;

    const pad = hitPad(26, 26, spot.x, 1.2, spot.z);
    pad.rotation.x = -Math.PI / 2;
    group.add(pad);
    hotspot(pad, { type: 'intro-place', slot: id }, '放到' + DEVICE_NAMES[id] + '位');
  }

  // 四个标签牌（墙上）
  const labelSigns = {};
  let index = 0;
  for (const id of ['monitor', 'host', 'keyboard', 'mouse']) {
    const sign = tagSprite(DEVICE_NAMES[id], { bg: '#e9f5ec', color: '#245a3b', border: '#9fc4ac', scale: 0.7 });
    sign.position.set(-56 + index * 34, 46, -46);
    sign.visible = false;
    group.add(sign);
    labelSigns[id] = sign;
    const pad = hitPad(28, 10, sign.position.x, sign.position.y, sign.position.z);
    pad.visible = false;
    group.add(pad);
    sign.userData.pad = pad;
    hotspot(pad, { type: 'intro-label', label: id }, '贴标签：' + DEVICE_NAMES[id]);
    index += 1;
  }

  // 部件卡（左侧竖排）+ 分类箱（右侧两列）
  const cardInfo = {
    cpu: ['CPU', 0xe8e2d2],
    ram: ['内存', 0xd9e6ee],
    gpu: ['显卡', 0xe4dbe8],
    storage: ['硬盘', 0xe7e8d6]
  };
  const binInfo = { compute: '运算', memory: '暂存', graphics: '图形', longterm: '长期' };

  const cards = {};
  let cardIndex = 0;
  for (const [id, [text, color]] of Object.entries(cardInfo)) {
    const tile = box(12, 8, 1.4, color, -70, 12 + cardIndex * 11, -20);
    group.add(tile);
    const label = tagSprite(text, { scale: 0.5 });
    label.position.set(-70, 12 + cardIndex * 11 + 7, -19);
    group.add(label);
    cards[id] = tile;
    hotspot(tile, { type: 'intro-pick-card', id }, text);
    cardIndex += 1;
  }

  const bins = {};
  let binIndex = 0;
  for (const [id, text] of Object.entries(binInfo)) {
    const x = 76 + (binIndex % 2) * 22;
    const y = 8 + Math.floor(binIndex / 2) * 20;
    const bucket = box(18, 16, 16, 0xe6dcc6, x, 8, -14 + (binIndex % 2) * 26);
    group.add(bucket);
    const label = tagSprite(text, { scale: 0.5 });
    label.position.set(x, 19, -14 + (binIndex % 2) * 26);
    group.add(label);
    bins[id] = bucket;
    hotspot(bucket, { type: 'intro-drop-card', bin: id }, text + '箱');
    void y;
    binIndex += 1;
  }

  return { group, devices, tags, marks, spots, labelSigns, cards, bins };
}

function buildConnectRoom(hotspot) {
  const group = new THREE.Group();
  roomShell(group);

  const monitor = DEVICE_BUILDERS.monitor();
  monitor.position.set(8, 0, -12);
  group.add(monitor);
  const face = monitor.getObjectByName('screenFace');
  if (face) face.material.color.set(PALETTE.screenOn);

  const pc = DEVICE_BUILDERS.host();
  pc.position.set(-54, 0, 8);
  group.add(pc);
  const consoleBox = DEVICE_BUILDERS.console();
  consoleBox.position.set(54, 0, 8);
  group.add(consoleBox);

  const portAnchor = {};
  const portMesh = {};
  const addPort = (device, port, label, x, y, z) => {
    const mesh = box(5.6, 3, 1, PALETTE.boardSlot, x, y, z);
    group.add(mesh);
    portMesh[device] = portMesh[device] ?? {};
    portMesh[device][port] = mesh;
    portAnchor[device] = portAnchor[device] ?? {};
    portAnchor[device][port] = new THREE.Vector3(x, y, z + 1.5);

    const pad = hitPad(11, 8, x, y, z + 1.8);
    group.add(pad);
    hotspot(pad, { type: 'connect-port', device, port }, label);

    const tag = tagSprite(label, { scale: 0.42 });
    tag.position.set(x, y + 5, z + 1.4);
    group.add(tag);
  };

  addPort('monitor', 'hdmi', 'HDMI', -8, 6, -13);
  addPort('monitor', 'dp', 'DP', 10, 6, -13);
  addPort('pc', 'hdmi', 'HDMI', -60, 8, 19);
  addPort('pc', 'dp', 'DP', -50, 8, 19);
  addPort('console', 'hdmi', 'HDMI', 48, 8, 22);

  // 线盒：两根线挂在左侧
  const cables = { hdmi: null, dp: null };
  [['hdmi', 0x2f6d4f], ['dp', 0x3f6d9c]].forEach(([id, color], i) => {
    const spool = cyl(6, 2.4, color, -66, 10 + i * 16, 12, 24);
    spool.rotation.x = Math.PI / 2;
    group.add(spool);
    const tag = tagSprite(id === 'hdmi' ? 'HDMI 线' : 'DP 线', { scale: 0.5 });
    tag.position.set(-66, 10 + i * 16 + 8, 12);
    group.add(tag);
    cables[id] = spool;
    hotspot(spool, { type: 'connect-cable', cable: id }, id.toUpperCase() + ' 线');
  });

  return { group, portAnchor, portMesh, cables: new THREE.Group(), monitor, pc, consoleBox, spools: cables };
}

function buildCareRoom(hotspot) {
  const group = new THREE.Group();
  roomShell(group);

  const monitor = DEVICE_BUILDERS.monitor();
  monitor.position.set(-20, 0, -10);
  group.add(monitor);

  const zones = {};
  for (const [id, y] of Object.entries({ top: 29, mid: 22, bottom: 15 })) {
    const zone = plane(33, 6, ZONE_COLORS.dirty, -20, y, 1.2);
    group.add(zone);
    zones[id] = zone;
    const pad = hitPad(35, 7, -20, y, 1.7);
    group.add(pad);
    hotspot(pad, { type: 'care-wipe', zone: id }, '擦' + ({ top: '上', mid: '中', bottom: '下' }[id]) + '区');
  }

  group.add(cyl(3.8, 1.4, PALETTE.bodyLight, 26, 1.2, 12, 26));
  const powerLed = cyl(1.3, 0.7, 0x6fbf8a, 26, 2.1, 12, 18);
  group.add(powerLed);
  const powerTag = tagSprite('电源', { scale: 0.5 });
  powerTag.position.set(26, 8, 12);
  group.add(powerTag);
  const powerPad = hitPad(11, 11, 26, 4, 13);
  group.add(powerPad);
  hotspot(powerPad, { type: 'care-power' }, '电源键');

  group.add(box(12, 16, 3, 0xe6dfcd, 50, 8, 14));
  const plug = box(7, 8, 2.6, PALETTE.body, 50, 8, 11.2);
  group.add(plug);
  const plugTag = tagSprite('插头', { scale: 0.5 });
  plugTag.position.set(50, 19, 13);
  group.add(plugTag);
  const plugPad = hitPad(14, 16, 50, 9, 13);
  group.add(plugPad);
  hotspot(plugPad, { type: 'care-unplug' }, '插头');

  const toolInfo = {
    microfiber: ['超细纤维布', 0x6f9f7f],
    spray: ['清洁喷雾', 0x7a9ac0],
    paper: ['纸巾', 0xece5d4],
    corrosive: ['腐蚀清洁剂', 0xb4552f]
  };
  const tools = {};
  group.add(box(104, 2, 18, 0xe6dcc6, -14, 1.4, 34));
  let index = 0;
  for (const [id, [text, color]] of Object.entries(toolInfo)) {
    const x = -60 + index * 30;
    const tool = box(11, 9, 11, color, x, 7, 34);
    group.add(tool);
    tools[id] = tool;
    const tag = tagSprite(text, { scale: 0.45 });
    tag.position.set(x, 15, 34);
    group.add(tag);
    hotspot(tool, { type: 'care-tool', tool: id }, text);
    index += 1;
  }

  const strengthTags = {};
  [['light', '轻擦'], ['heavy', '重压']].forEach(([id, text], i) => {
    const sign = tagSprite(text, {
      bg: id === 'light' ? '#e9f5ec' : '#fcefe8',
      color: id === 'light' ? '#245a3b' : '#8c3f22',
      border: '#cdbf9f',
      scale: 0.7
    });
    sign.position.set(58, 42 - i * 13, -44);
    group.add(sign);
    strengthTags[id] = sign;
    const pad = hitPad(28, 10, sign.position.x, sign.position.y, sign.position.z);
    group.add(pad);
    hotspot(pad, { type: 'care-strength', strength: id }, '力度：' + text);
  });

  const stow = tagSprite('收起工具', { bg: '#fff3d8', color: '#7a5a1f', border: '#dcc08a', scale: 0.62 });
  stow.position.set(-62, 42, -44);
  group.add(stow);
  const stowPad = hitPad(32, 10, stow.position.x, stow.position.y, stow.position.z);
  group.add(stowPad);
  hotspot(stowPad, { type: 'care-stow' }, '收起工具');

  const undo = tagSprite('撤销一步', { bg: '#f0eee6', color: '#4a463c', border: '#cdbf9f', scale: 0.58 });
  undo.position.set(-62, 30, -44);
  group.add(undo);
  const undoPad = hitPad(32, 10, undo.position.x, undo.position.y, undo.position.z);
  group.add(undoPad);
  hotspot(undoPad, { type: 'care-undo' }, '撤销一步');

  return { group, zones, powerLed, plug, tools, strengthTags };
}

function buildBuildRoom(hotspot) {
  const group = new THREE.Group();
  roomShell(group);

  group.add(box(88, 1.8, 54, PALETTE.board, 6, 1, 2));
  const slotLayout = {
    cpu: { x: -22, z: 0, w: 17, d: 17, label: 'CPU 槽' },
    ram: { x: 6, z: 0, w: 6, d: 26, label: '内存槽' },
    gpu: { x: 30, z: 12, w: 32, d: 9, label: '显卡槽' }
  };
  const slots = {};
  for (const [id, slot] of Object.entries(slotLayout)) {
    const mesh = box(slot.w, 1.2, slot.d, PALETTE.boardSlot, slot.x, 2.1, slot.z);
    group.add(mesh);
    slots[id] = mesh;
    hotspot(mesh, { type: 'build-place', slot: id }, slot.label);
    const tag = tagSprite(slot.label, { scale: 0.5 });
    tag.position.set(slot.x, 7, slot.z);
    group.add(tag);
    mesh.userData.tag = tag;
  }
  group.add(box(15, 2.4, 15, PALETTE.chip, 30, 2.8, -16));
  group.add(box(10, 1.6, 3, PALETTE.chip, -22, 2.6, -18));

  group.add(box(48, 1.4, 20, 0xe8dcc0, -58, 0.6, 30));
  const partInfo = {
    cpu: ['CPU', 0x8a949d],
    ram: ['内存', 0x2f6d4f],
    gpu: ['显卡', 0x565e68]
  };
  const parts = {};
  let index = 0;
  for (const [id, [text, color]] of Object.entries(partInfo)) {
    const x = -72 + index * 15;
    const mesh = box(10, 6, 10, color, x, 5, 30);
    group.add(mesh);
    parts[id] = mesh;
    const tag = tagSprite(text, { scale: 0.45 });
    tag.position.set(x, 12, 30);
    group.add(tag);
    mesh.userData.tag = tag;
    hotspot(mesh, { type: 'build-select', part: id }, text);
    index += 1;
  }

  return { group, slots, parts };
}

// ---------------------------------------------------------------- 场景

export function createDiorama(canvas) {
  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  } catch (error) {
    console.warn('[diorama] WebGL 不可用，退回纯 DOM 界面', error);
    error.dioramaStage = 'renderer';
    throw error;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.paper);

  const camera = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 2000);
  const cameraTarget = new THREE.Vector3(6, 22, 2);
  camera.position.set(12, 36, 320);
  camera.lookAt(cameraTarget);
  let viewHeight = 112;

  scene.add(new THREE.HemisphereLight(0xfff6e6, 0xd9cdb4, 1.4));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.1);
  key.position.set(-80, 140, 160);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc9dcf0, 0.9);
  rim.position.set(100, 70, -140);
  scene.add(rim);

  const hotspots = [];
  const hotspot = (object, action, label) => {
    object.userData.action = action;
    object.userData.hotLabel = label;
    hotspots.push(object);
    return object;
  };

  const rooms = {
    intro: buildIntroRoom(hotspot),
    connect: buildConnectRoom(hotspot),
    care: buildCareRoom(hotspot),
    build: buildBuildRoom(hotspot)
  };
  for (const room of Object.values(rooms)) {
    room.group.visible = false;
    scene.add(room.group);
  }
  rooms.connect.group.add(rooms.connect.cables);

  celShade(scene, { steps: 4, minRadius: 0.6, thickness: 0.028, outlineColor: PALETTE.ink });

  let current = null;
  const clock = new THREE.Clock();
  let frame = 0;
  let hovered = null;
  let onHoverChange = null;
  const raycaster = new THREE.Raycaster();
  const pointer = new THREE.Vector2();

  function resize() {
    const width = canvas.clientWidth || 1;
    const height = canvas.clientHeight || 1;
    renderer.setSize(width, height, false);
    const aspect = width / height;
    camera.left = (-viewHeight * aspect) / 2;
    camera.right = (viewHeight * aspect) / 2;
    camera.top = viewHeight / 2;
    camera.bottom = -viewHeight / 2;
    camera.updateProjectionMatrix();
  }

  const ease = (value, target, delta) => value + (target - value) * Math.min(1, delta * 10);

  function applyVisual(visual, delta) {
    for (const [id, room] of Object.entries(rooms)) room.group.visible = id === visual.lesson;
    let moving = false;

    if (visual.lesson === 'intro') {
      const room = rooms.intro;
      const { intro } = visual;
      for (const [id, device] of Object.entries(room.devices)) {
        const home = room.spots[id];
        const placed = home && intro.placed.includes(id);
        if (home) {
          const before = device.position.clone();
          if (placed) {
            device.position.x = ease(device.position.x, home.x, delta);
            device.position.z = ease(device.position.z, home.z, delta);
          }
          moving = moving || before.distanceTo(device.position) > 0.06;
        }
        device.userData.action = placed
          ? { type: 'intro-pick-label', device: id }
          : { type: 'intro-pick', id };
        device.scale.setScalar(intro.picked === id ? 1.06 : 1);
        const tag = room.tags[id];
        tag.visible = placed && Boolean(intro.labels[id]);
        tag.position.set(device.position.x, (device.userData.top ?? 30) + device.position.y + 8, device.position.z);
      }
      for (const [id, ring] of Object.entries(room.marks)) {
        ring.material.opacity = intro.placed.includes(id) ? 0.1 : 0.5;
        ring.userData.hint.visible = Boolean(intro.picked) && !intro.placed.includes(id);
      }
      for (const sign of Object.values(room.labelSigns)) {
        const active = Boolean(intro.pickedDevice);
        sign.visible = active;
        sign.userData.pad.visible = active;
      }
      for (const [id, card] of Object.entries(room.cards)) {
        card.scale.setScalar(intro.pickedCard === id ? 1.18 : 1);
      }
    }

    if (visual.lesson === 'connect') {
      const room = rooms.connect;
      for (const [device, ports] of Object.entries(room.portMesh)) {
        for (const [port, mesh] of Object.entries(ports)) {
          const link = visual.connect.links.find((item) => (item.from.device === device && item.from.port === port)
            || (item.to.device === device && item.to.port === port));
          mesh.material.color.set(link ? (link.cable === 'hdmi' ? PALETTE.hdmi : PALETTE.dp) : PALETTE.boardSlot);
        }
      }
      for (const [id, spool] of Object.entries(room.spools)) {
        spool.scale.setScalar(visual.connect.cable === id ? 1.15 : 1);
      }
      const signature = JSON.stringify(visual.connect.links);
      if (room.cableSignature !== signature) {
        room.cableSignature = signature;
        while (room.cables.children.length) {
          const child = room.cables.children.pop();
          child.geometry?.dispose();
        }
        for (const link of visual.connect.links) {
          const from = room.portAnchor[link.from.device]?.[link.from.port];
          const to = room.portAnchor[link.to.device]?.[link.to.port];
          if (!from || !to) continue;
          const mid = from.clone().add(to).multiplyScalar(0.5);
          mid.y -= 12;
          const curve = new THREE.CatmullRomCurve3([from.clone(), mid, to.clone()]);
          const tube = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 28, 1, 6, false),
            std(link.cable === 'hdmi' ? PALETTE.hdmi : PALETTE.dp)
          );
          room.cables.add(tube);
        }
      }
    }

    if (visual.lesson === 'care') {
      const room = rooms.care;
      for (const [id, zone] of Object.entries(room.zones)) {
        const status = visual.care.zones[id] ?? 'dirty';
        zone.material.color.set(ZONE_COLORS[status] ?? ZONE_COLORS.dirty);
      }
      room.powerLed.material.color.set(visual.care.powered ? 0x6fbf8a : 0x4a4f49);
      room.powerLed.material.emissive = new THREE.Color(visual.care.powered ? 0x2f7d4f : 0x000000);
      const plugTarget = visual.care.plugged ? 11.2 : 1;
      room.plug.position.z = ease(room.plug.position.z, plugTarget, delta);
      moving = moving || Math.abs(room.plug.position.z - plugTarget) > 0.1;
      for (const [id, tool] of Object.entries(room.tools)) {
        const selected = visual.care.tool === id;
        tool.position.y = ease(tool.position.y, selected ? 12 : 7, delta);
        tool.scale.setScalar(selected ? 1.12 : 1);
        moving = moving || Math.abs(tool.position.y - (selected ? 12 : 7)) > 0.1;
      }
      for (const [id, sign] of Object.entries(room.strengthTags)) {
        sign.scale.setScalar(visual.care.strength === id ? 1.15 : 0.9);
      }
    }

    if (visual.lesson === 'build') {
      const room = rooms.build;
      for (const [id, part] of Object.entries(room.parts)) {
        part.visible = !visual.build.installed[id];
        part.userData.tag.visible = !visual.build.installed[id];
        part.scale.setScalar(visual.build.selected === id ? 1.18 : 1);
      }
      for (const [id, slot] of Object.entries(room.slots)) {
        slot.material.color.set(visual.build.installed[id] ? 0x2c4a3a : PALETTE.boardSlot);
      }
    }

    return moving;
  }

  function render() {
    renderer.render(scene, camera);
  }

  function loop() {
    const delta = Math.min(clock.getDelta(), 0.05);
    const moving = current ? applyVisual(current, delta) : false;
    render();
    frame = moving ? requestAnimationFrame(loop) : 0;
  }

  function update(visual) {
    current = visual;
    resize();
    applyVisual(visual, 1);
    render();
    if (!frame) frame = requestAnimationFrame(loop);
  }

  function pickAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    pointer.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    pointer.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(pointer, camera);
    const hits = raycaster.intersectObjects(hotspots.filter((item) => item.visible !== false), true);
    for (const hit of hits) {
      let node = hit.object;
      while (node && !node.userData.action) node = node.parent;
      if (node?.userData?.action) return { action: node.userData.action, object: node };
    }
    return null;
  }

  function hover(clientX, clientY) {
    const found = pickAt(clientX, clientY);
    const next = found?.object ?? null;
    if (next === hovered) return Boolean(next);
    if (hovered) hovered.scale.multiplyScalar(1 / 1.06);
    hovered = next;
    if (hovered) hovered.scale.multiplyScalar(1.06);
    if (onHoverChange) onHoverChange(hovered?.userData?.hotLabel ?? null, Boolean(hovered));
    render();
    return Boolean(hovered);
  }

  /**
   * 屏幕坐标 → 交互元素
   * @returns {{action: object, label: string}|null}
   */
  function hitTest(clientX, clientY) {
    const found = pickAt(clientX, clientY);
    if (!found) return null;
    return { action: found.action, label: found.object.userData.hotLabel ?? '' };
  }

  function dispose() {
    if (frame) cancelAnimationFrame(frame);
    scene.traverse((node) => {
      if (!node.isMesh) return;
      node.geometry?.dispose();
    });
    renderer.dispose();
  }

  resize();
  return {
    scene, camera, renderer, resize, update, hitTest, hover, dispose,
    onHover(callback) { onHoverChange = callback; }
  };
}
