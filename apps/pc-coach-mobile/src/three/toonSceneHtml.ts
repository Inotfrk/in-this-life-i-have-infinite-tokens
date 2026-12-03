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

export interface ToonSceneSnapshot {
  mode: ToonSceneMode;
  face: CaseFace;
  lesson?: LessonId;
  course?: {
    placedDesk: string[];
    labelledDesk: string[];
    connectScene: ConnectSceneId;
    connectLinks: Array<{ cable: CableId; from: string; to: string }>;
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
  var INK = '#2A2721';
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
    threeSync: null
  };

  var c2d = document.getElementById('c2d');
  var ctx = c2d.getContext('2d');
  var glCanvas = document.getElementById('gl-canvas');
  var hudEngine = document.getElementById('hud-engine');
  var hudFace = document.getElementById('hud-face');
  var hudTip = document.getElementById('hud-tip');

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
    ctx.save();
    ctx.font = '700 11px -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif';
    var tw = ctx.measureText(text).width;
    var w = tw + 14;
    var h = 22;
    var rx = x - w / 2;
    var ry = y - h / 2;
    ctx.fillStyle = bg || '#FFFDF7';
    ctx.strokeStyle = INK;
    ctx.lineWidth = 2;
    drawRoundedRect(rx, ry, w, h, 8);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = textColor || INK;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text, x, y + 0.5);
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
    var g = getProGeometry(state.snapshot);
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

    var cx = w * 0.5;
    var cy = h * 0.53;
    var scale = Math.min(w, h) / 6.2;
    var angle = state.angleRad;
    var faces = [];

    if (!state.threeActive) {
      ctx.save();
      ctx.fillStyle = 'rgba(42, 39, 33, 0.14)';
      ctx.beginPath();
      ctx.ellipse(cx, cy + (caseH * 0.55) * scale, caseW * 0.55 * scale, 14, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    drawPrism(faces, {
      x: 0, y: 0, z: -0.18, w: caseW, h: caseH, d: caseD * 0.72,
      color: g.caseColor, angle: angle, cx: cx, cy: cy, scale: scale,
      hotspotId: 'case-body', actionType: 'toggle-flip', priority: 1
    });

    var showingRear = angle > Math.PI * 0.5;

    if (!showingRear) {
      if (hasCat('motherboard')) {
        drawPrism(faces, {
          x: -0.15, y: 0.25, z: 0.35, w: caseW * 0.62, h: caseH * 0.56, d: 0.16,
          color: '#2F5D45', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.1
        });
      }
      if (hasCat('cpu')) {
        drawPrism(faces, {
          x: -0.22, y: 0.58, z: 0.46, w: 0.52, h: 0.52, d: 0.14,
          color: '#D4A84F', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.2
        });
      }
      if (hasCat('cooler')) {
        var cDeg = pro.coolerDeg || 0;
        var coolerCol = cDeg === 0 ? '#4C89C8' : cDeg === 180 ? '#D9534F' : '#F6C851';
        drawPrism(faces, {
          x: -0.22, y: 0.58, z: 0.66, w: 0.72, h: 0.72, d: 0.34,
          color: coolerCol, angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.35
        });
      }
      if (hasCat('ram')) {
        drawPrism(faces, {
          x: 0.35, y: 0.58, z: 0.48, w: 0.16, h: 0.72, d: 0.16,
          color: '#3B8F63', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.25
        });
        drawPrism(faces, {
          x: 0.55, y: 0.58, z: 0.48, w: 0.16, h: 0.72, d: 0.16,
          color: '#F6C851', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.25
        });
      }
      if (hasGpu) {
        drawPrism(faces, {
          x: -0.05, y: -0.15, z: 0.62, w: caseW * 0.66, h: 0.38, d: 0.44,
          color: '#EE8B47', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.35
        });
      }
      if (hasCat('storage')) {
        drawPrism(faces, {
          x: 0.78, y: -0.58, z: 0.44, w: 0.42, h: 0.52, d: 0.12,
          color: '#4C89C8', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.2
        });
      }
      if (hasCat('psu')) {
        var psuBad = pro.psuDeg === 180;
        drawPrism(faces, {
          x: -0.35, y: -caseH * 0.35, z: 0.38, w: 1.25, h: 0.68, d: 0.62,
          color: psuBad ? '#D9534F' : '#4C525C', angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.25
        });
      }

      drawPrism(faces, {
        x: 0, y: 0, z: 0.96, w: caseW * 0.94, h: caseH * 0.92, d: 0.06,
        color: 'rgba(206, 232, 245, 0.26)', opacity: 0.26, outline: false, sheen: true,
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.8
      });
    } else {
      var rz = -caseD * 0.46;
      var mbPlugged = wiring.displayCableTarget === 'motherboard';
      drawPrism(faces, {
        x: -0.78, y: caseH * 0.20, z: rz, w: 0.62, h: 1.05, d: 0.14,
        color: mbPlugged ? (hasGpu ? '#EE8B47' : '#3B8F63') : '#A8B2BC',
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.5,
        hotspotId: 'rear-mb-io', actionType: 'set-display-motherboard', priority: 10
      });

      var gpuPlugged = wiring.displayCableTarget === 'gpu';
      drawPrism(faces, {
        x: -0.15, y: -0.15, z: rz, w: 1.25, h: 0.38, d: 0.16,
        color: gpuPlugged && hasGpu ? '#3B8F63' : hasGpu ? '#4C89C8' : '#7D868F',
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.55,
        hotspotId: 'rear-gpu-port', actionType: 'set-display-gpu', priority: 11
      });

      drawPrism(faces, {
        x: 0.82, y: 0.18, z: rz, w: 0.48, h: 0.42, d: 0.16,
        color: wiring.frontPanelPowerWired ? '#3B8F63' : '#D9534F',
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.55,
        hotspotId: 'rear-front-panel', actionType: 'toggle-front-panel-power', priority: 11
      });

      drawPrism(faces, {
        x: -0.58, y: -caseH * 0.34, z: rz, w: 0.56, h: 0.42, d: 0.18,
        color: wiring.psuCordPlugged ? '#3B8F63' : '#6B6356',
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.55,
        hotspotId: 'rear-psu-inlet', actionType: 'toggle-psu-cord', priority: 12
      });

      drawPrism(faces, {
        x: 0.25, y: -caseH * 0.34, z: rz, w: 0.44, h: 0.36, d: 0.18,
        color: wiring.psuSwitchOn ? '#3B8F63' : '#D9534F',
        angle: angle, cx: cx, cy: cy, scale: scale, depthBias: 0.55,
        hotspotId: 'rear-psu-switch', actionType: 'toggle-psu-switch', priority: 12
      });
    }

    flushFaces(faces);

    if (!showingRear) {
      drawTag(ff + ' 机箱 · 点击翻转', cx, cy - (caseH * 0.58) * scale, '#FFFDF7');
      if (pro.postBooted) {
        drawTag('✅ 点亮成功', cx + caseW * 0.28 * scale, cy + caseH * 0.44 * scale, '#E4F6EB', '#226142');
      }
    } else {
      var pMb = project(rotY({ x: -0.78, y: caseH * 0.20, z: -caseD * 0.52 }, angle), cx, cy, scale);
      var pGpu = project(rotY({ x: -0.15, y: -0.15, z: -caseD * 0.52 }, angle), cx, cy, scale);
      var pFp = project(rotY({ x: 0.82, y: 0.18, z: -caseD * 0.52 }, angle), cx, cy, scale);
      var pInlet = project(rotY({ x: -0.58, y: -caseH * 0.34, z: -caseD * 0.52 }, angle), cx, cy, scale);
      var pSwitch = project(rotY({ x: 0.25, y: -caseH * 0.34, z: -caseD * 0.52 }, angle), cx, cy, scale);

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
    var cx = w * 0.5;
    var cy = h * 0.56;
    var scale = Math.min(w, h) / 6.0;
    var faces = [];

    drawPrism(faces, {
      x: 0, y: -1.35, z: 0, w: 5.4, h: 0.25, d: 2.8,
      color: '#DCB98A', angle: 0, cx: cx, cy: cy, scale: scale
    });

    if (lesson === 'intro') {
      var placed = course.placedDesk || [];
      var labelled = course.labelledDesk || [];
      drawPrism(faces, {
        x: -0.4, y: 0.15, z: -0.2, w: 2.1, h: 1.45, d: 0.18,
        color: placed.indexOf('monitor') !== -1 ? '#4C89C8' : '#E0D6C2',
        opacity: placed.indexOf('monitor') !== -1 ? 1 : 0.45,
        angle: 0, cx: cx, cy: cy, scale: scale
      });
      drawPrism(faces, {
        x: 1.55, y: -0.05, z: 0, w: 1.05, h: 2.1, d: 1.25,
        color: placed.indexOf('host') !== -1 ? '#3B8F63' : '#E0D6C2',
        opacity: placed.indexOf('host') !== -1 ? 1 : 0.45,
        angle: state.angleRad, cx: cx, cy: cy, scale: scale,
        hotspotId: 'case-body', actionType: 'toggle-flip', priority: 2
      });
      drawPrism(faces, {
        x: -0.4, y: -1.05, z: 0.72, w: 1.65, h: 0.14, d: 0.58,
        color: placed.indexOf('keyboard') !== -1 ? '#F6C851' : '#E0D6C2',
        opacity: placed.indexOf('keyboard') !== -1 ? 1 : 0.45,
        angle: 0, cx: cx, cy: cy, scale: scale
      });
      drawPrism(faces, {
        x: 0.75, y: -1.05, z: 0.72, w: 0.38, h: 0.14, d: 0.52,
        color: placed.indexOf('mouse') !== -1 ? '#EE8B47' : '#E0D6C2',
        opacity: placed.indexOf('mouse') !== -1 ? 1 : 0.45,
        angle: 0, cx: cx, cy: cy, scale: scale
      });
      flushFaces(faces);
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
      if (showingRear) {
        drawPrism(faces, {
          x: 1.25, y: 0.1, z: -0.7, w: 0.55, h: 0.55, d: 0.16,
          color: '#F6C851', angle: state.angleRad, cx: cx, cy: cy, scale: scale,
          hotspotId: 'rear-gpu-port', actionType: 'set-display-gpu', priority: 10
        });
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
      drawPrism(faces, { x: 0, y: 0.72, z: 0.08, w: 2.45, h: 0.52, d: 0.08, color: zoneColor(zones.top), angle: 0, cx: cx, cy: cy, scale: scale });
      drawPrism(faces, { x: 0, y: 0.15, z: 0.08, w: 2.45, h: 0.52, d: 0.08, color: zoneColor(zones.mid), angle: 0, cx: cx, cy: cy, scale: scale });
      drawPrism(faces, { x: 0, y: -0.42, z: 0.08, w: 2.45, h: 0.52, d: 0.08, color: zoneColor(zones.bottom), angle: 0, cx: cx, cy: cy, scale: scale });
      flushFaces(faces);
      drawTag(course.carePowered ? '⚡ 电源未关' : course.carePlugged ? '🔌 插头未拔' : '✅ 已断电安全', cx, 52, course.carePowered || course.carePlugged ? '#FCEBE9' : '#E4F6EB');
    } else {
      var inst = course.buildInstalled || [];
      drawPrism(faces, { x: 0, y: 0.05, z: 0, w: 2.75, h: 2.45, d: 0.22, color: '#2F5D45', angle: 0, cx: cx, cy: cy, scale: scale });
      drawPrism(faces, { x: -0.45, y: 0.52, z: 0.22, w: 0.75, h: 0.75, d: 0.18, color: inst.indexOf('cpu') !== -1 ? '#F6C851' : '#1E2C26', angle: 0, cx: cx, cy: cy, scale: scale });
      drawPrism(faces, { x: 0.58, y: 0.52, z: 0.22, w: 0.42, h: 0.95, d: 0.18, color: inst.indexOf('ram') !== -1 ? '#3B8F63' : '#1E2C26', angle: 0, cx: cx, cy: cy, scale: scale });
      drawPrism(faces, { x: -0.08, y: -0.48, z: 0.26, w: 1.75, h: 0.48, d: 0.24, color: inst.indexOf('gpu') !== -1 ? '#EE8B47' : '#1E2C26', angle: 0, cx: cx, cy: cy, scale: scale });
      flushFaces(faces);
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
      var outlineMat = new THREE.MeshBasicMaterial({ color: 0x2A2721, side: THREE.BackSide, depthWrite: true });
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

      function addToonBox(w, h, d, hexInt, x, y, z, opacity) {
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

            addToonBox(cw, ch, cd * 0.72, hexToInt(g.caseColor, 0xEFE6D2), 0, 0, -0.18);
            if (hasCat('motherboard')) addToonBox(cw * 0.62, ch * 0.56, 0.16, 0x2F5D45, -0.15, 0.25, 0.35);
            if (hasCat('cpu')) addToonBox(0.52, 0.52, 0.14, 0xD4A84F, -0.22, 0.58, 0.46);
            if (hasCat('cooler')) {
              var cHex = pro.coolerDeg === 0 ? 0x4C89C8 : pro.coolerDeg === 180 ? 0xD9534F : 0xF6C851;
              addToonBox(0.72, 0.72, 0.34, cHex, -0.22, 0.58, 0.66);
            }
            if (hasCat('ram')) {
              addToonBox(0.16, 0.72, 0.16, 0x3B8F63, 0.35, 0.58, 0.48);
              addToonBox(0.16, 0.72, 0.16, 0xF6C851, 0.55, 0.58, 0.48);
            }
            if (hasGpu) addToonBox(cw * 0.66, 0.38, 0.44, 0xEE8B47, -0.05, -0.15, 0.62);
            if (hasCat('storage')) addToonBox(0.42, 0.52, 0.12, 0x4C89C8, 0.78, -0.58, 0.44);
            if (hasCat('psu')) addToonBox(1.25, 0.68, 0.62, pro.psuDeg === 180 ? 0xD9534F : 0x4C525C, -0.35, -ch * 0.35, 0.38);

            // Rear wiring face elements
            var rz = -cd * 0.46;
            addToonBox(0.62, 1.05, 0.14, wiring.displayCableTarget === 'motherboard' ? (hasGpu ? 0xEE8B47 : 0x3B8F63) : 0xA8B2BC, -0.78, ch * 0.20, rz);
            addToonBox(1.25, 0.38, 0.16, wiring.displayCableTarget === 'gpu' && hasGpu ? 0x3B8F63 : hasGpu ? 0x4C89C8 : 0x7D868F, -0.15, -0.15, rz);
            addToonBox(0.48, 0.42, 0.16, wiring.frontPanelPowerWired ? 0x3B8F63 : 0xD9534F, 0.82, 0.18, rz);
            addToonBox(0.56, 0.42, 0.18, wiring.psuCordPlugged ? 0x3B8F63 : 0x6B6356, -0.58, -ch * 0.34, rz);
            addToonBox(0.44, 0.36, 0.18, wiring.psuSwitchOn ? 0x3B8F63 : 0xD9534F, 0.25, -ch * 0.34, rz);

            // Tempered glass front panel (opacity < 0.9 skips BackSide outline)
            addToonBox(cw * 0.94, ch * 0.92, 0.06, 0xCEE8F5, 0, 0, 0.96, 0.26);
          } else {
            var course = snap.course || {};
            var lesson = snap.lesson || 'intro';
            addToonBox(5.4, 0.25, 2.8, 0xDCB98A, 0, -1.35, 0);
            if (lesson === 'connect') {
              addToonBox(1.9, 1.4, 0.25, 0x4C89C8, -1.25, 0.15, 0);
              var isCon = course.connectScene === 'console';
              addToonBox(isCon ? 1.45 : 1.15, isCon ? 0.75 : 2.15, 1.25, isCon ? 0xEE8B47 : 0x3B8F63, 1.25, -0.05, 0);
            } else if (lesson === 'care') {
              addToonBox(2.8, 1.95, 0.2, 0x3D434B, 0, 0.15, -0.1);
            } else if (lesson === 'build') {
              addToonBox(2.75, 2.45, 0.22, 0x2F5D45, 0, 0.05, 0);
            } else {
              addToonBox(2.1, 1.45, 0.18, 0x4C89C8, -0.4, 0.15, -0.2);
              addToonBox(1.05, 2.1, 1.25, 0x3B8F63, 1.55, -0.05, 0);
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

  updateHud();
  window.requestAnimationFrame(renderFrame);
})();
</script>
<script async src="https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.min.js" onload="window.__PC_COACH_TRY_THREE__&&window.__PC_COACH_TRY_THREE__()" onerror="window.__PC_COACH_THREE_ABORT__&&window.__PC_COACH_THREE_ABORT__()"></script>
</body>
</html>`;
}
