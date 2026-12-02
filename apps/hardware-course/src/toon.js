/**
 * 把普通 three 场景树换成三渲二：自定义 toon 着色 + 屏幕空间等宽描边。
 *
 * 做法：遍历 Mesh，把 MeshStandardMaterial 换成 shaders.js 的 toonMaterial（保留颜色 /
 * 自发光 / 透明度），再给足够大的零件加一层反向外壳（同一份几何 + BackSide +
 * 屏幕空间法线偏移），得到干净的墨线轮廓。
 *
 * 约定：
 * - userData.noToon = true 的网格（屏幕、热区、天空、粒子）保持原材质；
 * - userData.noOutline = true 的网格不描边（省 draw call，例如很小的螺丝）；
 * - 描边外壳的 raycast 被禁用，不会挡住点选；
 * - 玻璃等透明材质保留原样（toon 画透明会脏）。
 */
import * as THREE from 'three';
import { toonMaterial, outlineMaterial } from './shaders.js';

const SKIP_TYPES = new Set(['Sprite', 'Points', 'Line', 'LineSegments']);

function sizeOf(geometry) {
  if (!geometry.boundingSphere) geometry.computeBoundingSphere();
  return geometry.boundingSphere?.radius ?? 0;
}

/**
 * 把 root 下所有 PBR 网格换成三渲二材质。
 * @param {THREE.Object3D} root
 * @param {{ steps?: number, thickness?: number, minRadius?: number, outlineColor?: number, outline?: boolean }} [options]
 */
export function celShade(root, options = {}) {
  const {
    steps = 3,
    thickness = 1.5,
    minRadius = 0.9,
    outlineColor = 0x171a1c,
    outline = true
  } = options;
  const hullMaterial = outline ? outlineMaterial(outlineColor, thickness) : null;
  let shaded = 0;
  let outlineCount = 0;

  root.traverse((node) => {
    if (!node.isMesh || SKIP_TYPES.has(node.type)) return;
    const source = node.material;
    if (!source || Array.isArray(source)) return;
    if (node.userData.noToon) return;
    if (source.userData?.noToon) return;

    const toonable = source.isMeshStandardMaterial || source.isMeshPhysicalMaterial || source.isMeshLambertMaterial;
    if (!toonable) return;
    if (source.transparent && source.opacity < 0.9) return;

    const material = toonMaterial(source.color, {
      steps,
      emissive: source.emissive ? source.emissive.getHex() : 0x000000,
      opacity: source.opacity,
      side: source.side,
      transparent: source.transparent
    });
    node.material = material;
    node.userData.toon = true;
    shaded += 1;

    if (!outline || node.userData.noOutline) return;
    const radius = sizeOf(node.geometry);
    if (radius < minRadius) return;
    const hull = new THREE.Mesh(node.geometry, hullMaterial);
    hull.userData.isOutline = true;
    hull.raycast = () => {};
    hull.castShadow = false;
    hull.receiveShadow = false;
    hull.renderOrder = -1;
    node.add(hull);
    node.userData.outlineMesh = hull;
    outlineCount += 1;
  });

  return { shaded, outlineCount };
}

/** 悬停高亮：换一层亮色外壳；传 null 恢复默认墨线 */
export function highlight(object, on, color = 0xffd479) {
  if (!object) return;
  const hull = object.userData.outlineMesh;
  if (!hull) return;
  if (!object.userData.baseOutline) {
    object.userData.baseOutline = hull.material;
  }
  hull.material = on
    ? outlineMaterial(color, 2.4, 1)
    : object.userData.baseOutline;
}
