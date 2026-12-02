/**
 * Hardware Guild 的完整 3D 世界。
 *
 * 一条课程大厅串起四个工位（认识 / 连线 / 保养 / 装机），每个工位都是一整间
 * 3D 舞台：圆角低模道具、纸面房间、悬赏旗、灯笼、印刷网点的地面与天空。
 * 切换环节时相机沿缓动轨道飞过去；状态一变，3D 里的东西就动起来（飞入、弹标签、
 * 画线缆、擦亮分区、装进槽位），不是预录动画。
 *
 * 渲染：自定义 toon shader + 屏幕空间等宽描边 + UnrealBloom + 暗角/颗粒后处理。
 * 拾取：每个工位登记自己的热点，只有当前工位参与射线，点一下 = 一个动作。
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { GRADE_SHADER, SHARED, skyMaterial, floorMaterial } from './shaders.js';
import { celShade, highlight } from './toon.js';
import * as P from './props.js';

const P0 = P.PALETTE;
const STAGE_X = { intro: 0, connect: 210, care: 420, build: 630 };
const STAGE_RISE = 8;
const STAGE_ORDER = ['intro', 'connect', 'care', 'build'];

// 每个工位一个机位：比 hardware-course 的正交视角更有纵深，但仍然是「插画」构图
const PRESETS = {
  intro: { position: [-84, 150, 296], target: [0, 34, 10] },
  connect: { position: [-28, 120, 268], target: [0, 40, 8] },
  care: { position: [-40, 114, 258], target: [0, 36, 4] },
  build: { position: [-38, 122, 262], target: [0, 42, 8] }
};

const easeInOutCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

const _v = new THREE.Vector3();

function place(object, x, y, z) {
  object.position.set(x, y, z);
  return object;
}

function ring(inner, outer, color, opacity = 0.65) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(inner, outer, 40),
    new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: false })
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.userData.noToon = true;
  return mesh;
}

// ---------------------------------------------------------------- 认识电脑

function buildIntro(register) {
  const group = new THREE.Group();
  const refs = { devices: {}, tags: {}, slots: {}, cards: {}, bins: {}, tokens: {}, signs: {}, ringByDevice: {} };

  group.add(P.rbox(160, 3, 64, P0.wood, 0, -1.5, 8, { r: 0.7 }));
  group.add(P.rbox(160, 1.4, 64, P0.woodDeep, 0, -3.5, 8, { r: 0.5 }));
  group.add(P.contactShadow(170, 74, 0, 8, 0.9));
  group.add(P.rbox(132, 1.8, 24, P0.paperDeep, -4, 0.5, 48, { r: 0.7 }));
  group.add(P.rbox(132, 0.6, 24, P0.paper, -4, 1.5, 48, { r: 0.3 }));

  const traySpots = {
    host: [-62, 1.6, 48], monitor: [-34, 1.6, 48], keyboard: [-6, 1.6, 48], mouse: [20, 1.6, 48], laptop: [48, 1.6, 48]
  };
  const deskSpots = {
    monitor: [8, 0, -10], host: [-52, 0, -6], keyboard: [-6, 0, 18], mouse: [36, 0, 20]
  };
  refs.traySpots = traySpots;
  refs.deskSpots = deskSpots;

  for (const id of ['monitor', 'host', 'keyboard', 'mouse', 'laptop']) {
    const mesh = P[id === 'console' ? 'consoleBox' : id]();
    mesh.position.fromArray(traySpots[id]);
    group.add(mesh);
    register(mesh, { type: 'intro-pick', id }, '拿起' + P.DEVICE_NAMES[id]);
    refs.devices[id] = mesh;
    const tag = P.textSprite(P.DEVICE_NAMES[id], { scale: 0.62 });
    tag.visible = false;
    group.add(tag);
    refs.tags[id] = tag;
  }

  for (const [id, slot] of Object.entries(deskSpots)) {
    const mark = ring(id === 'monitor' ? 11 : 9, id === 'monitor' ? 13 : 11, P0.gold, 0.5);
    mark.position.set(slot[0], 0.12, slot[2]);
    mark.visible = false;
    group.add(mark);
    refs.slots[id] = mark;

    const pad = P.hitPad(30, 30, slot[0], 2.4, slot[2], -Math.PI / 2);
    group.add(pad);
    register(pad, { type: 'intro-place', slot: id }, '放到' + P.DEVICE_NAMES[id] + '位');
  }

  const signIds = ['monitor', 'host', 'keyboard', 'mouse'];
  signIds.forEach((id, i) => {
    const x = -63 + i * 42;
    const sign = P.textSprite(P.DEVICE_NAMES[id], { scale: 0.72, bg: 'rgba(233,245,236,0.96)', color: '#245a3b', border: '#9fc4ac' });
    sign.position.set(x, 58, -54.2);
    group.add(sign);
    refs.signs[id] = sign;
    const pad = P.hitPad(34, 14, x, 58, -53.4);
    group.add(pad);
    register(pad, { type: 'intro-label', label: id }, '贴标签：' + P.DEVICE_NAMES[id]);
  });

  const cardInfo = {
    cpu: ['CPU', 0xf2d7a1, '▣'],
    ram: ['内存', 0xcfe2ee, '▤'],
    gpu: ['显卡', 0xdfd2e8, '▦'],
    storage: ['硬盘', 0xdfe6cf, '▥']
  };
  group.add(P.rbox(20, 74, 2.4, P0.woodDeep, -96, 37, -10, { r: 0.6 }));
  for (let i = 0; i < 4; i += 1) group.add(P.rbox(16, 1.4, 5, P0.wood, -96, 9 + i * 15, -5, { r: 0.3 }));
  Object.entries(cardInfo).forEach(([id, [text, color, glyph]], i) => {
    const tile = P.cardTile(color, glyph, text);
    tile.position.set(-96, 16 + i * 15, -3 + (i % 2) * 3);
    group.add(tile);
    refs.cards[id] = tile;
    register(tile, { type: 'intro-pick-card', id }, text + '卡片');
  });

  const binInfo = { compute: '运算', memory: '暂存', graphics: '图形', longterm: '长期存储' };
  Object.entries(binInfo).forEach(([id, text], i) => {
    const bucket = P.bin(text);
    bucket.position.set(86 + (i % 2) * 26, 0, -8 + Math.floor(i / 2) * 26);
    group.add(bucket);
    refs.bins[id] = bucket;
    register(bucket, { type: 'intro-drop-card', bin: id }, text + '箱');
  });

  function update(v, instant, moveTo) {
    const intro = v.intro;
    for (const [id, mesh] of Object.entries(refs.devices)) {
      const placed = Object.values(intro.desk).includes(id);
      const spot = placed ? deskSpots[id] : traySpots[id];
      moveTo('intro-device-' + id, mesh, new THREE.Vector3(spot[0], spot[1], spot[2]), 0.55, instant);
      const tag = refs.tags[id];
      tag.visible = Boolean(intro.labels[id]);
      if (tag.visible) tag.position.set(mesh.position.x, mesh.position.y + (mesh.userData.top ?? 20) + 7, mesh.position.z);
      const picked = intro.picked === id;
      const targetScale = picked ? 1.12 : 1;
      mesh.scale.lerp(_v.set(targetScale, targetScale, targetScale), instant ? 1 : 0.18);
      const mark = refs.slots[id];
      if (mark) mark.visible = intro.picked === id;
    }

    for (const [id, tile] of Object.entries(refs.cards)) {
      const dropped = Boolean(intro.cards[id]);
      tile.visible = !dropped;
      if (dropped) {
        const binId = intro.cards[id];
        const tokenKey = id;
        if (!refs.tokens[tokenKey]) {
          const bucket = refs.bins[binId];
          const token = P.rbox(5, 5, 5, 0xf2d7a1, 0, 12, 0, { r: 0.8 });
          bucket.add(token);
          refs.tokens[tokenKey] = token;
        }
        const token = refs.tokens[tokenKey];
        const i = Object.keys(intro.cards).indexOf(id);
        moveTo('intro-token-' + id, token, new THREE.Vector3(-4 + i * 3.6, 12, -3 + (i % 2) * 5), 0.5, instant);
      }
      const picked = intro.pickedCard === id;
      const s = picked ? 1.14 : 1;
      tile.scale.lerp(_v.set(s, s, s), instant ? 1 : 0.18);
    }

    for (const [id, bucket] of Object.entries(refs.bins)) {
      const hot = Boolean(intro.pickedCard);
      const s = hot ? 1.05 : 1;
      bucket.scale.lerp(_v.set(s, s, s), instant ? 1 : 0.12);
    }
  }

  return { group, update, refs };
}

// ---------------------------------------------------------------- 虚拟连线

function buildConnect(register) {
  const group = new THREE.Group();
  const refs = { ports: {}, anchors: {}, spools: {}, cables: {}, markers: {}, sceneTag: null, devices: {} };

  group.add(P.rbox(200, 4, 70, P0.wood, 0, -2, 6, { r: 0.8 }));
  group.add(P.rbox(200, 1.4, 70, P0.woodDeep, 0, -4, 6, { r: 0.5 }));
  group.add(P.contactShadow(210, 80, 0, 6, 0.85));

  const monitor = P.monitor({ screenColor: 0xbcd8c4 });
  place(monitor, 12, 0, -10);
  group.add(monitor);
  refs.devices.monitor = monitor;

  const pc = P.host();
  place(pc, -62, 0, 18);
  group.add(pc);
  refs.devices.pc = pc;

  const consoleBox = P.consoleBox();
  place(consoleBox, 58, 0, 26);
  group.add(consoleBox);
  refs.devices.console = consoleBox;

  const addPort = (device, port, label, x, y, z, parent = group) => {
    const block = P.portBlock(label, device === 'monitor' ? P0.bodyDark : P0.boardDeep);
    block.position.set(x, y, z);
    parent.add(block);
    refs.ports[device] = refs.ports[device] ?? {};
    refs.ports[device][port] = block;
    refs.anchors[device] = refs.anchors[device] ?? {};
    refs.anchors[device][port] = new THREE.Vector3(x, y, z + 1.8);
    register(block, { type: 'connect-port', device, port }, label + ' 端口');
  };

  addPort('monitor', 'hdmi', 'HDMI', -2, 7, 1.2, monitor);
  addPort('monitor', 'dp', 'DP', 12, 7, 1.2, monitor);
  addPort('pc', 'hdmi', 'HDMI', -5, 9, 10.4, pc);
  addPort('pc', 'dp', 'DP', 5, 9, 10.4, pc);
  addPort('console', 'hdmi', 'HDMI', 0, 5, 14.4, consoleBox);
  // 设备会动：锚点跟着设备的当前位置走，取锚点时要加上父级位移
  refs.portParent = { monitor, pc, console: consoleBox };

  const shelf = P.rbox(24, 1.6, 56, P0.paperDeep, -100, 8, 4, { r: 0.6 });
  group.add(shelf);
  ['hdmi', 'dp'].forEach((id, i) => {
    const spool = P.cableSpool(id === 'hdmi' ? P0.teal : P0.blue, id.toUpperCase() + ' 线');
    place(spool, -100, 10, -12 + i * 24);
    group.add(spool);
    refs.spools[id] = spool;
    register(spool, { type: 'connect-cable', cable: id }, id.toUpperCase() + ' 线');
  });

  refs.sceneTags = {
    pc: P.textSprite('当前场景：电脑 → 显示器', { scale: 0.6, bg: 'rgba(27,42,51,0.9)', color: '#f4ead4', border: '#6f8b96' }),
    console: P.textSprite('当前场景：游戏主机 → 显示器', { scale: 0.6, bg: 'rgba(27,42,51,0.9)', color: '#f4ead4', border: '#6f8b96' })
  };
  for (const sprite of Object.values(refs.sceneTags)) {
    sprite.position.set(0, 78, -44);
    group.add(sprite);
  }
  refs.sceneTag = refs.sceneTags.pc;

  function anchorOf(device, port) {
    const parent = refs.portParent[device];
    const base = refs.anchors[device]?.[port];
    if (!parent || !base) return null;
    return base.clone().add(parent.position);
  }
  refs.anchorOf = anchorOf;

  function update(v, instant, moveTo) {
    const connect = v.connect;
    const scene = connect.scene;
    for (const [id, sprite] of Object.entries(refs.sceneTags)) sprite.visible = id === scene;
    const spoolTarget = (id) => (connect.cable === id ? new THREE.Vector3(-100, 16, -12 + (id === 'dp' ? 1 : 0) * 24) : new THREE.Vector3(-100, 10, -12 + (id === 'dp' ? 1 : 0) * 24));
    for (const id of ['hdmi', 'dp']) {
      moveTo('connect-spool-' + id, refs.spools[id], spoolTarget(id), 0.35, instant);
      const s = connect.cable === id ? 1.12 : 1;
      refs.spools[id].scale.lerp(_v.set(s, s, s), instant ? 1 : 0.16);
    }

    const wanted = new Set();
    for (const link of connect.links) {
      const a = anchorOf(link.from.device, link.from.port);
      const b = anchorOf(link.to.device, link.to.port);
      if (!a || !b) continue;
      const key = [link.cable, link.from.device, link.from.port, link.to.device, link.to.port].join(':');
      wanted.add(key);
      if (!refs.cables[key]) {
        const mid = a.clone().add(b).multiplyScalar(0.5);
        mid.y -= 8;
        mid.z += 18;
        const tube = P.cableTube([a, mid, b], link.cable === 'hdmi' ? P0.teal : P0.blue);
        group.add(tube);
        refs.cables[key] = tube;
      }
    }
    for (const [key, tube] of Object.entries(refs.cables)) {
      if (wanted.has(key)) continue;
      group.remove(tube);
      tube.geometry.dispose();
      delete refs.cables[key];
    }

    // 当前场景标签 + 设备高亮
    const activeDevices = scene === 'pc' ? ['pc', 'monitor'] : ['console', 'monitor'];
    for (const [id, device] of Object.entries(refs.devices)) {
      const s = activeDevices.includes(id) ? 1 : 0.94;
      device.scale.lerp(_v.set(s, s, s), instant ? 1 : 0.12);
    }
  }

  return { group, update, refs };
}

// ---------------------------------------------------------------- 保养判断

function buildCare(register) {
  const group = new THREE.Group();
  const refs = { zones: {}, stains: {}, tools: {}, power: null, plug: null, socket: null, strength: {}, strengthTag: {}, shelf: null, screenFace: null, glints: {} };

  group.add(P.rbox(190, 4, 76, P0.wood, 0, -2, 8, { r: 0.8 }));
  group.add(P.rbox(190, 1.4, 76, P0.woodDeep, 0, -4, 8, { r: 0.5 }));
  group.add(P.contactShadow(200, 86, 0, 8, 0.85));

  const monitor = P.monitor({ screenColor: 0x2d343a });
  place(monitor, -26, 0, -8);
  group.add(monitor);
  refs.screenFace = monitor.userData.screenFace;

  const zoneY = { top: 27.4, mid: 21.6, bottom: 15.8 };
  for (const [id, y] of Object.entries(zoneY)) {
    const material = new THREE.MeshBasicMaterial({ color: 0x39443d, transparent: true, opacity: 0.55 });
    const zone = new THREE.Mesh(new THREE.PlaneGeometry(30.5, 5.4), material);
    zone.position.set(0, y, 1.3);
    zone.userData.noToon = true;
    monitor.add(zone);
    refs.zones[id] = zone;
    const pad = P.hitPad(34, 7.4, 0, y, 2.4);
    monitor.add(pad);
    register(pad, { type: 'care-wipe', zone: id }, '擦' + ({ top: '上区', mid: '中区', bottom: '下区' }[id]));

    const stain = new THREE.Group();
    for (let i = 0; i < 3; i += 1) {
      const spot = P.stain('dirty');
      spot.position.set(-9 + i * 8, 0, 0.1);
      spot.scale.setScalar(0.7 + (i % 2) * 0.5);
      stain.add(spot);
    }
    stain.position.set(0, y, 1.36);
    monitor.add(stain);
    refs.stains[id] = stain;

    const glint = new THREE.Mesh(
      new THREE.PlaneGeometry(30, 5),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0, depthWrite: false })
    );
    glint.position.set(0, y, 1.5);
    monitor.add(glint);
    refs.glints[id] = glint;
  }

  const powerBase = P.rbox(14, 12, 10, P0.bodyDark, -72, 6, 24, { r: 0.8 });
  group.add(powerBase);
  const power = P.powerButton();
  place(power, -72, 12, 24);
  group.add(power);
  refs.power = power;
  register(power, { type: 'care-power' }, '电源键');

  // 插座做成一节地上的插线板，插头状态一眼能看出来
  const socket = P.rbox(20, 8, 12, P0.bodyDark, 66, 4, 28, { r: 0.7 });
  group.add(socket);
  group.add(P.rbox(5, 2, 3, P0.copper, 62, 8.6, 28, { r: 0.3 }));
  group.add(P.rbox(5, 2, 3, P0.copper, 70, 8.6, 28, { r: 0.3 }));
  refs.socket = socket;
  const plug = P.plug();
  place(plug, 66, 10, 24);
  group.add(plug);
  refs.plug = plug;
  register(plug, { type: 'care-unplug' }, '插头');

  const shelf = P.rbox(70, 2, 30, P0.paperDeep, 30, 12, -30, { r: 0.6 });
  group.add(shelf);
  group.add(P.rbox(3, 12, 3, P0.woodDeep, 0, 6, -38, { r: 0.3 }));
  group.add(P.rbox(3, 12, 3, P0.woodDeep, 60, 6, -38, { r: 0.3 }));
  refs.shelf = shelf;
  const toolBuilders = {
    microfiber: P.cloth,
    spray: P.sprayBottle,
    paper: P.paperStack,
    corrosive: P.corrosiveBottle
  };
  const toolNames = { microfiber: '超细纤维布', spray: '清洁喷雾', paper: '纸巾', corrosive: '腐蚀性清洁剂' };
  Object.entries(toolBuilders).forEach(([id, build], i) => {
    const tool = build();
    place(tool, 6 + i * 16, 13, -30);
    group.add(tool);
    refs.tools[id] = tool;
    register(tool, { type: 'care-tool', tool: id }, toolNames[id]);
  });
  const stowPad = P.hitPad(74, 34, 30, 18, -30);
  group.add(stowPad);
  register(stowPad, { type: 'care-stow' }, '收起工具');

  [['light', '轻擦', -2], ['heavy', '重压', 20]].forEach(([id, text, x]) => {
    const base = P.rbox(18, 5, 14, P0.body, x, 2.5, 40, { r: 0.7 });
    group.add(base);
    const pad = new THREE.Mesh(
      new THREE.BoxGeometry(14, 2.2, 10),
      new THREE.MeshBasicMaterial({ color: 0xf4ead4 })
    );
    pad.position.set(x, 5.6, 40);
    pad.userData.noToon = true;
    group.add(pad);
    const tag = P.textSprite(text, { scale: 0.42 });
    tag.position.set(x, 11, 40);
    group.add(tag);
    refs.strength[id] = pad;
    refs.strengthTag[id] = tag;
    register(pad, { type: 'care-strength', strength: id }, '力度：' + text);
  });

  function update(v, instant, moveTo) {
    const care = v.care;
    const zoneColor = { dirty: 0x39443d, clean: 0xd7ecdd, mark: 0xc8796a, water: 0x7fa8c9, hazard: 0xa8433c };
    for (const [id, zone] of Object.entries(refs.zones)) {
      const state = care.zones[id];
      zone.material.color.setHex(zoneColor[state] ?? 0x39443d);
      zone.material.opacity = state === 'clean' ? 0.12 : 0.55;
      refs.stains[id].visible = state !== 'clean';
      refs.stains[id].children.forEach((spot) => spot.material.color.setHex(zoneColor[state] ?? 0x39443d));
      const glint = refs.glints[id];
      const glow = state === 'clean' ? 0 : 0.18;
      glint.material.opacity += (glow - glint.material.opacity) * (instant ? 1 : 0.12);
    }

    refs.screenFace.material.color.setHex(care.powered ? 0xbcd8c4 : 0x242c32);
    refs.screenFace.userData.noToon = true;
    const led = refs.power.children.find((child) => child.userData.glow);
    if (led) led.material.color.setHex(care.powered ? 0x6fd0ff : 0x2a343a);

    moveTo('care-plug', refs.plug, care.plugged ? new THREE.Vector3(66, 10, 24) : new THREE.Vector3(84, 6, 40), 0.5, instant);

    for (const [id, tool] of Object.entries(refs.tools)) {
      const active = care.tool === id;
      const base = new THREE.Vector3(6 + Object.keys(refs.tools).indexOf(id) * 16, active ? 17 : 13, -30);
      moveTo('care-tool-' + id, tool, base, 0.35, instant);
      const s = active ? 1.12 : 1;
      tool.scale.lerp(_v.set(s, s, s), instant ? 1 : 0.16);
    }

    for (const id of ['light', 'heavy']) {
      const active = care.strength === id;
      const pad = refs.strength[id];
      pad.material.color.setHex(active ? (id === 'light' ? 0x4f8a5b : 0xc4553f) : 0xf4ead4);
      const s = active ? 1.08 : 1;
      pad.scale.lerp(_v.set(s, s, s), instant ? 1 : 0.16);
    }
  }

  return { group, update, refs };
}

// ---------------------------------------------------------------- 虚拟装机

function buildBuild(register) {
  const group = new THREE.Group();
  const boardPos = new THREE.Vector3(0, 4, -12);
  const refs = { board: null, parts: {}, slots: {}, rings: {}, tray: null, boardGlow: null };

  group.add(P.rbox(190, 4, 80, P0.wood, 0, -2, 6, { r: 0.8 }));
  group.add(P.rbox(190, 1.4, 80, P0.woodDeep, 0, -4, 6, { r: 0.5 }));
  group.add(P.contactShadow(200, 90, 0, 4, 0.85));

  group.add(P.rbox(74, 86, 4, P0.bodyDark, 0, 47, -18, { r: 0.8 }));
  const boardGlow = new THREE.Mesh(
    new THREE.PlaneGeometry(72, 82),
    new THREE.MeshBasicMaterial({ color: 0x2f6d5f, transparent: true, opacity: 0.1, depthWrite: false })
  );
  boardGlow.position.set(0, 47, -15.8);
  boardGlow.userData.noToon = true;
  group.add(boardGlow);
  refs.boardGlow = boardGlow;

  const board = P.motherboard();
  board.position.copy(boardPos);
  group.add(board);
  refs.board = board;

  const slotLocal = {
    cpu: new THREE.Vector3(-8, 37.6, 2.6),
    ram: new THREE.Vector3(9, 34, 2.8),
    gpu: new THREE.Vector3(0, 10.4, 3.4)
  };
  const slotName = { cpu: 'CPU 槽', ram: '内存槽', gpu: '显卡槽' };
  for (const [id, local] of Object.entries(slotLocal)) {
    const mark = ring(7, 8.6, P0.gold, 0.5);
    mark.rotation.x = 0;
    mark.position.copy(local);
    mark.visible = false;
    board.add(mark);
    refs.rings[id] = mark;
    const pad = P.hitPad(24, 24, local.x, local.y, local.z + 1.6);
    board.add(pad);
    refs.slots[id] = pad;
    register(pad, { type: 'build-place', slot: id }, slotName[id]);
  }

  const tray = P.partTray();
  tray.position.set(0, 0.5, 54);
  group.add(tray);
  refs.tray = tray;
  const traySpots = {
    cpu: new THREE.Vector3(-26, 2.4, 54),
    ram: new THREE.Vector3(0, 2.4, 54),
    gpu: new THREE.Vector3(28, 2.4, 54)
  };
  refs.traySpots = traySpots;

  const cpu = P.cpuChip();
  const ram = P.ramStick();
  ram.rotation.z = Math.PI / 2;
  ram.scale.setScalar(0.52);
  const gpu = P.gpuCard();
  gpu.scale.setScalar(0.8);

  refs.parts.cpu = cpu;
  refs.parts.ram = ram;
  refs.parts.gpu = gpu;
  for (const [id, part] of Object.entries(refs.parts)) {
    part.position.copy(traySpots[id]);
    group.add(part);
    register(part, (state) => (state.build.installed[id]
      ? { type: 'build-remove', part: id }
      : { type: 'build-select', part: id }), ({ cpu: 'CPU', ram: '内存', gpu: '显卡' }[id]));
  }

  function worldSlot(id) {
    return slotLocal[id].clone().add(boardPos);
  }

  function update(v, instant, moveTo) {
    const build = v.build;
    for (const [id, part] of Object.entries(refs.parts)) {
      const installed = Boolean(build.installed[id]);
      const target = installed ? worldSlot(id) : traySpots[id];
      moveTo('build-part-' + id, part, target, 0.55, instant);
      const selected = build.selected === id;
      const s = selected ? (id === 'ram' ? 0.58 : id === 'gpu' ? 0.88 : 1.14) : (id === 'ram' ? 0.52 : id === 'gpu' ? 0.8 : 1);
      part.scale.lerp(_v.set(s, s, s), instant ? 1 : 0.18);
    }
    for (const [id, mark] of Object.entries(refs.rings)) {
      mark.visible = build.selected === id;
    }
    const done = ['cpu', 'ram', 'gpu'].every((id) => build.installed[id]);
    refs.boardGlow.material.opacity = done ? 0.28 : 0.1;
    refs.boardGlow.material.color.setHex(done ? 0xe3b04b : 0x2f6d5f);
  }

  return { group, update, refs };
}

// ---------------------------------------------------------------- 世界

export function createWorld(canvas, options = {}) {
  const { post = true } = options;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.6));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.08;
  renderer.shadowMap.enabled = false;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(40, 1, 0.6, 2600);
  camera.position.fromArray(PRESETS.intro.position);

  const controls = new OrbitControls(camera, canvas);
  controls.target.fromArray(PRESETS.intro.target);
  controls.enableDamping = true;
  controls.dampingFactor = 0.075;
  controls.enablePan = false;
  controls.minDistance = 70;
  controls.maxDistance = 420;
  controls.minPolarAngle = 0.14;
  controls.maxPolarAngle = Math.PI * 0.48;
  controls.rotateSpeed = 0.55;
  controls.zoomSpeed = 0.75;
  controls.update();

  // 天空 + 地面（都是手写 shader）
  const sky = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 24), skyMaterial());
  sky.frustumCulled = false;
  scene.add(sky);

  const floor = new THREE.Mesh(new THREE.PlaneGeometry(2600, 1400), floorMaterial());
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(300, 0, 0);
  floor.userData.noToon = true;
  scene.add(floor);

  // 课程大厅：柱子与灯笼只放在舞台后方，避免挡在镜头和工位之间
  for (let i = 0; i < 8; i += 1) {
    const x = -90 + i * 150;
    const column = P.pillar(78);
    column.position.set(x, 0, -128);
    scene.add(column);
    const lamp = P.lantern(i % 2 ? 0xe3b04b : 0x8fd6c2);
    lamp.position.set(x, 48, -104);
    scene.add(lamp);
  }

  const stages = {};
  const shaderErrors = [];
  const hoverListeners = [];
  const tweens = new Map();
  const allStages = new THREE.Group();
  scene.add(allStages);

  let activeLesson = 'intro';
  let activeStage = null;
  let cameraGoal = null;
  let disposed = false;
  let width = 0;
  let height = 0;
  let lastTime = 0;
  let hovered = null;
  let pointer = { x: 0, y: 0 };
  let celebration = null;
  let markerTime = 0;

  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  function registerFor(stageId) {
    return (object, action, label) => {
      object.userData.hotspot = { action, label, stage: stageId };
      stageHotspots[stageId].push(object);
    };
  }

  const stageHotspots = { intro: [], connect: [], care: [], build: [] };

  function makeStage(id, builder) {
    const group = new THREE.Group();
    // 每个工位是一层抬高的讲台：整间屋子一起抬高，台下有台基和踏步
    group.position.set(STAGE_X[id], STAGE_RISE, 0);
    group.userData.stage = id;

    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(116, 120, STAGE_RISE - 1.4, 64),
      new THREE.MeshStandardMaterial({ color: 0x2a444e, roughness: 0.95, metalness: 0.03 })
    );
    plinth.position.y = -(STAGE_RISE - 1.4) / 2 - 1.4;
    group.add(plinth);
    group.add(P.rbox(126, 1.8, 16, 0x3a5a65, 0, -6.6, 102, { r: 0.5 }));
    group.add(P.rbox(126, 1.8, 10, 0x31505a, 0, -3.2, 112, { r: 0.5 }));

    // 每个工位一间「凹间」：后墙 + 两侧短墙 + 踢脚线 + 课徽
    group.add(P.rbox(220, 94, 3, 0xd9c4a1, 0, 47, -56, { r: 0.9 }));
    group.add(P.rbox(220, 5, 3.6, 0x8f6640, 0, 2.5, -55.8, { r: 0.4 }));
    group.add(P.rbox(3.2, 94, 34, 0xcdb894, -110, 47, -39, { r: 0.7 }));
    group.add(P.rbox(3.2, 94, 34, 0xcdb894, 110, 47, -39, { r: 0.7 }));
    group.add(P.rbox(220, 3, 36, 0x8f6640, 0, 92, -39, { r: 0.6 }));

    // 讲台地毯：把桌子和设备从地板上「托」起来
    group.add(P.rbox(186, 0.5, 104, 0x24424c, 0, 0.24, 8, { r: 1.2 }));
    group.add(P.rbox(170, 0.55, 88, 0x2c4f5a, 0, 0.3, 8, { r: 1.0 }));
    group.add(P.rbox(186, 0.12, 1.6, 0xe3b04b, 0, 0.42, 60, { r: 0.1 }));
    group.add(P.rbox(186, 0.12, 1.6, 0xe3b04b, 0, 0.42, -44, { r: 0.1 }));

    // 墙面：两排置物架 + 三幅图纸，避免一大片空白
    for (const x of [-78, 78]) {
      group.add(P.rbox(40, 1.6, 14, 0x8f6640, x, 36, -48, { r: 0.4 }));
      group.add(P.rbox(40, 0.6, 1.2, 0xe3b04b, x, 36, -41.2, { r: 0.2 }));
      for (let i = 0; i < 3; i += 1) {
        group.add(P.cyl(1.9, 4.4, [0x2f6d5f, 0xc4553f, 0x4a7fb5][i], x - 10 + i * 10, 39, -48, 14));
        group.add(P.rbox(3.2, 0.8, 3.2, 0x6f4a2f, x - 10 + i * 10, 41.4, -48, { r: 0.3 }));
      }
    }
    for (const [x, hue] of [[-72, 0x2f6d5f], [0, 0x4a7fb5], [72, 0x2f6d5f]]) {
      group.add(P.rbox(34, 24, 1.2, 0xe3b04b, x, 66, -54.2, { r: 0.5 }));
      group.add(P.rbox(28, 18, 1.4, hue, x, 66, -53.6, { r: 0.3 }));
      group.add(P.rbox(20, 1.2, 1.6, 0xf4ead4, x, 70, -52.8, { r: 0.2 }));
      group.add(P.rbox(14, 1.2, 1.6, 0xf4ead4, x - 2, 66, -52.8, { r: 0.2 }));
    }

    const emblem = new THREE.Group();
    emblem.add(P.cyl(11, 1.2, 0x2f6d5f, 0, 0, 0, 30));
    emblem.add(P.rbox(4, 16, 1.2, 0xe3b04b, 0, 0, 1, { r: 0.4 }));
    emblem.add(P.rbox(16, 4, 1.2, 0xe3b04b, 0, 0, 1, { r: 0.4 }));
    emblem.rotation.x = -Math.PI / 2;
    emblem.position.set(-88, 62, -54);
    group.add(emblem);

    for (const [x, color] of [[-72, 0x2f6d5f], [-58, 0xe3b04b], [58, 0xe3b04b], [72, 0x2f6d5f]]) {
      const pennant = P.rbox(8, 22, 0.8, color, x, 80, -54.2, { r: 0.3 });
      group.add(pennant);
    }

    const platform = new THREE.Mesh(
      new THREE.CylinderGeometry(112, 118, 2.4, 64),
      new THREE.MeshStandardMaterial({ color: 0x304b55, roughness: 0.9, metalness: 0.05 })
    );
    platform.position.y = -1.4;
    group.add(platform);
    const platformRing = ring(116, 121, 0xe3b04b, 0.45);
    platformRing.position.y = 0.06;
    group.add(platformRing);

    const built = builder(registerFor(id));
    group.add(built.group);

    const quest = { intro: '识器之眼', connect: '接线之手', care: '护屏之心', build: '装机之魂' }[id];
    const sign = P.banner(quest);
    sign.position.set(0, 52, -53.4);
    group.add(sign);

    allStages.add(group);

    const stage = { id, group, platform, platformRing, update: built.update, refs: built.refs, quest };
    stages[id] = stage;
    return stage;
  }

  makeStage('intro', buildIntro);
  makeStage('connect', buildConnect);
  makeStage('care', buildCare);
  makeStage('build', buildBuild);

  // 三渲二：整棵世界树换材质 + 描边（热区 / 天空 / 屏幕 / 粒子保持原样）
  const shadeInfo = celShade(scene, { steps: 3, thickness: 1.6, minRadius: 1.1 });

  // 后处理：泛光 + 暗角/颗粒 + 输出
  const composer = post ? new EffectComposer(renderer) : null;
  let gradePass = null;
  if (composer) {
    composer.addPass(new RenderPass(scene, camera));
    // 只让真正的发光件起晕：阈值 > 1（HDR 颜色），纸面与木纹不会整片泛白
    const bloom = new UnrealBloomPass(new THREE.Vector2(1024, 768), 0.42, 0.32, 1.0);
    composer.addPass(bloom);
    gradePass = new ShaderPass(GRADE_SHADER);
    composer.addPass(gradePass);
    composer.addPass(new OutputPass());
  }

  function resize() {
    const w = Math.max(1, Math.round(canvas.clientWidth || window.innerWidth));
    const h = Math.max(1, Math.round(canvas.clientHeight || window.innerHeight));
    if (w === width && h === height) return;
    width = w;
    height = h;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.6);
    renderer.setPixelRatio(dpr);
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    if (composer) composer.setSize(w, h);
    SHARED.uResolution.value.set(w * dpr, h * dpr);
    if (gradePass) gradePass.uniforms.uResolution.value.set(w * dpr, h * dpr);
  }

  function moveTo(key, object, target, duration = 0.5, instant = false) {
    if (!object) return;
    const current = tweens.get(key);
    if (current && current.target.distanceToSquared(target) < 0.0025) return;
    if (current) tweens.delete(key);
    if (instant || duration <= 0) {
      object.position.copy(target);
      return;
    }
    const tween = {
      object,
      from: object.position.clone(),
      target: target.clone(),
      t: 0,
      duration,
      ease: easeOutCubic
    };
    tweens.set(key, tween);
  }

  function stepTweens(dt) {
    for (const [key, tween] of tweens) {
      tween.t = Math.min(1, tween.t + dt / tween.duration);
      const e = tween.ease(tween.t);
      tween.object.position.lerpVectors(tween.from, tween.target, e);
      if (tween.t >= 1) tweens.delete(key);
    }
  }

  function focusLesson(id, instant = false) {
    const stage = stages[id];
    if (!stage) return;
    const changed = activeLesson !== id;
    activeLesson = id;
    activeStage = stage;
    for (const [key, item] of Object.entries(stages)) {
      // 一次只显示当前工位：四个凹间只隔 210 单位，全开会在镜头边缘互相穿帮
      item.group.visible = key === id;
      item.platformRing.material.color.setHex(key === id ? 0xffd479 : 0xe3b04b);
      item.platformRing.material.opacity = key === id ? 0.9 : 0.28;
    }
    const preset = PRESETS[id];
    if (!changed && !instant) return;
    // 机位是相对每个工位的局部坐标：加上工位在大厅里的 x 偏移
    const baseX = STAGE_X[id] ?? 0;
    cameraGoal = {
      from: camera.position.clone(),
      fromTarget: controls.target.clone(),
      to: new THREE.Vector3(preset.position[0] + baseX, preset.position[1], preset.position[2]),
      toTarget: new THREE.Vector3(preset.target[0] + baseX, preset.target[1], preset.target[2]),
      t: 0,
      duration: instant ? 0 : 1.15
    };
    controls.enabled = false;
    if (instant) {
      camera.position.copy(cameraGoal.to);
      controls.target.copy(cameraGoal.toTarget);
      controls.update();
      cameraGoal = null;
      controls.enabled = true;
    }
  }

  controls.addEventListener('start', () => { cameraGoal = null; controls.enabled = true; });

  function update(visual, opts = {}) {
    const instant = Boolean(opts.instant);
    if (stages[visual.lesson]) focusLesson(visual.lesson, instant);
    const stage = stages[visual.lesson];
    if (stage) stage.update(visual, instant, moveTo);
  }

  function rayHits(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    ndc.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    ndc.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    raycaster.setFromCamera(ndc, camera);
    const roots = stageHotspots[activeLesson] ?? [];
    const hits = raycaster.intersectObjects(roots, true);
    for (const hit of hits) {
      let node = hit.object;
      while (node) {
        if (node.userData?.hotspot) return { object: node, hotspot: node.userData.hotspot };
        node = node.parent;
      }
    }
    return null;
  }

  function highlightObject(object, on) {
    if (!object) return;
    const outlineOwner = object.userData.outlineMesh ? object : object.children.find((child) => child.userData.outlineMesh);
    highlight(outlineOwner, on);
  }

  function hitTest(clientX, clientY) {
    const hit = rayHits(clientX, clientY);
    return hit ? hit.hotspot : null;
  }

  /** 自检用：把当前工位第一个热点的包围盒中心投影到屏幕坐标 */
  function probeFirstHotspot() {
    const list = stageHotspots[activeLesson] ?? [];
    const object = list.find((item) => item.isMesh && !item.userData.hitPad) ?? list[0];
    if (!object) return null;
    const box = new THREE.Box3().setFromObject(object);
    const center = box.getCenter(new THREE.Vector3());
    center.project(camera);
    const rect = canvas.getBoundingClientRect();
    return {
      x: rect.left + (center.x * 0.5 + 0.5) * rect.width,
      y: rect.top + (-center.y * 0.5 + 0.5) * rect.height,
      label: object.userData.hotspot?.label ?? '',
      lesson: activeLesson
    };
  }

  function hover(clientX, clientY) {
    const hit = rayHits(clientX, clientY);
    const next = hit ? hit.object : null;
    if (next !== hovered) {
      highlightObject(hovered, false);
      highlightObject(next, true);
      hovered = next;
    }
    const label = hit ? hit.hotspot.label : null;
    hoverListeners.forEach((listener) => listener(label));
    return label;
  }

  function onHover(listener) { hoverListeners.push(listener); }

  function celebrate(reward = {}) {
    const count = 90;
    const positions = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);
    const velocities = [];
    const palette = [new THREE.Color(0xe3b04b), new THREE.Color(0x8fd6c2), new THREE.Color(0xf4ead4), new THREE.Color(0xc4553f)];
    for (let i = 0; i < count; i += 1) {
      positions[i * 3] = (Math.random() - 0.5) * 10;
      positions[i * 3 + 1] = 30 + Math.random() * 6;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 10;
      const color = palette[i % palette.length];
      colors[i * 3] = color.r; colors[i * 3 + 1] = color.g; colors[i * 3 + 2] = color.b;
      velocities.push(new THREE.Vector3((Math.random() - 0.5) * 46, 18 + Math.random() * 34, (Math.random() - 0.5) * 46));
    }
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    const material = new THREE.PointsMaterial({ size: 1.6, vertexColors: true, transparent: true, opacity: 1, depthWrite: false, blending: THREE.AdditiveBlending });
    const points = new THREE.Points(geometry, material);
    points.position.set(STAGE_X[activeLesson], 0, 10);
    points.userData.noToon = true;
    points.userData.noOutline = true;
    scene.add(points);
    celebration = { points, velocities, life: 1.5, max: 1.5 };
    void reward;
  }

  function stepCelebration(dt) {
    if (!celebration) return;
    celebration.life -= dt;
    const position = celebration.points.geometry.attributes.position;
    for (let i = 0; i < celebration.velocities.length; i += 1) {
      const velocity = celebration.velocities[i];
      velocity.y -= 60 * dt;
      position.array[i * 3] += velocity.x * dt;
      position.array[i * 3 + 1] += velocity.y * dt;
      position.array[i * 3 + 2] += velocity.z * dt;
    }
    position.needsUpdate = true;
    celebration.points.material.opacity = Math.max(0, celebration.life / celebration.max);
    if (celebration.life <= 0) {
      scene.remove(celebration.points);
      celebration.points.geometry.dispose();
      celebration.points.material.dispose();
      celebration = null;
    }
  }

  function renderOnce() {
    SHARED.uTime.value += 0.016;
    if (composer) composer.render();
    else renderer.render(scene, camera);
  }

  function frame(time) {
    if (disposed) return;
    const dt = Math.min(0.05, (time - lastTime) / 1000 || 0.016);
    lastTime = time;
    SHARED.uTime.value += dt;
    markerTime += dt;

    if (cameraGoal) {
      cameraGoal.t = Math.min(1, cameraGoal.t + dt / cameraGoal.duration);
      const e = easeInOutCubic(cameraGoal.t);
      camera.position.lerpVectors(cameraGoal.from, cameraGoal.to, e);
      controls.target.lerpVectors(cameraGoal.fromTarget, cameraGoal.toTarget, e);
      if (cameraGoal.t >= 1) {
        cameraGoal = null;
        controls.enabled = true;
      }
    }

    stepTweens(dt);
    stepCelebration(dt);
    controls.update();
    if (gradePass) gradePass.uniforms.uTime.value = SHARED.uTime.value;

    // 任务标记：轻微上下浮动 + 自转
    for (const stage of Object.values(stages)) {
      stage.group.traverse((node) => {
        if (node.userData?.spin) {
          node.rotation.y += dt * 0.8;
          node.position.y = node.userData.baseY ?? (node.userData.baseY = node.position.y);
        }
      });
    }
    void markerTime;

    if (composer) composer.render();
    else renderer.render(scene, camera);
    requestAnimationFrame(frame);
  }

  // 第一帧：拦截 console.error，把着色器编译错误留到界面上（无头环境看得到）
  const originalError = console.error;
  console.error = (...args) => {
    const text = args.map((arg) => String(arg)).join(' ');
    if (/Shader Error|WebGLProgram|GLSL/i.test(text)) shaderErrors.push(text.slice(0, 400));
    originalError.apply(console, args);
  };
  try {
    resize();
    if (composer) composer.render();
    else renderer.render(scene, camera);
  } catch (error) {
    shaderErrors.push(String(error && error.stack ? error.stack : error).slice(0, 400));
  } finally {
    console.error = originalError;
  }

  requestAnimationFrame((time) => { lastTime = time; frame(time); });

  const resizeObserver = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => resize()) : null;
  resizeObserver?.observe(canvas);
  window.addEventListener('resize', resize);

  return {
    scene,
    camera,
    renderer,
    composer,
    stages,
    shaderErrors,
    shadeInfo,
    setLesson: focusLesson,
    update,
    hitTest,
    probeFirstHotspot,
    hover,
    onHover,
    celebrate,
    resize,
    renderOnce,
    get activeLesson() { return activeLesson; },
    stats() {
      const size = new THREE.Vector2();
      renderer.getDrawingBufferSize(size);
      let visible = 0;
      scene.traverse((node) => { if (node.isMesh && node.visible) visible += 1; });
      return {
        buffer: [size.x, size.y],
        visible,
        calls: renderer.info.render.calls,
        triangles: renderer.info.render.triangles,
        outlines: shadeInfo.outlineCount,
        programs: renderer.info.programs?.length ?? 0,
        passes: composer ? composer.passes.length : 0,
        shaderErrors: shaderErrors.length
      };
    },
    dispose() {
      disposed = true;
      resizeObserver?.disconnect();
      window.removeEventListener('resize', resize);
      controls.dispose();
      renderer.dispose();
      if (composer) composer.dispose();
    }
  };
}

export { STAGE_X, STAGE_ORDER, PRESETS };
