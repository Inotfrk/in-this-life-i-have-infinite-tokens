/**
 * 三渲二 · 自定义 GLSL 管线（Hardware Guild）。
 *
 * 与 hardware-course 的 MeshToonMaterial 版本不同，这里全部是自己写的着色器：
 *
 * - toon：半兰伯特 → 硬分段（3~4 阶），阴影里叠屏幕空间排线，加卡通镜面高光与轮廓光；
 * - outline：反向外壳，按「屏幕像素」偏移法线（近大远小不会变粗），轮廓宽度可调；
 * - sky / floor：渐变天空 + 印刷网点、格纹地板 + 墨线，都是手写 shader；
 * - grade：后处理，暗角 + 纸面颗粒（EffectComposer 里的一步）；
 * - 泛光用 three 的 UnrealBloomPass，让屏幕、LED、指示灯真的有光晕。
 *
 * 颜色统一在 three 的工作色空间（线性）里计算，最后由 OutputPass 转回 sRGB。
 * 这些字符串是纯数据，可以在 node 里 import 做单测（不需要 WebGL）。
 */
import * as THREE from 'three';

// 供单测 / 自检使用的源码清单
export const TOON_VERT = /* glsl */`
varying vec3 vNormalW;
varying vec3 vWorldPos;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  vNormalW = normalize((modelMatrix * vec4(normal, 0.0)).xyz);
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const TOON_FRAG = /* glsl */`
uniform vec3 uColor;
uniform vec3 uShadowColor;
uniform vec3 uRimColor;
uniform vec3 uEmissive;
uniform vec3 uLightDir;
uniform vec3 uFillDir;
uniform float uSteps;
uniform float uRim;
uniform float uSpecular;
uniform float uHatch;
uniform float uOpacity;
uniform float uDither;

varying vec3 vNormalW;
varying vec3 vWorldPos;

void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vWorldPos);
  if (!gl_FrontFacing) N = -N;

  // 半兰伯特：背光面不会全黑，卡通片里才有信息
  float ndl = dot(N, normalize(uLightDir)) * 0.5 + 0.5;
  float steps = max(2.0, uSteps);
  float band = floor(clamp(ndl, 0.0, 0.999) * steps) / (steps - 1.0);

  // 主色 / 影色两段，中间用第二盏灯提一点侧面信息
  vec3 base = mix(uShadowColor, uColor, band);
  float fill = max(dot(N, normalize(uFillDir)), 0.0);
  base += uColor * fill * 0.12 * (0.4 + 0.6 * band);

  // 阴影里的印刷排线：屏幕空间斜线，越暗越密
  float lines = step(0.66, fract((gl_FragCoord.x + gl_FragCoord.y * 0.72) * 0.115));
  base = mix(base, base * 0.82, lines * (1.0 - band) * uHatch);

  // 卡通轮廓光：只留一条硬边，不要柔和渐变
  float rim = pow(1.0 - clamp(dot(N, V), 0.0, 1.0), 2.2);
  rim = smoothstep(0.42, 0.62, rim);
  base += uRimColor * rim * uRim;

  // 卡通高光：阈值化的 Blinn-Phong
  vec3 H = normalize(normalize(uLightDir) + V);
  float spec = pow(max(dot(N, H), 0.0), 46.0);
  spec = smoothstep(0.42, 0.58, spec) * uSpecular;
  base += vec3(spec);

  base += uEmissive;

  // 一点点抖动，避免大片纯色出现色带（不是噪点：幅度很小）
  float dither = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453);
  base += (dither - 0.5) * uDither;

  gl_FragColor = vec4(base, uOpacity);
}
`;

export const OUTLINE_VERT = /* glsl */`
uniform float uThickness;
uniform vec2 uResolution;

void main() {
  vec3 n = normalize(normal);
  vec4 clip = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  vec4 nClip = projectionMatrix * vec4(normalMatrix * n, 0.0);
  vec2 dir = nClip.xy;
  float len = length(dir);
  dir = len > 1e-5 ? dir / len : vec2(0.0);
  // 屏幕空间偏移：不管远近，轮廓都保持同样的像素宽度
  clip.xy += dir * (uThickness * 2.0 / max(uResolution, vec2(1.0))) * clip.w;
  gl_Position = clip;
}
`;

export const OUTLINE_FRAG = /* glsl */`
uniform vec3 uColor;
uniform float uOpacity;
void main() {
  gl_FragColor = vec4(uColor, uOpacity);
}
`;

export const SKY_VERT = /* glsl */`
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

export const SKY_FRAG = /* glsl */`
uniform vec3 uTop;
uniform vec3 uHorizon;
uniform vec3 uBottom;
uniform vec3 uSunColor;
uniform vec3 uSunDir;
uniform float uTime;

varying vec3 vDir;

void main() {
  vec3 d = normalize(vDir);
  float h = d.y;

  vec3 col = mix(uHorizon, uTop, pow(clamp(h, 0.0, 1.0), 0.72));
  col = mix(col, uBottom, pow(clamp(-h, 0.0, 1.0), 0.6));

  // 太阳：一个硬边圆盘 + 一圈软光
  float sun = max(dot(d, normalize(uSunDir)), 0.0);
  col += uSunColor * smoothstep(0.9965, 0.999, sun) * 1.6;
  col += uSunColor * pow(sun, 16.0) * 0.24;

  // 印刷网点：上半球稀疏的点，像漫画里的天空
  vec2 grid = floor(gl_FragCoord.xy / 7.0);
  float dotMask = step(0.72, fract(sin(dot(grid, vec2(127.1, 311.7)) + uTime * 0.02) * 43758.5453));
  float band = smoothstep(0.05, 0.55, h) * (1.0 - smoothstep(0.72, 1.0, h));
  col = mix(col, col * 1.06, dotMask * band * 0.35);

  gl_FragColor = vec4(col, 1.0);
}
`;

export const FLOOR_VERT = /* glsl */`
varying vec3 vWorldPos;
varying vec2 vUv;
void main() {
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorldPos = world.xyz;
  vUv = uv;
  gl_Position = projectionMatrix * viewMatrix * world;
}
`;

export const FLOOR_FRAG = /* glsl */`
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uInk;
uniform float uScale;
uniform vec3 uFogColor;
uniform float uFogNear;
uniform float uFogFar;

varying vec3 vWorldPos;
varying vec2 vUv;

void main() {
  vec2 p = vWorldPos.xz * uScale;
  vec2 cell = floor(p);
  vec2 f = abs(fract(p) - 0.5);

  float checker = mod(cell.x + cell.y, 2.0);
  vec3 col = mix(uA, uB, checker * 0.55);

  // 墨线：每一格的边
  float line = smoothstep(0.465, 0.5, max(f.x, f.y));
  col = mix(col, uInk, line * 0.55);

  // 大块套色格：每 4 格再压一层淡色，像印刷的分色版
  float big = mod(floor(cell.x / 4.0) + floor(cell.y / 4.0), 2.0);
  col = mix(col, col * 1.05, big * 0.25);

  float dist = length(cameraPosition - vWorldPos);
  float fog = smoothstep(uFogNear, uFogFar, dist);
  col = mix(col, uFogColor, fog);

  gl_FragColor = vec4(col, 1.0);
}
`;

export const GRADE_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uTime: { value: 0 },
    uVignette: { value: 0.85 },
    uGrain: { value: 0.022 }
  },
  vertexShader: /* glsl */`
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */`
    uniform sampler2D tDiffuse;
    uniform vec2 uResolution;
    uniform float uTime;
    uniform float uVignette;
    uniform float uGrain;

    varying vec2 vUv;

    void main() {
      vec3 color = texture2D(tDiffuse, vUv).rgb;

      // 暗角：中间亮、四角压暗，像插画纸张
      vec2 p = vUv - 0.5;
      float vig = smoothstep(0.95, 0.28, dot(p, p) * 2.1);
      color *= mix(1.0 - uVignette * 0.35, 1.0, vig);

      // 纸面颗粒：每帧变化很小，避免闪烁
      float grain = fract(sin(dot(vUv * uResolution + fract(uTime) * 60.0, vec2(12.9898, 78.233))) * 43758.5453);
      color += (grain - 0.5) * uGrain;

      gl_FragColor = vec4(color, 1.0);
    }
  `
};

// ---------------------------------------------------------------- 材质工厂

/** 全局共享的灯光 / 时间 uniform：所有 toon 材质引用同一个对象，世界改一次就全亮 */
export const SHARED = {
  uLightDir: { value: new THREE.Vector3(-0.45, 0.82, 0.36).normalize() },
  uFillDir: { value: new THREE.Vector3(0.55, 0.22, -0.62).normalize() },
  uTime: { value: 0 },
  uResolution: { value: new THREE.Vector2(1280, 720) }
};

const toonCache = new Map();

const shadowFor = (color) => color.clone().lerp(new THREE.Color(0x233246), 0.5).multiplyScalar(0.62);

/**
 * 卡通材质。颜色是 three 的 Color（已在线性工作色空间）。
 * 同一个颜色 + 参数只建一个材质，几百个零件共用。
 */
export function toonMaterial(color, options = {}) {
  const {
    steps = 3,
    rim = 0.55,
    rimColor = 0xfff0cf,
    specular = 0.28,
    hatch = 0.6,
    opacity = 1,
    emissive = 0x000000,
    side = THREE.FrontSide,
    shadow = null,
    transparent = false,
    dither = 0.018
  } = options;
  const base = color instanceof THREE.Color ? color : new THREE.Color(color);
  const key = [base.getHexString(), steps, rim, rimColor, specular, hatch, opacity, emissive, side, shadow, transparent]
    .join('|');
  if (toonCache.has(key)) return toonCache.get(key);

  const shadowColor = shadow === null ? shadowFor(base) : (shadow instanceof THREE.Color ? shadow : new THREE.Color(shadow));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: base.clone() },
      uShadowColor: { value: shadowColor },
      uRimColor: { value: new THREE.Color(rimColor) },
      uEmissive: { value: new THREE.Color(emissive) },
      uLightDir: SHARED.uLightDir,
      uFillDir: SHARED.uFillDir,
      uSteps: { value: steps },
      uRim: { value: rim },
      uSpecular: { value: specular },
      uHatch: { value: hatch },
      uOpacity: { value: opacity },
      uDither: { value: dither }
    },
    vertexShader: TOON_VERT,
    fragmentShader: TOON_FRAG,
    transparent,
    side
  });
  toonCache.set(key, material);
  return material;
}

const outlineCache = new Map();

/** 屏幕空间等宽的描边材质（反向外壳用） */
export function outlineMaterial(color = 0x1b1a18, thickness = 1.6, opacity = 0.92) {
  const key = [String(color), thickness, opacity].join('|');
  if (outlineCache.has(key)) return outlineCache.get(key);
  const material = new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uThickness: { value: thickness },
      uOpacity: { value: opacity },
      uResolution: SHARED.uResolution
    },
    vertexShader: OUTLINE_VERT,
    fragmentShader: OUTLINE_FRAG,
    side: THREE.BackSide,
    transparent: opacity < 1,
    depthWrite: true
  });
  outlineCache.set(key, material);
  return material;
}

/** 天空球材质 */
export function skyMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uTop: { value: new THREE.Color(0x274b63) },
      uHorizon: { value: new THREE.Color(0xf2c98f) },
      uBottom: { value: new THREE.Color(0x0b1620) },
      uSunColor: { value: new THREE.Color(0xfff2c8) },
      uSunDir: { value: new THREE.Vector3(-0.35, 0.42, -0.84).normalize() },
      uTime: SHARED.uTime
    },
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    side: THREE.BackSide,
    depthWrite: false
  });
}

/** 地面：格纹 + 墨线 + 雾化 */
export function floorMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: {
      uA: { value: new THREE.Color(0x2d4650) },
      uB: { value: new THREE.Color(0x36525c) },
      uInk: { value: new THREE.Color(0x101a21) },
      uScale: { value: 0.06 },
      uFogColor: { value: new THREE.Color(0x1b3444) },
      uFogNear: { value: 260 },
      uFogFar: { value: 760 }
    },
    vertexShader: FLOOR_VERT,
    fragmentShader: FLOOR_FRAG
  });
}

/** 清空材质缓存（重置 / 销毁时避免持有旧 GPU 资源） */
export function clearMaterialCache() {
  toonCache.forEach((material) => material.dispose());
  toonCache.clear();
  outlineCache.forEach((material) => material.dispose());
  outlineCache.clear();
}
