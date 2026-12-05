import type { CaseFace } from './caseFlip.ts';
import type {
  BuildPartId,
  CableId,
  CareZoneId,
  ConnectSceneId,
  LessonId,
} from '../domain/courseMachine.ts';
import type { CaseProfile, PartCategory } from '../domain/catalog.ts';
import type {
  CoolerOrientationDeg,
  PsuOrientationDeg,
  RearWiringState,
} from '../domain/proStudio.ts';

export type ToonSceneMode = 'course' | 'pro';

export interface ToonSceneBeepEvent {
  seq: number;
  kind: 'ok' | 'error' | 'alarm';
}

export interface ToonSceneSnapshot {
  mode: ToonSceneMode;
  face: CaseFace;
  lesson?: LessonId;
  themeMode?: 'light' | 'dark';
  showLabels?: boolean;
  exploded?: boolean;
  explodedStep?: number;
  soundEnabled?: boolean;
  highlightedErrors?: PartCategory[];
  beepEvent?: ToonSceneBeepEvent;
  course?: {
    placedDesk: string[];
    labelledDesk: string[];
    connectScene: ConnectSceneId;
    connectLinks: Array<{ cable: CableId; from: string; to: string }>;
    consolePowered?: boolean;
    carePowered: boolean;
    carePlugged: boolean;
    careZones: Record<CareZoneId, string>;
    buildInstalled: BuildPartId[];
  };
  pro?: {
    caseProfile: CaseProfile;
    installedCategories: PartCategory[];
    hasDiscreteGpu: boolean;
    coolerDeg: CoolerOrientationDeg;
    psuDeg: PsuOrientationDeg;
    wiring: RearWiringState;
    postBooted: boolean;
  };
}

export function escapeJsonForHtml(value: unknown): string {
  const json = JSON.stringify(value) ?? 'null';
  return json
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildToonSceneHtml(initialSnapshot: ToonSceneSnapshot): string {
  const safeInitialJson = escapeJsonForHtml(initialSnapshot);

  return `<!DOCTYPE html>
<html lang="zh-CN">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<title>装机小机灵 · 3渲2 舞台</title>
<style>
  * { box-sizing: border-box; -webkit-tap-highlight-color: transparent; user-select: none; }
  html, body {
    margin: 0;
    padding: 0;
    width: 100%;
    height: 100%;
    overflow: hidden;
    background: #FAF5E8;
    font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", "Noto Sans SC", system-ui, sans-serif;
    color: #2A2721;
  }
  #stage-wrap {
    position: relative;
    width: 100%;
    height: 100%;
    background: radial-gradient(circle at 50% 35%, #FFFDF7 0%, #FAF5E8 72%, #EFE6D2 100%);
  }
  canvas {
    display: block;
    width: 100%;
    height: 100%;
    touch-action: manipulation;
  }
  #gl-canvas {
    position: absolute;
    inset: 0;
    z-index: 1;
    opacity: 0;
    pointer-events: none;
    transition: opacity 220ms ease;
  }
  #gl-canvas.active {
    opacity: 1;
  }
  #c2d {
    position: relative;
    z-index: 2;
  }
  .hud-pill {
    position: absolute;
    top: 10px;
    left: 10px;
    z-index: 3;
    display: inline-flex;
    align-items: center;
    gap: 6px;
    padding: 5px 10px;
    border-radius: 999px;
    background: #FFFDF7;
    border: 2px solid #2A2721;
    box-shadow: 0 3px 0 #2A2721;
    font-size: 12px;
    font-weight: 700;
    pointer-events: none;
  }
  .hud-face {
    position: absolute;
    top: 10px;
    right: 10px;
    z-index: 3;
    padding: 5px 10px;
    border-radius: 999px;
    background: #FFF8DF;
    border: 2px solid #2A2721;
    box-shadow: 0 3px 0 #2A2721;
    font-size: 12px;
    font-weight: 700;
    pointer-events: none;
  }
  .hud-tip {
    position: absolute;
    bottom: 10px;
    left: 50%;
    transform: translateX(-50%);
    z-index: 3;
    padding: 5px 12px;
    border-radius: 999px;
    background: rgba(255, 253, 247, 0.94);
    border: 2px solid #2A2721;
    box-shadow: 0 2px 0 #2A2721;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    pointer-events: none;
  }
</style>
</head>
<body>
<div id="stage-wrap">
  <canvas id="gl-canvas"></canvas>
  <canvas id="c2d"></canvas>
  <div id="hud-engine" class="hud-pill">🎨 3渲2 · 离线即时渲染</div>
  <div id="hud-face" class="hud-face">🪟 正面玻璃仓</div>
  <div id="hud-tip" class="hud-tip">点击机箱可平滑翻转正面 / 背面插线面</div>
</div>

<script>
(function () {
  var LIGHT_INK = '#2A2721';
  var DARK_INK = '#F2EAD7';
  var INK = LIGHT_INK;
  var SNAP_EPSILON = 0.002;
  var initialSnapshot = ${safeInitialJson};

  var state = {
    snapshot: initialSnapshot || { mode: 'pro', face: 'front' },
    angleRad: initialSnapshot && initialSnapshot.face === 'rear' ? Math.PI : 0,
    targetAngleRad: initialSnapshot && initialSnapshot.face === 'rear' ? Math.PI : 0,
    lastTime: 0,
    hitboxes: [],
    threeActive: false,
    threeAborted: false,
    threeSync: null,
    threeOutlineMat: null,
    audioCtx: null,
    lastBeepSeq: (initialSnapshot && initialSnapshot.beepEvent && typeof initialSnapshot.beepEvent.seq === 'number')
      ? initialSnapshot.beepEvent.seq
      : null
  };

  var c2d = document.getElementById('c2d');
  var ctx = c2d.getContext('2d');
  var glCanvas = document.getElementById('gl-canvas');
  var stageWrap = document.getElementById('stage-wrap');
  var hudEngine = document.getElementById('hud-engine');
  var hudFace = document.getElementById('hud-face');
  var hudTip = document.getElementById('hud-tip');

  function isDarkMode() {
    return Boolean(state.snapshot && state.snapshot.themeMode === 'dark');
  }

  function applyTheme() {
    var dark = isDarkMode();
    INK = dark ? DARK_INK : LIGHT_INK;
    var paperBg = dark ? '#1B1D24' : '#FAF5E8';
    var cardBg = dark ? '#252833' : '#FFFDF7';
    var sunSoft = dark ? '#3B3218' : '#FFF8DF';
    var grad = dark
      ? 'radial-gradient(circle at 50% 35%, #252833 0%, #1B1D24 72%, #13151B 100%)'
      : 'radial-gradient(circle at 50% 35%, #FFFDF7 0%, #FAF5E8 72%, #EFE6D2 100%)';
    document.documentElement.style.background = paperBg;
    document.body.style.background = paperBg;
    document.body.style.color = INK;
    if (stageWrap) stageWrap.style.background = grad;
    if (hudEngine) {
      hudEngine.style.background = cardBg;
      hudEngine.style.borderColor = INK;
      hudEngine.style.boxShadow = '0 3px 0 ' + INK;
      hudEngine.style.color = INK;
    }
    if (hudFace) {
      hudFace.style.background = sunSoft;
      hudFace.style.borderColor = INK;
      hudFace.style.boxShadow = '0 3px 0 ' + INK;
      hudFace.style.color = INK;
    }
    if (hudTip) {
      hudTip.style.background = dark ? 'rgba(37, 40, 51, 0.94)' : 'rgba(255, 253, 247, 0.94)';
      hudTip.style.borderColor = INK;
      hudTip.style.boxShadow = '0 2px 0 ' + INK;
      hudTip.style.color = INK;
    }
    if (state.threeOutlineMat) {
      state.threeOutlineMat.color.setHex(dark ? 0xF2EAD7 : 0x2A2721);
    }
  }

  function playToonBeep(kind) {
    try {
      var AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (!AudioCtx) return;
      var audioCtx = state.audioCtx || new AudioCtx();
      state.audioCtx = audioCtx;
      if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
        audioCtx.resume();
      }
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      var now = audioCtx.currentTime;
      osc.type = kind === 'alarm' ? 'sawtooth' : kind === 'error' ? 'square' : 'sine';
      var freq = kind === 'alarm' ? 880 : kind === 'error' ? 320 : 660;
      var dur = kind === 'alarm' ? 0.24 : kind === 'error' ? 0.16 : 0.11;
      osc.frequency.setValueAtTime(freq, now);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start(now);
      osc.stop(now + dur);
    } catch (_) {}
  }

  function postHotspot(id, actionType) {
    var payload = JSON.stringify({ type: 'hotspot', id: id, actionType: actionType });
    if (window.ReactNativeWebView && typeof window.ReactNativeWebView.postMessage === 'function') {
      window.ReactNativeWebView.postMessage(payload);
    } else if (window.parent && window.parent !== window) {
      window.parent.postMessage(payload, '*');
    }
  }

  function updateHud() {
    var snap = state.snapshot || {};
    var isRear = state.angleRad > Math.PI / 2;
    if (snap.mode === 'course' && snap.lesson !== 'connect') {
      var names = {
        intro: '🖥️ 桌面认识电脑',
        connect: '🔌 虚拟连线台',
        care: '🧽 屏幕保养台',
        build: '🧩 简化装机台'
      };
      hudFace.textContent = names[snap.lesson || 'intro'] || '🖥️ 课程舞台';
      hudTip.textContent = snap.lesson === 'care'
        ? '在下方选择安全步骤与擦拭区'
        : '点击零件或下方卡片完成实操';
    } else {
      hudFace.textContent = isRear ? '🔌 背面插线面' : '🪟 正面玻璃仓';
      hudTip.textContent = isRear
        ? '点击背面电源插座 / 开关 / 显卡口 / 跳线或机箱翻回正面'
        : '点击机箱翻转到背面插线面';
    }
    hudEngine.textContent = state.threeActive ? '✨ 3渲2 · Three.js WebGL' : '🎨 3渲2 · 卡通投影';
  }

  function clamp(v, lo, hi) {
    return Math.min(hi, Math.max(lo, v));
  }

  function parseHexColor(hex, fallback) {
    if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallback;
    return hex;
  }

  function hexToInt(hex, fallbackInt) {
    if (typeof hex !== 'string' || !/^#[0-9a-fA-F]{6}$/.test(hex)) return fallbackInt;
    return parseInt(hex.slice(1), 16);
  }

  function shadeHex(hex, factor) {
    var clean = parseHexColor(hex, '#D8CFC0').slice(1);
    var r = parseInt(clean.slice(0, 2), 16);
    var g = parseInt(clean.slice(2, 4), 16);
    var b = parseInt(clean.slice(4, 6), 16);
    // 4-step quantized toon shading
    var q = factor < 0.58 ? 0.56 : factor < 0.78 ? 0.76 : factor < 0.92 ? 0.90 : 1.04;
    var nr = clamp(Math.round(r * q), 0, 255);
    var ng = clamp(Math.round(g * q), 0, 255);
    var nb = clamp(Math.round(b * q), 0, 255);
    return 'rgb(' + nr + ',' + ng + ',' + nb + ')';
  }

  function drawRoundedRect(x, y, w, h, r) {
    var rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function resizeCanvas() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = c2d.clientWidth || window.innerWidth || 640;
    var h = c2d.clientHeight || window.innerHeight || 420;
    if (c2d.width !== Math.round(w * dpr) || c2d.height !== Math.round(h * dpr)) {
      c2d.width = Math.round(w * dpr);
      c2d.height = Math.round(h * dpr);
    }
    return { w: w, h: h, dpr: dpr };
  }

  function rotY(p, angle) {
    var c = Math.cos(angle);
    var s = Math.sin(angle);
    return {
      x: p.x * c + p.z * s,
      y: p.y,
      z: -p.x * s + p.z * c
    };
  }

  function project(p, cx, cy, scale) {
    var tiltYaw = 0.24;
    var tiltPitch = 0.20;
    var rx = p.x * Math.cos(tiltYaw) + p.z * Math.sin(tiltYaw);
    var rz = -p.x * Math.sin(tiltYaw) + p.z * Math.cos(tiltYaw);
    var ry = p.y * Math.cos(tiltPitch) - rz * Math.sin(tiltPitch);
    var depth = rz * Math.cos(tiltPitch) + p.y * Math.sin(tiltPitch);
    return {
      sx: cx + rx * scale,
      sy: cy - ry * scale,
      depth: depth
    };
  }

  function drawPrism(facesOut, opts) {
    var x0 = opts.x - opts.w / 2;
    var x1 = opts.x + opts.w / 2;
    var y0 = opts.y - opts.h / 2;
    var y1 = opts.y + opts.h / 2;
    var z0 = opts.z - opts.d / 2;
    var z1 = opts.z + opts.d / 2;
    var angle = opts.angle || 0;
    var cx = opts.cx;
    var cy = opts.cy;
    var scale = opts.scale;
    var alpha = opts.opacity == null ? 1 : opts.opacity;
    var outline = opts.outline !== false && alpha >= 0.9;

    var corners = [
      { x: x0, y: y0, z: z0 },
      { x: x1, y: y0, z: z0 },
      { x: x1, y: y1, z: z0 },
      { x: x0, y: y1, z: z0 },
      { x: x0, y: y0, z: z1 },
      { x: x1, y: y0, z: z1 },
      { x: x1, y: y1, z: z1 },
      { x: x0, y: y1, z: z1 }
    ].map(function (pt) {
      return project(rotY(pt, angle), cx, cy, scale);
    });

    if (!state.threeActive) {
      var quads = [
        { idx: [4, 5, 6, 7], light: 0.95 },
        { idx: [1, 0, 3, 2], light: 0.72 },
        { idx: [5, 1, 2, 6], light: 0.84 },
        { idx: [0, 4, 7, 3], light: 0.62 },
        { idx: [3, 2, 6, 7], light: 1.00 },
        { idx: [0, 1, 5, 4], light: 0.50 }
      ];

      for (var i = 0; i < quads.length; i += 1) {
        var q = quads[i];
        var a = corners[q.idx[0]];
        var b = corners[q.idx[1]];
        var c = corners[q.idx[2]];
        var d = corners[q.idx[3]];
        var cross = (b.sx - a.sx) * (c.sy - a.sy) - (b.sy - a.sy) * (c.sx - a.sx);
        if (cross >= 0) continue;
        var avgDepth = (a.depth + b.depth + c.depth + d.depth) * 0.25 + (opts.depthBias || 0);
        facesOut.push({
          pts: [a, b, c, d],
          depth: avgDepth,
          fill: alpha < 1 ? opts.color : shadeHex(opts.color, q.light),
          opacity: alpha,
          outline: outline,
          lineWidth: opts.lineWidth || 2.4,
          sheen: !!opts.sheen
        });
      }
    }

    if (opts.hotspotId) {
      var minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (var k = 0; k < corners.length; k += 1) {
        if (corners[k].sx < minX) minX = corners[k].sx;
        if (corners[k].sy < minY) minY = corners[k].sy;
        if (corners[k].sx > maxX) maxX = corners[k].sx;
        if (corners[k].sy > maxY) maxY = corners[k].sy;
      }
      state.hitboxes.push({
        id: opts.hotspotId,
        actionType: opts.actionType,
        x: minX - 8,
        y: minY - 8,
        w: maxX - minX + 16,
        h: maxY - minY + 16,
        priority: opts.priority || 1
      });
    }
  }

  function flushFaces(faces) {
    if (state.threeActive) return;
    faces.sort(function (a, b) { return a.depth - b.depth; });
    for (var i = 0; i < faces.length; i += 1) {
      var f = faces[i];
      ctx.save();
      ctx.globalAlpha = f.opacity;
      ctx.beginPath();
      ctx.moveTo(f.pts[0].sx, f.pts[0].sy);
      ctx.lineTo(f.pts[1].sx, f.pts[1].sy);
      ctx.lineTo(f.pts[2].sx, f.pts[2].sy);
      ctx.lineTo(f.pts[3].sx, f.pts[3].sy);
      ctx.closePath();
      ctx.fillStyle = f.fill;
      ctx.fill();

      if (f.sheen) {
        ctx.strokeStyle = 'rgba(255,255,255,0.55)';
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(f.pts[0].sx + 10, f.pts[0].sy - 14);
        ctx.lineTo(f.pts[2].sx - 18, f.pts[2].sy + 18);
        ctx.stroke();
      }

      if (f.outline) {
        ctx.strokeStyle = INK;
        ctx.lineWidth = f.lineWidth;
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  function drawTag(text, x, y, bg, textColor) {
    var dark = isDarkMode();
    var defaultBg = dark ? '#252833' : '#FFFDF7';
    var resolvedBg = bg || defaultBg;
    if (dark && (!bg || bg === '#FFFDF7')) resolvedBg = '#252833';
    if (dark && bg === '#E4F6EB') resolvedBg = '#1E3A2D';
    if (dark && bg === '#E8F2FC') resolvedBg = '#1D2F45';
    if (dark && bg === '#FCEBE9') resolvedBg = '#3E1F20';
    if (dark && bg === '#FFF8DF') resolvedBg = '#3B3218';
    ctx.save();
    ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    var tw = ctx.measureText(text).width;
    var w = tw + 14;
    var h = 22;
    var rx = x - w / 2;
    var ry = y - h / 2;
    ctx.fillStyle = resolvedBg;
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    drawRoundedRect(rx, ry, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = textColor && !dark ? textColor : INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
    ctx.restore();
  }

  var PRO_CATEGORIES_ORDER = ['case', 'motherboard', 'cpu', 'cooler', 'ram', 'gpu', 'storage', 'psu'];
  var PRO_EXPLODE_OFFSETS = {
    case: { x: 0, y: 0, z: -0.55 },
    motherboard: { x: -0.25, y: 0.12, z: 0.18 },
    cpu: { x: -0.35, y: 0.35, z: 0.65 },
    cooler: { x: -0.35, y: 0.45, z: 1.25 },
    ram: { x: 0.62, y: 0.32, z: 0.72 },
    gpu: { x: 0.08, y: -0.28, z: 1.15 },
    storage: { x: 0.85, y: -0.32, z: 0.65 },
    psu: { x: -0.55, y: -0.45, z: 0.42 },
    glass: { x: 0, y: 0, z: 1.75 }
  };

  function isHighlightedError(snap, category) {
    var list = (snap && snap.highlightedErrors) || [];
    return list.indexOf(category) !== -1;
  }

  function isActiveExplodeStep(snap, category) {
    if (!snap || !snap.exploded || typeof snap.explodedStep !== 'number') return false;
    return PRO_CATEGORIES_ORDER[snap.explodedStep] === category;
  }

  function drawFocusOrErrorRing(pt, radius, isError, isStep) {
    if (!isError && !isStep) return;
    ctx.save();
    ctx.strokeStyle = isError ? '#D9534F' : '#F6C851';
    ctx.lineWidth = isError ? 3.5 : 3;
    ctx.setLineDash(isError ? [] : [5, 4]);
    ctx.beginPath();
    ctx.arc(pt.sx, pt.sy, radius, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function getProGeometry(snap) {
    var pro = (snap && snap.pro) || {};
    var profile = pro.caseProfile || { formFactor: 'ATX', colorHex: '#EFE6D2' };
    var ff = profile.formFactor || 'ATX';
    var caseW = ff === 'ITX' ? 2.4 : ff === 'mATX' ? 2.75 : 3.05;
    var caseH = ff === 'ITX' ? 2.75 : ff === 'mATX' ? 3.45 : 3.95;
    var caseD = ff === 'ITX' ? 2.15 : 2.35;
    return {
      pro: pro,
      profile: profile,
      ff: ff,
      caseW: caseW,
      caseH: caseH,
      caseD: caseD,
      caseColor: parseHexColor(profile.colorHex, '#EFE6D2')
    };
  }

  function renderProScene(w, h) {
    var snap = state.snapshot || {};
    var g = getProGeometry(snap);
    var pro = g.pro;
    var installed = pro.installedCategories || ['case', 'motherboard', 'cpu', 'cooler', 'ram', 'gpu', 'storage', 'psu'];
    var hasCat = function (c) { return installed.indexOf(c) !== -1; };
    var wiring = pro.wiring || {
      psuCordPlugged: true,
      psuSwitchOn: true,
      displayCableTarget: 'gpu',
      frontPanelPowerWired: true
    };
    var hasGpu = typeof pro.hasDiscreteGpu === 'boolean' ? pro.hasDiscreteGpu : hasCat('gpu');
    var caseW = g.caseW, caseH = g.caseH, caseD = g.caseD, ff = g.ff;
    var exploded = Boolean(snap.exploded);
    var showLabels = Boolean(snap.showLabels);
    var off = function (cat) {
      if (!exploded) return { x: 0, y: 0, z: 0 };
      return PRO_EXPLODE_OFFSETS[cat] || { x: 0, y: 0, z: 0 };
    };

    var cx = w * 0.5;
    var cy = h * 0.53;
    var scale = Math.min(w, h) / (exploded ? 7.2 : 6.2);
    var angle = state.angleRad;
    var faces = [];

    if (!state.threeActive) {
      ctx.save();
      ctx.fillStyle = isDarkMode() ? 'rgba(0, 0, 0, 0.35)' : 'rgba(42, 39, 33, 0.14)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + (caseH * 0.55) * scale, caseW * 0.55 * scale, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    var caseOff = off('case');
    drawPrism(faces, {
      x: caseOff.x, y: caseOff.y, z: -0.18 + caseOff.z, w: caseW, h: caseH, d: caseD * 0.72,
      color: g.caseColor, angle: angle, cx: cx, cy: cy, scale: scale,
      hotspotId: 'case-body', actionType: 'toggle-flip', priority: 1
    });

    var showingRear = angle > Math.PI * 0.5;
    var partAnchors = [];

    if (!showingRear) {
      if (hasCat('motherboard')) {
        var mbO = off('motherboard');
        var mbPos = { x: -0.15 + mbO.x, y: 0.25 + mbO.y, z: 0.35 + mbO.z };
        drawPrism(faces, {
          x: mbPos.x, y: mbPos.y, z: mbPos.z, w: caseW * 0.62, h: caseH * 0.56, d: 0.16,
          color: '#2F5D45', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.1
        });
        partAnchors.push({ cat: 'motherboard', label: '主板', pos: mbPos, r: 36 });
      }
      if (hasCat('cpu')) {
        var cpuO = off('cpu');
        var cpuPos = { x: -0.22 + cpuO.x, y: 0.58 + cpuO.y, z: 0.46 + cpuO.z };
        drawPrism(faces, {
          x: cpuPos.x, y: cpuPos.y, z: cpuPos.z, w: 0.52, h: 0.52, d: 0.14,
          color: '#D4A84F', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.2
        });
        partAnchors.push({ cat: 'cpu', label: 'CPU', pos: cpuPos, r: 24 });
      }
      if (hasCat('cooler')) {
        var cDeg = pro.coolerDeg || 0;
        var coolerCol = cDeg === 0 ? '#4C89C8' : cDeg === 180 ? '#D9534F' : '#F6C851';
        var coolO = off('cooler');
        var coolPos = { x: -0.22 + coolO.x, y: 0.58 + coolO.y, z: 0.66 + coolO.z };
        drawPrism(faces, {
          x: coolPos.x, y: coolPos.y, z: coolPos.z, w: 0.72, h: 0.72, d: 0.34,
          color: coolerCol, angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.35
        });
        partAnchors.push({ cat: 'cooler', label: '散热器', pos: coolPos, r: 28 });
      }
      if (hasCat('ram')) {
        var ramO = off('ram');
        var ramPos = { x: 0.45 + ramO.x, y: 0.58 + ramO.y, z: 0.48 + ramO.z };
        drawPrism(faces, {
          x: 0.35 + ramO.x, y: 0.58 + ramO.y, z: 0.48 + ramO.z, w: 0.16, h: 0.72, d: 0.16,
          color: '#3B8F63', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.25
        });
        drawPrism(faces, {
          x: 0.55 + ramO.x, y: 0.58 + ramO.y, z: 0.48 + ramO.z, w: 0.16, h: 0.72, d: 0.16,
          color: '#F6C851', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.25
        });
        partAnchors.push({ cat: 'ram', label: '内存', pos: ramPos, r: 24 });
      }
      if (hasGpu) {
        var gpuO = off('gpu');
        var gpuPos = { x: -0.05 + gpuO.x, y: -0.15 + gpuO.y, z: 0.62 + gpuO.z };
        drawPrism(faces, {
          x: gpuPos.x, y: gpuPos.y, z: gpuPos.z, w: caseW * 0.66, h: 0.38, d: 0.44,
          color: '#EE8B47', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.35
        });
        partAnchors.push({ cat: 'gpu', label: '显卡', pos: gpuPos, r: 34 });
      }
      if (hasCat('storage')) {
        var ssdO = off('storage');
        var ssdPos = { x: 0.78 + ssdO.x, y: -0.58 + ssdO.y, z: 0.44 + ssdO.z };
        drawPrism(faces, {
          x: ssdPos.x, y: ssdPos.y, z: ssdPos.z, w: 0.42, h: 0.52, d: 0.12,
          color: '#4C89C8', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.2
        });
        partAnchors.push({ cat: 'storage', label: '硬盘', pos: ssdPos, r: 22 });
      }
      if (hasCat('psu')) {
        var psuBad = pro.psuDeg === 180;
        var psuO = off('psu');
        var psuPos = { x: -0.35 + psuO.x, y: -caseH * 0.35 + psuO.y, z: 0.38 + psuO.z };
        drawPrism(faces, {
          x: psuPos.x, y: psuPos.y, z: psuPos.z, w: 1.25, h: 0.68, d: 0.62,
          color: psuBad ? '#D9534F' : '#4C525C', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.25
        });
        partAnchors.push({ cat: 'psu', label: '电源', pos: psuPos, r: 30 });
      }

      var glassO = off('glass');
      drawPrism(faces, {
        x: glassO.x, y: glassO.y, z: 0.96 + glassO.z, w: caseW * 0.94, h: caseH * 0.92, d: 0.06,
        color: 'rgba(206, 232, 245, 0.26)', opacity: 0.26, outline: false, sheen: true,
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.8
      });
    } else {
      var rz = -caseD * 0.46 + caseOff.z;
      var mbPlugged = wiring.displayCableTarget === 'motherboard';
      drawPrism(faces, {
        x: -0.78 + caseOff.x, y: caseH * 0.20 + caseOff.y, z: rz, w: 0.62, h: 1.05, d: 0.14,
        color: mbPlugged ? (hasGpu ? '#EE8B47' : '#3B8F63') : '#A8B2BC',
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.5,
        hotspotId: 'rear-mb-io', actionType: 'set-display-motherboard', priority: 10
      });

      var gpuPlugged = wiring.displayCableTarget === 'gpu';
      drawPrism(faces, {
        x: -0.15 + caseOff.x, y: -0.15 + caseOff.y, z: rz, w: 1.25, h: 0.38, d: 0.16,
        color: gpuPlugged && hasGpu ? '#3B8F63' : hasGpu ? '#4C89C8' : '#7D868F',
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.55,
        hotspotId: 'rear-gpu-port', actionType: 'set-display-gpu', priority: 11
      });

      drawPrism(faces, {
        x: 0.82 + caseOff.x, y: 0.18 + caseOff.y, z: rz, w: 0.48, h: 0.42, d: 0.16,
        color: wiring.frontPanelPowerWired ? '#3B8F63' : '#D9534F',
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.55,
        hotspotId: 'rear-front-panel', actionType: 'toggle-front-panel-power', priority: 11
      });

      drawPrism(faces, {
        x: -0.58 + caseOff.x, y: -caseH * 0.34 + caseOff.y, z: rz, w: 0.56, h: 0.42, d: 0.18,
        color: wiring.psuCordPlugged ? '#3B8F63' : '#6B6356',
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.55,
        hotspotId: 'rear-psu-inlet', actionType: 'toggle-psu-cord', priority: 12
      });

      drawPrism(faces, {
        x: 0.25 + caseOff.x, y: -caseH * 0.34 + caseOff.y, z: rz, w: 0.44, h: 0.36, d: 0.18,
        color: wiring.psuSwitchOn ? '#3B8F63' : '#D9534F',
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.55,
        hotspotId: 'rear-psu-switch', actionType: 'toggle-psu-switch', priority: 12
      });
    }

    flushFaces(faces);

    if (!showingRear) {
      var casePt = project(rotY({ x: caseOff.x, y: caseOff.y, z: -0.18 + caseOff.z }, angle), cx, cy, scale);
      drawFocusOrErrorRing(casePt, caseW * 0.42 * scale, isHighlightedError(snap, 'case'), isActiveExplodeStep(snap, 'case'));
      for (var ai = 0; ai < partAnchors.length; ai += 1) {
        var anch = partAnchors[ai];
        var pt = project(rotY(anch.pos, angle), cx, cy, scale);
        drawFocusOrErrorRing(pt, anch.r, isHighlightedError(snap, anch.cat), isActiveExplodeStep(snap, anch.cat));
        if (showLabels || isActiveExplodeStep(snap, anch.cat)) {
          drawTag(anch.label, pt.sx, pt.sy - 18, isHighlightedError(snap, anch.cat) ? '#FCEBE9' : '#FFFDF7');
        }
      }
      if (showLabels) {
        drawTag(ff + ' 机箱', casePt.sx - caseW * 0.25 * scale, casePt.sy + caseH * 0.42 * scale, isHighlightedError(snap, 'case') ? '#FCEBE9' : '#FFFDF7');
      }
      drawTag((exploded ? '💥 爆炸拆解 · ' : '') + ff + ' 机箱 · 点击翻转', cx, cy - (caseH * 0.58) * scale, '#FFFDF7');
      if (pro.postBooted) {
        drawTag('✅ 点亮成功', cx + caseW * 0.28 * scale, cy + caseH * 0.44 * scale, '#E4F6EB', '#226142');
      }
    } else {
      var pMb = project(rotY({ x: -0.78 + caseOff.x, y: caseH * 0.20 + caseOff.y, z: -caseD * 0.52 + caseOff.z }, angle), cx, cy, scale);
      var pGpu = project(rotY({ x: -0.15 + caseOff.x, y: -0.15 + caseOff.y, z: -caseD * 0.52 + caseOff.z }, angle), cx, cy, scale);
      var pFp = project(rotY({ x: 0.82 + caseOff.x, y: 0.18 + caseOff.y, z: -caseD * 0.52 + caseOff.z }, angle), cx, cy, scale);
      var pInlet = project(rotY({ x: -0.58 + caseOff.x, y: -caseH * 0.34 + caseOff.y, z: -caseD * 0.52 + caseOff.z }, angle), cx, cy, scale);
      var pSwitch = project(rotY({ x: 0.25 + caseOff.x, y: -caseH * 0.34 + caseOff.y, z: -caseD * 0.52 + caseOff.z }, angle), cx, cy, scale);

      if (wiring.psuCordPlugged) {
        ctx.save();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(pInlet.sx, pInlet.sy);
        ctx.quadraticCurveTo(pInlet.sx - 35, pInlet.sy + 48, pInlet.sx - 10, h - 18);
        ctx.stroke();
        ctx.strokeStyle = '#3B8F63';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
      if (wiring.displayCableTarget === 'gpu' || wiring.displayCableTarget === 'motherboard') {
        var src = wiring.displayCableTarget === 'gpu' ? pGpu : pMb;
        ctx.save();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(src.sx, src.sy);
        ctx.quadraticCurveTo(src.sx + 48, src.sy + 26, w - 24, src.sy + 52);
        ctx.stroke();
        ctx.strokeStyle = wiring.displayCableTarget === 'gpu' ? '#4C89C8' : '#EE8B47';
        ctx.lineWidth = 2.6;
        ctx.stroke();
        ctx.restore();
      }

      drawFocusOrErrorRing(pMb, 26, isHighlightedError(snap, 'motherboard'), false);
      drawFocusOrErrorRing(pGpu, 28, isHighlightedError(snap, 'gpu'), false);
      drawFocusOrErrorRing(pInlet, 26, isHighlightedError(snap, 'psu'), false);
      drawTag(wiring.displayCableTarget === 'motherboard' ? '主板I/O (已插线)' : '主板I/O', pMb.sx, pMb.sy - 24, '#FFFDF7');
      drawTag(wiring.displayCableTarget === 'gpu' ? '独显DP/HDMI ✓' : '独显输出口', pGpu.sx, pGpu.sy - 20, wiring.displayCableTarget === 'gpu' ? '#E4F6EB' : '#E8F2FC');
      drawTag(wiring.frontPanelPowerWired ? '开机跳线 ✓' : '跳线未接!', pFp.sx, pFp.sy - 20, wiring.frontPanelPowerWired ? '#E4F6EB' : '#FCEBE9');
      drawTag(wiring.psuCordPlugged ? 'AC电源 ✓' : '插AC电源', pInlet.sx, pInlet.sy + 24, wiring.psuCordPlugged ? '#E4F6EB' : '#FFF8DF');
      drawTag(wiring.psuSwitchOn ? '开关 I (开)' : '开关 O (关)', pSwitch.sx, pSwitch.sy + 24, wiring.psuSwitchOn ? '#E4F6EB' : '#FCEBE9');
    }
  }

  function renderCourseScene(w, h) {
    var snap = state.snapshot || {};
    var course = snap.course || {};
    var lesson = snap.lesson || 'intro';
    var showLabels = Boolean(snap.showLabels);
    var exploded = Boolean(snap.exploded);
    var cx = w * 0.5;
    var cy = h * 0.56;
    var scale = Math.min(w, h) / (exploded ? 6.8 : 6.0);
    var faces = [];

    drawPrism(faces, {
      x: 0, y: -1.35, z: 0, w: 5.4, h: 0.25, d: 2.8,
      color: '#DCB98A', angle: 0, cx: cx, cy: cy, scale: scale
    });

    if (lesson === 'intro') {
      var placed = course.placedDesk || [];
      var labelled = course.labelledDesk || [];
      var monPos = { x: -0.4, y: exploded ? 0.45 : 0.15, z: -0.2 };
      var hostPos = { x: exploded ? 1.85 : 1.55, y: -0.05, z: 0 };
      var kbPos = { x: -0.4, y: -1.05, z: exploded ? 0.95 : 0.72 };
      var mousePos = { x: exploded ? 0.98 : 0.75, y: -1.05, z: exploded ? 0.95 : 0.72 };
      drawPrism(faces, {
        x: monPos.x, y: monPos.y, z: monPos.z, w: 2.1, h: 1.45, d: 0.18,
        color: placed.indexOf('monitor') !== -1 ? '#4C89C8' : '#E0D6C2',
        opacity: placed.indexOf('monitor') !== -1 ? 1 : 0.45,
        angle: 0, cx: cx, cy: cy, scale: scale
      });
      drawPrism(faces, {
        x: hostPos.x, y: hostPos.y, z: hostPos.z, w: 1.05, h: 2.1, d: 1.25,
        color: placed.indexOf('host') !== -1 ? '#3B8F63' : '#E0D6C2',
        opacity: placed.indexOf('host') !== -1 ? 1 : 0.45,
        angle: state.angleRad, cx: cx, cy: cy, scale: scale,
        hotspotId: 'case-body', actionType: 'toggle-flip', priority: 2
      });
      drawPrism(faces, {
        x: kbPos.x, y: kbPos.y, z: kbPos.z, w: 1.65, h: 0.14, d: 0.58,
        color: placed.indexOf('keyboard') !== -1 ? '#F6C851' : '#E0D6C2',
        opacity: placed.indexOf('keyboard') !== -1 ? 1 : 0.45,
        angle: 0, cx: cx, cy: cy, scale: scale
      });
      drawPrism(faces, {
        x: mousePos.x, y: mousePos.y, z: mousePos.z, w: 0.38, h: 0.14, d: 0.52,
        color: placed.indexOf('mouse') !== -1 ? '#EE8B47' : '#E0D6C2',
        opacity: placed.indexOf('mouse') !== -1 ? 1 : 0.45,
        angle: 0, cx: cx, cy: cy, scale: scale
      });
      flushFaces(faces);
      if (showLabels) {
        var pM = project(monPos, cx, cy, scale);
        var pH = project(hostPos, cx, cy, scale);
        var pK = project(kbPos, cx, cy, scale);
        var pMo = project(mousePos, cx, cy, scale);
        drawTag('显示器', pM.sx, pM.sy - 34, '#E8F2FC');
        drawTag('主机', pH.sx, pH.sy - 46, '#E4F6EB');
        drawTag('键盘', pK.sx, pK.sy + 18, '#FFF8DF');
        drawTag('鼠标', pMo.sx, pMo.sy + 18, '#FFF8DF');
      }
      drawTag('桌面进度 ' + placed.length + '/4 · 标签 ' + labelled.length + '/4', cx, 52, '#FFFDF7');
    } else if (lesson === 'connect') {
      var showingRear = state.angleRad > Math.PI * 0.5;
      var links = course.connectLinks || [];
      drawPrism(faces, {
        x: -1.25, y: 0.15, z: 0, w: 1.9, h: 1.4, d: 0.25,
        color: '#4C89C8', angle: 0, cx: cx, cy: cy, scale: scale
      });
      var isConsole = course.connectScene === 'console';
      drawPrism(faces, {
        x: 1.25, y: -0.05, z: 0, w: isConsole ? 1.45 : 1.15, h: isConsole ? 0.75 : 2.15, d: 1.25,
        color: isConsole ? '#EE8B47' : '#3B8F63', angle: state.angleRad, cx: cx, cy: cy, scale: scale,
        hotspotId: 'case-body', actionType: 'toggle-flip', priority: 2
      });
      var hdmiLinked = links.some(function (l) { return l.cable === 'hdmi'; });
      var dpLinked = links.some(function (l) { return l.cable === 'dp'; });
      if (showingRear) {
        if (isConsole) {
          drawPrism(faces, {
            x: 1.25 - 0.36, y: 0.05, z: -0.68, w: 0.42, h: 0.36, d: 0.16,
            color: hdmiLinked ? '#3B8F63' : '#F6C851', angle: state.angleRad, cx: cx, cy: cy, scale: scale,
            hotspotId: 'course-console-hdmi', actionType: 'course-port-console-hdmi', priority: 10
          });
          drawPrism(faces, {
            x: 1.25 + 0.12, y: 0.05, z: -0.68, w: 0.36, h: 0.32, d: 0.16,
            color: '#A8B2BC', angle: state.angleRad, cx: cx, cy: cy, scale: scale,
            hotspotId: 'course-console-dp', actionType: 'course-port-console-dp', priority: 10
          });
          drawPrism(faces, {
            x: 1.25 + 0.48, y: -0.18, z: -0.68, w: 0.38, h: 0.34, d: 0.16,
            color: course.consolePowered ? '#3B8F63' : '#D9534F', angle: state.angleRad, cx: cx, cy: cy, scale: scale,
            hotspotId: 'course-console-power', actionType: 'course-console-power', priority: 11
          });
        } else {
          drawPrism(faces, {
            x: 1.25 - 0.24, y: 0.12, z: -0.68, w: 0.48, h: 0.42, d: 0.16,
            color: hdmiLinked ? '#3B8F63' : '#F6C851', angle: state.angleRad, cx: cx, cy: cy, scale: scale,
            hotspotId: 'course-pc-hdmi', actionType: 'course-port-pc-hdmi', priority: 10
          });
          drawPrism(faces, {
            x: 1.25 + 0.28, y: 0.12, z: -0.68, w: 0.48, h: 0.42, d: 0.16,
            color: dpLinked ? '#4C89C8' : '#E8F2FC', angle: state.angleRad, cx: cx, cy: cy, scale: scale,
            hotspotId: 'course-pc-dp', actionType: 'course-port-pc-dp', priority: 10
          });
        }
      }
      flushFaces(faces);

      var pMon = project({ x: -1.25, y: 0.1, z: 0.2 }, cx, cy, scale);
      var pHost = project({ x: 1.25, y: 0.1, z: 0.2 }, cx, cy, scale);
      if (links.length > 0) {
        ctx.save();
        ctx.strokeStyle = INK;
        ctx.lineWidth = 6;
        ctx.beginPath();
        ctx.moveTo(pHost.sx, pHost.sy);
        ctx.quadraticCurveTo(cx, cy + 56, pMon.sx, pMon.sy);
        ctx.stroke();
        ctx.strokeStyle = links[0].cable === 'dp' ? '#4C89C8' : '#3B8F63';
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.restore();
      }
      drawTag('显示器', pMon.sx, pMon.sy - 48, '#E8F2FC');
      drawTag(isConsole ? '游戏机 (点此翻转)' : '主机 (点此翻转)', pHost.sx, pHost.sy - 62, '#E4F6EB');
      if (showingRear) {
        if (isConsole) {
          var cHdmiPt = project(rotY({ x: 1.25 - 0.36, y: 0.05, z: -0.76 }, state.angleRad), cx, cy, scale);
          var cDpPt = project(rotY({ x: 1.25 + 0.12, y: 0.05, z: -0.76 }, state.angleRad), cx, cy, scale);
          var cPwrPt = project(rotY({ x: 1.25 + 0.48, y: -0.18, z: -0.76 }, state.angleRad), cx, cy, scale);
          drawTag(hdmiLinked ? 'HDMI ✓' : 'HDMI口', cHdmiPt.sx, cHdmiPt.sy - 20, hdmiLinked ? '#E4F6EB' : '#FFF8DF');
          drawTag('无DP槽', cDpPt.sx, cDpPt.sy - 20, '#FFFDF7');
          drawTag(course.consolePowered ? '电源已接 ✓' : '接电源', cPwrPt.sx, cPwrPt.sy + 24, course.consolePowered ? '#E4F6EB' : '#FCEBE9');
        } else {
          var pHdmiPt = project(rotY({ x: 1.25 - 0.24, y: 0.12, z: -0.76 }, state.angleRad), cx, cy, scale);
          var pDpPt = project(rotY({ x: 1.25 + 0.28, y: 0.12, z: -0.76 }, state.angleRad), cx, cy, scale);
          drawTag(hdmiLinked ? 'HDMI ✓' : 'HDMI口', pHdmiPt.sx, pHdmiPt.sy - 22, hdmiLinked ? '#E4F6EB' : '#FFF8DF');
          drawTag(dpLinked ? 'DP ✓' : 'DP口', pDpPt.sx, pDpPt.sy - 22, dpLinked ? '#E8F2FC' : '#FFFDF7');
        }
      }
    } else if (lesson === 'care') {
      var zones = course.careZones || { top: 'dirty', mid: 'dirty', bottom: 'dirty' };
      var zoneColor = function (st) {
        if (st === 'clean') return '#3B8F63';
        if (st === 'hazard') return '#D9534F';
        if (st === 'water') return '#4C89C8';
        if (st === 'mark') return '#EE8B47';
        return '#6B6356';
      };
      drawPrism(faces, { x: 0, y: 0.15, z: -0.1, w: 2.8, h: 1.95, d: 0.2, color: '#3D434B', angle: 0, cx: cx, cy: cy, scale: scale });
      drawPrism(faces, { x: 0, y: 0.72, z: exploded ? 0.35 : 0.08, w: 2.45, h: 0.52, d: 0.08, color: zoneColor(zones.top), angle: 0, cx: cx, cy: cy, scale: scale });
      drawPrism(faces, { x: 0, y: 0.15, z: exploded ? 0.25 : 0.08, w: 2.45, h: 0.52, d: 0.08, color: zoneColor(zones.mid), angle: 0, cx: cx, cy: cy, scale: scale });
      drawPrism(faces, { x: 0, y: -0.42, z: exploded ? 0.15 : 0.08, w: 2.45, h: 0.52, d: 0.08, color: zoneColor(zones.bottom), angle: 0, cx: cx, cy: cy, scale: scale });
      flushFaces(faces);
      if (showLabels) {
        drawTag('上区', cx, cy - 0.72 * scale, '#FFFDF7');
        drawTag('中区', cx, cy - 0.15 * scale, '#FFFDF7');
        drawTag('下区', cx, cy + 0.42 * scale, '#FFFDF7');
      }
      drawTag(course.carePowered ? '⚡ 电源未关' : course.carePlugged ? '🔌 插头未拔' : '✅ 已断电安全', cx, 52, course.carePowered || course.carePlugged ? '#FCEBE9' : '#E4F6EB');
    } else {
      var inst = course.buildInstalled || [];
      var bCpuPos = { x: -0.45, y: 0.52, z: exploded ? 0.72 : 0.22 };
      var bRamPos = { x: exploded ? 0.92 : 0.58, y: 0.52, z: exploded ? 0.72 : 0.22 };
      var bGpuPos = { x: -0.08, y: exploded ? -0.78 : -0.48, z: exploded ? 0.85 : 0.26 };
      drawPrism(faces, { x: 0, y: 0.05, z: exploded ? -0.25 : 0, w: 2.75, h: 2.45, d: 0.22, color: '#2F5D45', angle: 0, cx: cx, cy: cy, scale: scale });
      drawPrism(faces, { x: bCpuPos.x, y: bCpuPos.y, z: bCpuPos.z, w: 0.75, h: 0.75, d: 0.18, color: inst.indexOf('cpu') !== -1 ? '#F6C851' : '#1E2C26', angle: 0, cx: cx, cy: cy, scale: scale });
      drawPrism(faces, { x: bRamPos.x, y: bRamPos.y, z: bRamPos.z, w: 0.42, h: 0.95, d: 0.18, color: inst.indexOf('ram') !== -1 ? '#3B8F63' : '#1E2C26', angle: 0, cx: cx, cy: cy, scale: scale });
      drawPrism(faces, { x: bGpuPos.x, y: bGpuPos.y, z: bGpuPos.z, w: 1.75, h: 0.48, d: 0.24, color: inst.indexOf('gpu') !== -1 ? '#EE8B47' : '#1E2C26', angle: 0, cx: cx, cy: cy, scale: scale });
      flushFaces(faces);
      var buildStepNames = ['cpu', 'ram', 'gpu'];
      var activeBuildPart = exploded && typeof snap.explodedStep === 'number' ? buildStepNames[snap.explodedStep] : null;
      if (activeBuildPart === 'cpu') drawFocusOrErrorRing(project(bCpuPos, cx, cy, scale), 26, false, true);
      if (activeBuildPart === 'ram') drawFocusOrErrorRing(project(bRamPos, cx, cy, scale), 24, false, true);
      if (activeBuildPart === 'gpu') drawFocusOrErrorRing(project(bGpuPos, cx, cy, scale), 30, false, true);
      if (showLabels || exploded) {
        var pC = project(bCpuPos, cx, cy, scale);
        var pR = project(bRamPos, cx, cy, scale);
        var pG = project(bGpuPos, cx, cy, scale);
        drawTag('CPU 槽', pC.sx, pC.sy - 20, '#FFF8DF');
        drawTag('内存槽', pR.sx, pR.sy - 22, '#E4F6EB');
        drawTag('显卡槽', pG.sx, pG.sy + 22, '#FFF0E3');
      }
      drawTag('已安装 ' + inst.length + '/3 核心配件', cx, 52, '#FFFDF7');
    }
  }

  function renderFrame(nowMs) {
    if (!state.lastTime) state.lastTime = nowMs;
    var rawDelta = nowMs - state.lastTime;
    state.lastTime = nowMs;
    var dt = Number.isFinite(rawDelta) && rawDelta > 0 ? Math.min(100, rawDelta) : 16;

    if (Math.abs(state.targetAngleRad - state.angleRad) > SNAP_EPSILON) {
      var alpha = 1 - Math.exp(-0.012 * dt);
      var next = clamp(state.angleRad + (state.targetAngleRad - state.angleRad) * alpha, 0, Math.PI);
      state.angleRad = Math.abs(state.targetAngleRad - next) <= SNAP_EPSILON ? state.targetAngleRad : next;
    } else {
      state.angleRad = state.targetAngleRad;
    }

    var dims = resizeCanvas();
    ctx.save();
    ctx.setTransform(dims.dpr, 0, 0, dims.dpr, 0, 0);
    ctx.clearRect(0, 0, dims.w, dims.h);
    state.hitboxes = [];

    if (state.snapshot && state.snapshot.mode === 'course') {
      renderCourseScene(dims.w, dims.h);
    } else {
      renderProScene(dims.w, dims.h);
    }
    ctx.restore();

    updateHud();
    if (state.threeActive && typeof state.threeSync === 'function') {
      state.threeSync();
    }
    window.requestAnimationFrame(renderFrame);
  }

  function handleTap(clientX, clientY) {
    var rect = c2d.getBoundingClientRect();
    var x = clientX - rect.left;
    var y = clientY - rect.top;
    var best = null;
    for (var i = 0; i < state.hitboxes.length; i += 1) {
      var hb = state.hitboxes[i];
      if (x >= hb.x && x <= hb.x + hb.w && y >= hb.y && y <= hb.y + hb.h) {
        if (!best || hb.priority >= best.priority) {
          best = hb;
        }
      }
    }
    if (best) {
      if (best.id === 'case-body') {
        state.targetAngleRad = state.targetAngleRad > Math.PI * 0.5 ? 0 : Math.PI;
      }
      postHotspot(best.id, best.actionType);
    }
  }

  c2d.addEventListener('click', function (ev) {
    handleTap(ev.clientX, ev.clientY);
  });

  function applyUpdate(payload) {
    if (!payload || typeof payload !== 'object') return;
    var nextSnap = payload.snapshot && typeof payload.snapshot === 'object' ? payload.snapshot : payload;
    if (nextSnap && (nextSnap.mode === 'course' || nextSnap.mode === 'pro')) {
      state.snapshot = nextSnap;
      applyTheme();
      if (
        nextSnap.beepEvent &&
        typeof nextSnap.beepEvent.seq === 'number' &&
        nextSnap.beepEvent.seq !== state.lastBeepSeq
      ) {
        state.lastBeepSeq = nextSnap.beepEvent.seq;
        if (nextSnap.soundEnabled === true) {
          playToonBeep(nextSnap.beepEvent.kind);
        }
      }
    }
    var flip = payload.flipState;
    if (flip && typeof flip.targetAngleRad === 'number' && Number.isFinite(flip.targetAngleRad)) {
      state.targetAngleRad = clamp(flip.targetAngleRad, 0, Math.PI);
    } else if (state.snapshot && (state.snapshot.face === 'front' || state.snapshot.face === 'rear')) {
      state.targetAngleRad = state.snapshot.face === 'rear' ? Math.PI : 0;
    }
  }

  window.__PC_COACH_UPDATE__ = applyUpdate;
  window.addEventListener('message', function (ev) {
    try {
      var data = typeof ev.data === 'string' ? JSON.parse(ev.data) : ev.data;
      applyUpdate(data);
    } catch (_) {}
  });

  // 3渲2 Three.js upgrade helpers (mirrors apps/hardware-course/src/toon.js)
  var THREE_UPGRADE_TIMEOUT_MS = 2500;
  var threeTimeout = setTimeout(function () {
    state.threeAborted = true;
  }, THREE_UPGRADE_TIMEOUT_MS);

  window.__PC_COACH_THREE_ABORT__ = function () {
    clearTimeout(threeTimeout);
    state.threeAborted = true;
  };

  window.__PC_COACH_TRY_THREE__ = function () {
    clearTimeout(threeTimeout);
    if (state.threeAborted || !window.THREE) return;
    try {
      var THREE = window.THREE;
      var renderer = new THREE.WebGLRenderer({ canvas: glCanvas, antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));

      function toonGradient(steps) {
        var count = steps || 4;
        var data = new Uint8Array(count);
        for (var i = 0; i < count; i += 1) data[i] = Math.round((i / (count - 1)) * 255);
        var texture = new THREE.DataTexture(data, count, 1, THREE.RedFormat);
        texture.minFilter = THREE.NearestFilter;
        texture.magFilter = THREE.NearestFilter;
        texture.generateMipmaps = false;
        texture.needsUpdate = true;
        return texture;
      }

      var gradientMap = toonGradient(4);
      var outlineMat = new THREE.MeshBasicMaterial({ color: isDarkMode() ? 0xF2EAD7 : 0x2A2721, side: THREE.BackSide, depthWrite: true });
      state.threeOutlineMat = outlineMat;
      var errorRingMat = new THREE.MeshBasicMaterial({ color: 0xD9534F, wireframe: true });
      var stepRingMat = new THREE.MeshBasicMaterial({ color: 0xF6C851, wireframe: true });
      var scene = new THREE.Scene();
      var frustum = 3.2;
      var camera = new THREE.OrthographicCamera(-frustum, frustum, frustum, -frustum, 0.1, 400);
      camera.position.set(24, 34, 240);
      camera.lookAt(0, 0, 0);

      var keyLight = new THREE.DirectionalLight(0xffffff, 1.4);
      keyLight.position.set(5, 8, 10);
      scene.add(keyLight);
      scene.add(new THREE.AmbientLight(0xfff5e4, 0.75));

      var rig = new THREE.Group();
      scene.add(rig);

      function addToonBox(w, h, d, hexInt, x, y, z, opacity, errFlag, stepFlag) {
        var isTransparent = typeof opacity === 'number' && opacity < 0.9;
        var geo = new THREE.BoxGeometry(w, h, d);
        var mat = isTransparent
          ? new THREE.MeshBasicMaterial({ color: hexInt, transparent: true, opacity: opacity, depthWrite: false })
          : new THREE.MeshToonMaterial({ color: hexInt, gradientMap: gradientMap });
        var mesh = new THREE.Mesh(geo, mat);
        mesh.position.set(x, y, z);
        if (!isTransparent) {
          var hull = new THREE.Mesh(geo, outlineMat);
          hull.scale.setScalar(1.028);
          mesh.add(hull);
        }
        if (errFlag || stepFlag) {
          var ring = new THREE.Mesh(geo, errFlag ? errorRingMat : stepRingMat);
          ring.scale.setScalar(1.085);
          mesh.add(ring);
        }
        rig.add(mesh);
        return mesh;
      }

      var lastKey = '';
      state.threeSync = function () {
        var w = glCanvas.clientWidth || window.innerWidth || 640;
        var h = glCanvas.clientHeight || window.innerHeight || 420;
        var asp = w / Math.max(1, h);
        camera.left = -frustum * asp;
        camera.right = frustum * asp;
        camera.updateProjectionMatrix();
        renderer.setSize(w, h, false);

        var snap = state.snapshot || {};
        var key = JSON.stringify(snap);
        if (key !== lastKey) {
          lastKey = key;
          while (rig.children.length > 0) rig.remove(rig.children[0]);
          if (snap.mode === 'pro') {
            var g = getProGeometry(snap);
            var pro = g.pro;
            var installed = pro.installedCategories || ['case', 'motherboard', 'cpu', 'cooler', 'ram', 'gpu', 'storage', 'psu'];
            var hasCat = function (c) { return installed.indexOf(c) !== -1; };
            var wiring = pro.wiring || { psuCordPlugged: true, psuSwitchOn: true, displayCableTarget: 'gpu', frontPanelPowerWired: true };
            var hasGpu = typeof pro.hasDiscreteGpu === 'boolean' ? pro.hasDiscreteGpu : hasCat('gpu');
            var cw = g.caseW, ch = g.caseH, cd = g.caseD;
            var exploded = Boolean(snap.exploded);
            var off = function (cat) {
              if (!exploded) return { x: 0, y: 0, z: 0 };
              return PRO_EXPLODE_OFFSETS[cat] || { x: 0, y: 0, z: 0 };
            };
            var caseO = off('case');

            addToonBox(cw, ch, cd * 0.72, hexToInt(g.caseColor, 0xEFE6D2), caseO.x, caseO.y, -0.18 + caseO.z, undefined, isHighlightedError(snap, 'case'), isActiveExplodeStep(snap, 'case'));
            if (hasCat('motherboard')) {
              var mbO = off('motherboard');
              addToonBox(cw * 0.62, ch * 0.56, 0.16, 0x2F5D45, -0.15 + mbO.x, 0.25 + mbO.y, 0.35 + mbO.z, undefined, isHighlightedError(snap, 'motherboard'), isActiveExplodeStep(snap, 'motherboard'));
            }
            if (hasCat('cpu')) {
              var cpuO = off('cpu');
              addToonBox(0.52, 0.52, 0.14, 0xD4A84F, -0.22 + cpuO.x, 0.58 + cpuO.y, 0.46 + cpuO.z, undefined, isHighlightedError(snap, 'cpu'), isActiveExplodeStep(snap, 'cpu'));
            }
            if (hasCat('cooler')) {
              var cHex = pro.coolerDeg === 0 ? 0x4C89C8 : pro.coolerDeg === 180 ? 0xD9534F : 0xF6C851;
              var coolO = off('cooler');
              addToonBox(0.72, 0.72, 0.34, cHex, -0.22 + coolO.x, 0.58 + coolO.y, 0.66 + coolO.z, undefined, isHighlightedError(snap, 'cooler'), isActiveExplodeStep(snap, 'cooler'));
            }
            if (hasCat('ram')) {
              var ramO = off('ram');
              addToonBox(0.16, 0.72, 0.16, 0x3B8F63, 0.35 + ramO.x, 0.58 + ramO.y, 0.48 + ramO.z, undefined, isHighlightedError(snap, 'ram'), isActiveExplodeStep(snap, 'ram'));
              addToonBox(0.16, 0.72, 0.16, 0xF6C851, 0.55 + ramO.x, 0.58 + ramO.y, 0.48 + ramO.z, undefined, isHighlightedError(snap, 'ram'), isActiveExplodeStep(snap, 'ram'));
            }
            if (hasGpu) {
              var gpuO = off('gpu');
              addToonBox(cw * 0.66, 0.38, 0.44, 0xEE8B47, -0.05 + gpuO.x, -0.15 + gpuO.y, 0.62 + gpuO.z, undefined, isHighlightedError(snap, 'gpu'), isActiveExplodeStep(snap, 'gpu'));
            }
            if (hasCat('storage')) {
              var ssdO = off('storage');
              addToonBox(0.42, 0.52, 0.12, 0x4C89C8, 0.78 + ssdO.x, -0.58 + ssdO.y, 0.44 + ssdO.z, undefined, isHighlightedError(snap, 'storage'), isActiveExplodeStep(snap, 'storage'));
            }
            if (hasCat('psu')) {
              var psuO = off('psu');
              addToonBox(1.25, 0.68, 0.62, pro.psuDeg === 180 ? 0xD9534F : 0x4C525C, -0.35 + psuO.x, -ch * 0.35 + psuO.y, 0.38 + psuO.z, undefined, isHighlightedError(snap, 'psu'), isActiveExplodeStep(snap, 'psu'));
            }

            // Rear wiring face elements
            var rz = -cd * 0.46 + caseO.z;
            addToonBox(0.62, 1.05, 0.14, wiring.displayCableTarget === 'motherboard' ? (hasGpu ? 0xEE8B47 : 0x3B8F63) : 0xA8B2BC, -0.78 + caseO.x, ch * 0.20 + caseO.y, rz);
            addToonBox(1.25, 0.38, 0.16, wiring.displayCableTarget === 'gpu' && hasGpu ? 0x3B8F63 : hasGpu ? 0x4C89C8 : 0x7D868F, -0.15 + caseO.x, -0.15 + caseO.y, rz);
            addToonBox(0.48, 0.42, 0.16, wiring.frontPanelPowerWired ? 0x3B8F63 : 0xD9534F, 0.82 + caseO.x, 0.18 + caseO.y, rz);
            addToonBox(0.56, 0.42, 0.18, wiring.psuCordPlugged ? 0x3B8F63 : 0x6B6356, -0.58 + caseO.x, -ch * 0.34 + caseO.y, rz);
            addToonBox(0.44, 0.36, 0.18, wiring.psuSwitchOn ? 0x3B8F63 : 0xD9534F, 0.25 + caseO.x, -ch * 0.34 + caseO.y, rz);

            // Tempered glass front panel (opacity < 0.9 skips BackSide outline)
            var glassO = off('glass');
            addToonBox(cw * 0.94, ch * 0.92, 0.06, 0xCEE8F5, glassO.x, glassO.y, 0.96 + glassO.z, 0.26);
          } else {
            var course = snap.course || {};
            var lesson = snap.lesson || 'intro';
            var cExploded = Boolean(snap.exploded);
            addToonBox(5.4, 0.25, 2.8, 0xDCB98A, 0, -1.35, 0);
            if (lesson === 'connect') {
              addToonBox(1.9, 1.4, 0.25, 0x4C89C8, -1.25, 0.15, 0);
              var isCon = course.connectScene === 'console';
              addToonBox(isCon ? 1.45 : 1.15, isCon ? 0.75 : 2.15, 1.25, isCon ? 0xEE8B47 : 0x3B8F63, 1.25, -0.05, 0);
              var cLinks = course.connectLinks || [];
              var cHdmi = cLinks.some(function (l) { return l.cable === 'hdmi'; });
              if (isCon) {
                addToonBox(0.42, 0.36, 0.16, cHdmi ? 0x3B8F63 : 0xF6C851, 1.25 - 0.36, 0.05, -0.68);
                addToonBox(0.36, 0.32, 0.16, 0xA8B2BC, 1.25 + 0.12, 0.05, -0.68);
                addToonBox(0.38, 0.34, 0.16, course.consolePowered ? 0x3B8F63 : 0xD9534F, 1.25 + 0.48, -0.18, -0.68);
              } else {
                addToonBox(0.48, 0.42, 0.16, cHdmi ? 0x3B8F63 : 0xF6C851, 1.25 - 0.24, 0.12, -0.68);
                addToonBox(0.48, 0.42, 0.16, 0xE8F2FC, 1.25 + 0.28, 0.12, -0.68);
              }
            } else if (lesson === 'care') {
              addToonBox(2.8, 1.95, 0.2, 0x3D434B, 0, 0.15, -0.1);
            } else if (lesson === 'build') {
              var bInst = course.buildInstalled || [];
              addToonBox(2.75, 2.45, 0.22, 0x2F5D45, 0, 0.05, cExploded ? -0.25 : 0);
              addToonBox(0.75, 0.75, 0.18, bInst.indexOf('cpu') !== -1 ? 0xF6C851 : 0x1E2C26, -0.45, 0.52, cExploded ? 0.72 : 0.22);
              addToonBox(0.42, 0.95, 0.18, bInst.indexOf('ram') !== -1 ? 0x3B8F63 : 0x1E2C26, cExploded ? 0.92 : 0.58, 0.52, cExploded ? 0.72 : 0.22);
              addToonBox(1.75, 0.48, 0.24, bInst.indexOf('gpu') !== -1 ? 0xEE8B47 : 0x1E2C26, -0.08, cExploded ? -0.78 : -0.48, cExploded ? 0.85 : 0.26);
            } else {
              addToonBox(2.1, 1.45, 0.18, 0x4C89C8, -0.4, cExploded ? 0.45 : 0.15, -0.2);
              addToonBox(1.05, 2.1, 1.25, 0x3B8F63, cExploded ? 1.85 : 1.55, -0.05, 0);
            }
          }
        }
        rig.rotation.y = state.angleRad;
        renderer.render(scene, camera);
      };

      state.threeActive = true;
      glCanvas.classList.add('active');
      updateHud();
    } catch (_) {
      state.threeActive = false;
    }
  };

  applyTheme();
  updateHud();
  window.requestAnimationFrame(renderFrame);
})();
</script>
<script async src="https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js" onload="window.__PC_COACH_TRY_THREE__&&window.__PC_COACH_TRY_THREE__()" onerror="window.__PC_COACH_THREE_ABORT__&&window.__PC_COACH_THREE_ABORT__()"></script>
</body>
</html>`;
}
