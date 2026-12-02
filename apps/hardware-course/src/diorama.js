/**
 * 三渲二 · 2D 视角的小剧场。
 *
 * 四个环节各有一间「房间」，用正交相机正面看过去（没有透视，像插画），
 * 材质走卡通分段着色 + 反向外壳描边（see toon.js），桌面和道具都是程序化几何。
 *
 * 只负责「画」：状态由 visualState(state) 映射进来，update() 改可见性、颜色和位置；
 * WebGL 不可用时 createDiorama 返回 null，界面退回纯 DOM 版本，不影响操作。
 */
import * as THREE from 'three';
import { celShade } from './toon.js';

const PALETTE = {
  paper: 0xf6f0e0,
  paperTop: 0xfcf8ee,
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

// ---------------------------------------------------------------- 小工具

const std = (color, extra = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.82, metalness: 0.04, ...extra });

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

/** 圆形渐变贴图：拿来做接地阴影 */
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
  const material = new THREE.MeshBasicMaterial({
    map: shadowTexture(), transparent: true, opacity, depthWrite: false
  });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, d), material);
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.set(x, 0.02, z);
  return mesh;
}

/** 文字标签贴纸（渲染成 canvas 贴图，不受字体环境影响） */
function tagPlane(text, color = '#245a3b', bg = '#e9f5ec') {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 96;
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = bg;
  const r = 26;
  ctx.beginPath();
  ctx.moveTo(r, 4);
  ctx.arcTo(252, 4, 252, 92, r);
  ctx.arcTo(252, 92, 4, 92, r);
  ctx.arcTo(4, 92, 4, 4, r);
  ctx.arcTo(4, 4, 252, 4, r);
  ctx.fill();
  ctx.fillStyle = color;
  ctx.font = 'bold 44px "Noto Sans CJK SC", system-ui, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, 128, 52);
  const texture = new THREE.CanvasTexture(canvas);
  texture.anisotropy = 2;
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(9, 3.4),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true, depthWrite: false })
  );
  return mesh;
}

// ---------------------------------------------------------------- 道具

const DEVICE_BUILDERS = {
  monitor() {
    const g = new THREE.Group();
    g.add(box(16, 1.2, 10, PALETTE.body, 0, 0.6, 0));
    g.add(box(2.4, 9, 2.4, PALETTE.bodyLight, 0, 5.4, 0));
    g.add(box(34, 22, 1.8, PALETTE.body, 0, 21, 0));
    const face = plane(31, 19, PALETTE.screenOff, 0, 21, 1);
    face.name = 'screenFace';
    face.userData.screenFace = true;
    g.add(face);
    g.userData.size = [34, 32];
    return g;
  },
  host() {
    const g = new THREE.Group();
    g.add(box(18, 36, 20, PALETTE.body, 0, 18, 0));
    g.add(box(16, 33, 0.8, PALETTE.bodyLight, 0, 18, 10.2));
    g.add(box(1.4, 1.4, 0.6, PALETTE.accent, 7, 33, 10.6));
    for (let i = 0; i < 3; i += 1) g.add(box(12, 0.8, 0.4, PALETTE.ink, 0, 8 + i * 3, 10.7));
    g.userData.size = [18, 36];
    return g;
  },
  keyboard() {
    const g = new THREE.Group();
    g.add(box(34, 1.6, 11, PALETTE.keyDeep, 0, 0.8, 0));
    for (let row = 0; row < 3; row += 1) {
      for (let col = 0; col < 12; col += 1) {
        g.add(box(2.2, 0.5, 2.4, PALETTE.key, -15 + col * 2.7, 1.7, -3 + row * 3));
      }
    }
    g.userData.size = [34, 14];
    return g;
  },
  mouse() {
    const g = new THREE.Group();
    const shell = new THREE.Mesh(new THREE.SphereGeometry(5, 18, 12), std(PALETTE.key));
    shell.scale.set(0.8, 0.42, 1.2);
    shell.position.y = 2.4;
    g.add(shell);
    g.add(box(1.2, 0.4, 3.4, PALETTE.keyDeep, 0, 4.6, -1));
    g.userData.size = [10, 12];
    return g;
  },
  laptop() {
    const g = new THREE.Group();
    g.add(box(28, 1.4, 20, PALETTE.bodyLight, 0, 0.7, 0));
    const lid = box(28, 17, 1.2, PALETTE.body, 0, 9.5, -9.4);
    lid.rotation.x = -0.22;
    g.add(lid);
    g.add(plane(25, 15, PALETTE.screenOff, 0, 9.8, -8.6)).rotation.x = -0.22;
    g.userData.size = [28, 22];
    return g;
  },
  console() {
    const g = new THREE.Group();
    g.add(box(26, 7, 26, PALETTE.body, 0, 3.5, 0));
    g.add(box(22, 1.2, 22, PALETTE.bodyLight, 0, 7.4, 0));
    g.add(box(6, 0.8, 0.6, PALETTE.accent2, 0, 3.6, 13.2));
    g.userData.size = [26, 8];
    return g;
  }
};

function buildIntroRoom() {
  const group = new THREE.Group();
  const desk = new THREE.Group();
  desk.add(box(120, 3, 56, PALETTE.desk, 0, -1.5, 8));
  desk.add(box(120, 1.2, 56, PALETTE.deskEdge, 0, -3.4, 8));
  desk.add(contactShadow(140, 74, 0, 8, 0.9));
  group.add(desk);

  const spots = {
    monitor: new THREE.Vector3(0, 0, -8),
    host: new THREE.Vector3(-40, 0, -2),
    keyboard: new THREE.Vector3(4, 0, 14),
    mouse: new THREE.Vector3(28, 0, 15)
  };
  const traySpots = {
    host: new THREE.Vector3(-46, 0, 30),
    monitor: new THREE.Vector3(-28, 0, 30),
    keyboard: new THREE.Vector3(-10, 0, 30),
    mouse: new THREE.Vector3(6, 0, 30),
    laptop: new THREE.Vector3(22, 0, 30)
  };

  const devices = {};
  const tags = {};
  for (const [id, builder] of Object.entries(DEVICE_BUILDERS)) {
    const mesh = builder();
    mesh.name = 'device-' + id;
    mesh.userData.from = id;
    const start = traySpots[id] ?? new THREE.Vector3(30, 0, 30);
    mesh.position.copy(start);
    mesh.userData.home = spots[id] ? spots[id].clone() : null;
    mesh.userData.tray = start.clone();
    group.add(mesh);
    devices[id] = mesh;

    const tag = tagPlane({ host: '主机', monitor: '显示器', keyboard: '键盘', mouse: '鼠标', laptop: '笔记本' }[id]);
    tag.position.set(start.x, (DEVICE_BUILDERS[id]().userData.size[1] ?? 20) + 8, start.z);
    tag.visible = false;
    group.add(tag);
    tags[id] = tag;
  }

  // 桌面上的四个位置标记
  const marks = {};
  for (const [id, spot] of Object.entries(spots)) {
    const mark = new THREE.Mesh(
      new THREE.RingGeometry(7, 8.4, 28),
      new THREE.MeshBasicMaterial({ color: 0xb9a98a, transparent: true, opacity: 0.55, side: THREE.DoubleSide })
    );
    mark.rotation.x = -Math.PI / 2;
    mark.position.set(spot.x, 0.05, spot.z);
    group.add(mark);
    marks[id] = mark;
  }

  return { group, devices, tags, marks, spots };
}

function buildConnectRoom() {
  const group = new THREE.Group();
  group.add(contactShadow(140, 90, 0, 4, 0.85));
  group.add(box(130, 2.4, 66, PALETTE.desk, 0, -1.2, 6));
  group.add(box(130, 1, 66, PALETTE.deskEdge, 0, -2.9, 6));

  const monitor = DEVICE_BUILDERS.monitor();
  monitor.position.set(0, 0, -16);
  group.add(monitor);
  const screenFace = monitor.getObjectByName('screenFace');
  if (screenFace) screenFace.material.color.set(PALETTE.screenOn);

  const pc = DEVICE_BUILDERS.host();
  pc.position.set(-44, 0, 10);
  group.add(pc);

  const gameConsole = DEVICE_BUILDERS.console();
  gameConsole.position.set(44, 0, 10);
  group.add(gameConsole);

  const portAnchor = {};
  const portMesh = {};
  const addPort = (device, port, cable, x, y, z) => {
    const mesh = box(4.6, 2.4, 0.8, PALETTE.boardSlot, x, y, z);
    mesh.userData.device = device;
    mesh.userData.port = port;
    group.add(mesh);
    portMesh[device] = portMesh[device] ?? {};
    portMesh[device][port] = mesh;
    portAnchor[device] = portAnchor[device] ?? {};
    portAnchor[device][port] = new THREE.Vector3(x, y, z + 1);
    void cable;
  };

  // 显示器：HDMI 在左、DP 在右
  addPort('monitor', 'hdmi', 'hdmi', -6, 6, -14.2);
  addPort('monitor', 'dp', 'dp', 6, 6, -14.2);
  // 电脑：HDMI / DP
  addPort('pc', 'hdmi', 'hdmi', -46, 6, 20.2);
  addPort('pc', 'dp', 'dp', -40, 6, 20.2);
  // 游戏主机：只有 HDMI
  addPort('console', 'hdmi', 'hdmi', 40, 6, 23.2);

  return { group, portAnchor, portMesh, cables: new THREE.Group(), monitor, pc, gameConsole };
}

function buildCareRoom() {
  const group = new THREE.Group();
  group.add(contactShadow(140, 90, 0, 4, 0.85));
  group.add(box(130, 2.4, 66, PALETTE.desk, 0, -1.2, 6));
  group.add(box(130, 1, 66, PALETTE.deskEdge, 0, -2.9, 6));

  const monitor = DEVICE_BUILDERS.monitor();
  monitor.position.set(-14, 0, -10);
  group.add(monitor);

  // 屏幕分三个区，颜色随清洁状态变化
  const zones = {};
  const zoneY = { top: 27.5, mid: 21, bottom: 14.5 };
  for (const [id, y] of Object.entries(zoneY)) {
    const zone = plane(29, 5.6, ZONE_COLORS.dirty, -14, y, 1.1);
    zone.userData.zone = id;
    group.add(zone);
    zones[id] = zone;
  }

  // 电源键 + 指示灯
  const powerButton = cyl(3.2, 1.4, PALETTE.bodyLight, 22, 0.7, 14, 24);
  powerButton.rotation.x = 0;
  group.add(powerButton);
  const powerLed = cyl(1.1, 0.6, 0x6fbf8a, 22, 1.6, 14, 18);
  group.add(powerLed);

  // 插座 + 插头
  const socket = box(10, 12, 3, 0xe6dfcd, 36, 6, 16);
  group.add(socket);
  const plug = box(6, 7, 2.4, PALETTE.body, 36, 6, 13.6);
  group.add(plug);

  // 工具架
  const shelf = box(54, 2, 16, 0xe6dcc6, 0, 2, 28);
  group.add(shelf);
  const toolColors = { microfiber: 0x6f9f7f, spray: 0x7a9ac0, paper: 0xece5d4, corrosive: 0xb4552f };
  const tools = {};
  Object.entries(toolColors).forEach(([id, color], index) => {
    const tool = box(8, 6, 8, color, -20 + index * 13, 6, 28);
    tool.userData.tool = id;
    group.add(tool);
    tools[id] = tool;
  });

  return { group, zones, powerLed, powerButton, plug, socket, tools };
}

function buildBuildRoom() {
  const group = new THREE.Group();
  group.add(contactShadow(140, 90, 0, 4, 0.85));
  group.add(box(130, 2.4, 66, PALETTE.desk, 0, -1.2, 6));
  group.add(box(130, 1, 66, PALETTE.deskEdge, 0, -2.9, 6));

  // 简化主板：平放在桌上，三个槽位
  const board = box(70, 1.6, 46, PALETTE.board, 0, 0.8, 4);
  group.add(board);
  const slots = {};
  const slotLayout = {
    cpu: { x: -22, z: 2, w: 14, d: 14 },
    ram: { x: 2, z: 2, w: 5, d: 20 },
    gpu: { x: 20, z: 10, w: 26, d: 8 }
  };
  for (const [id, slot] of Object.entries(slotLayout)) {
    const mesh = box(slot.w, 1.2, slot.d, PALETTE.boardSlot, slot.x, 1.8, slot.z);
    mesh.userData.slot = id;
    group.add(mesh);
    slots[id] = mesh;
  }
  // 芯片组散热片与内存插槽的装饰
  group.add(box(12, 2.2, 12, PALETTE.chip, 22, 2.4, -12));
  group.add(box(8, 1.4, 3, PALETTE.chip, -22, 2.2, -14));

  const parts = {};
  const parts_builders = {
    cpu: () => box(10, 2.4, 10, PALETTE.chip, -22, 3.6, 2),
    ram: () => box(3.6, 14, 18, PALETTE.accent, 2, 9, 2),
    gpu: () => box(24, 4, 7, PALETTE.bodyLight, 20, 4.6, 10)
  };
  for (const [id, builder] of Object.entries(parts_builders)) {
    const mesh = builder();
    mesh.visible = false;
    group.add(mesh);
    parts[id] = mesh;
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
    return null;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
  renderer.toneMapping = THREE.NoToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.paper);

  // 正交相机：没有透视，看起来就是一张插画
  const camera = new THREE.OrthographicCamera(-100, 100, 100, -100, 0.1, 2000);
  const cameraTarget = new THREE.Vector3(-2, 15, 4);
  const cameraHome = new THREE.Vector3(24, 40, 300);
  camera.position.copy(cameraHome);
  camera.lookAt(cameraTarget);
  let viewHeight = 80;

  // 三盏灯：暖主光 + 冷轮廓 + 天光
  scene.add(new THREE.HemisphereLight(0xfff6e6, 0xd9cdb4, 1.35));
  const key = new THREE.DirectionalLight(0xfff0d8, 2.0);
  key.position.set(-70, 120, 140);
  scene.add(key);
  const rim = new THREE.DirectionalLight(0xc9dcf0, 0.9);
  rim.position.set(90, 60, -120);
  scene.add(rim);

  // 纸面地板
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(900, 900),
    new THREE.MeshBasicMaterial({ color: PALETTE.paperTop })
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.y = -4;
  scene.add(floor);

  // 背景：两层大圆当海报底，让道具不再「浮在纸面上」
  const backdrop = new THREE.Group();
  const outer = new THREE.Mesh(
    new THREE.CircleGeometry(150, 64),
    new THREE.MeshBasicMaterial({ color: 0xf1e7d2 })
  );
  outer.position.set(-2, 26, -60);
  backdrop.add(outer);
  const inner = new THREE.Mesh(
    new THREE.CircleGeometry(112, 64),
    new THREE.MeshBasicMaterial({ color: 0xf8f1e1 })
  );
  inner.position.set(-2, 24, -58);
  backdrop.add(inner);
  scene.add(backdrop);

  const rooms = {
    intro: buildIntroRoom(),
    connect: buildConnectRoom(),
    care: buildCareRoom(),
    build: buildBuildRoom()
  };
  for (const room of Object.values(rooms)) {
    room.group.visible = false;
    scene.add(room.group);
  }
  rooms.connect.cables = new THREE.Group();
  rooms.connect.group.add(rooms.connect.cables);

  celShade(scene, { steps: 4, minRadius: 0.5, thickness: 0.03, outlineColor: PALETTE.ink });

  let current = null;
  const clock = new THREE.Clock();
  let frame = 0;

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

  function ease(currentValue, target, delta) {
    return currentValue + (target - currentValue) * Math.min(1, delta * 9);
  }

  /** 依据 visualState 更新画面；返回是否还在动画中 */
  function applyVisual(visual, delta) {
    for (const [id, room] of Object.entries(rooms)) room.group.visible = id === visual.lesson;
    let moving = false;

    if (visual.lesson === 'intro') {
      const { intro } = visual;
      for (const [id, device] of Object.entries(rooms.intro.devices)) {
        const home = device.userData.home;
        const placed = home && intro.placed.includes(id);
        const target = placed ? home : device.userData.tray;
        const before = device.position.clone();
        device.position.x = ease(device.position.x, target.x, delta);
        device.position.z = ease(device.position.z, target.z, delta);
        moving = moving || before.distanceTo(device.position) > 0.05;

        const tag = rooms.intro.tags[id];
        const labelled = Boolean(intro.labels[id]);
        tag.visible = placed && labelled;
        tag.position.set(device.position.x, (device.userData.size?.[1] ?? 20) + 9, device.position.z);
      }
      for (const [id, mark] of Object.entries(rooms.intro.marks)) {
        mark.material.opacity = intro.placed.includes(id) ? 0.12 : 0.55;
      }
    }

    if (visual.lesson === 'connect') {
      const room = rooms.connect;
      // 端口颜色：插了线就是线材色
      for (const [device, ports] of Object.entries(room.portMesh)) {
        for (const [port, mesh] of Object.entries(ports)) {
          const link = visual.connect.links.find((item) => (item.from.device === device && item.from.port === port)
            || (item.to.device === device && item.to.port === port));
          mesh.material.color.set(link ? (link.cable === 'hdmi' ? PALETTE.hdmi : PALETTE.dp) : PALETTE.boardSlot);
        }
      }
      // 连线：一次状态变化重建一次就行（数量很少）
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
          mid.y -= 10;
          const curve = new THREE.CatmullRomCurve3([from.clone(), mid, to.clone()]);
          const tube = new THREE.Mesh(
            new THREE.TubeGeometry(curve, 24, 0.9, 6, false),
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
      const plugTarget = visual.care.plugged ? 13.6 : 6;
      room.plug.position.z = ease(room.plug.position.z, plugTarget, delta);
      moving = moving || Math.abs(room.plug.position.z - plugTarget) > 0.1;
      for (const [id, tool] of Object.entries(room.tools)) {
        const selected = visual.care.tool === id;
        tool.position.y = ease(tool.position.y, selected ? 11 : 6, delta);
        moving = moving || Math.abs(tool.position.y - (selected ? 11 : 6)) > 0.1;
      }
    }

    if (visual.lesson === 'build') {
      const room = rooms.build;
      for (const [id, part] of Object.entries(room.parts)) {
        part.visible = Boolean(visual.build.installed[id]);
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
    if (moving) frame = requestAnimationFrame(loop);
    else frame = 0;
  }

  function update(visual) {
    current = visual;
    resize();
    applyVisual(visual, 1);
    render();
    if (!frame) frame = requestAnimationFrame(loop);
  }

  const dispose = () => {
    if (frame) cancelAnimationFrame(frame);
    scene.traverse((node) => {
      if (!node.isMesh) return;
      node.geometry?.dispose();
    });
    renderer.dispose();
  };

  resize();
  return { scene, camera, renderer, resize, update, dispose };
}
