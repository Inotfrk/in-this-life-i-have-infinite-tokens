/**
 * 三渲二的底座：卡通分段着色 + 反向外壳描边。
 *
 * - 用 MeshToonMaterial + 一张 4 阶灰度贴图做硬分段明暗（不是渐变）；
 * - 描边用「反向外壳」：复制几何、BackSide、稍微放大，得到干净的卡通轮廓；
 * - 玻璃等透明材质保持原样，避免把侧后方的物体描成一片黑边。
 */
import * as THREE from 'three';

const gradientCache = new Map();

/** 四阶（或 n 阶）灰度贴图：NearestFilter 保证台阶是硬的 */
export function toonGradient(steps = 4) {
  if (gradientCache.has(steps)) return gradientCache.get(steps);
  const data = new Uint8Array(steps);
  for (let i = 0; i < steps; i += 1) data[i] = Math.round((i / (steps - 1)) * 255);
  const texture = new THREE.DataTexture(data, steps, 1, THREE.RedFormat);
  texture.minFilter = THREE.NearestFilter;
  texture.magFilter = THREE.NearestFilter;
  texture.generateMipmaps = false;
  texture.needsUpdate = true;
  gradientCache.set(steps, texture);
  return texture;
}

const outlineMaterials = new Map();

/** 描边材质按颜色缓存，避免几百个材质对象 */
export function outlineMaterial(color = 0x2a2721) {
  if (!outlineMaterials.has(color)) {
    outlineMaterials.set(color, new THREE.MeshBasicMaterial({
      color,
      side: THREE.BackSide,
      depthWrite: true
    }));
  }
  return outlineMaterials.get(color);
}

/**
 * 把一棵对象树换成三渲二材质，并按尺寸补描边。
 * @param {THREE.Object3D} root
 * @param {object} [options]
 * @param {number} [options.steps] 明暗阶数
 * @param {number} [options.minRadius] 小于这个包围球半径的零件不描边（省 draw call）
 * @param {number} [options.outlineColor]
 * @param {number} [options.thickness] 外壳放大比例
 * @param {boolean} [options.outline]
 */
export function celShade(root, options = {}) {
  const {
    steps = 4,
    minRadius = 0.35,
    outlineColor = 0x2a2721,
    thickness = 0.018,
    outline = true
  } = options;
  const gradientMap = toonGradient(steps);
  const outlineMat = outlineMaterial(outlineColor);
  let outlineCount = 0;

  root.traverse((node) => {
    if (!node.isMesh) return;
    const source = node.material;
    if (!source || Array.isArray(source)) return;

    // 透明材质（玻璃、光条）保留原样：toon 材质画透明会脏
    if (source.transparent && source.opacity < 0.9) return;
    if (!source.isMeshStandardMaterial && !source.isMeshPhysicalMaterial) return;

    node.material = new THREE.MeshToonMaterial({
      color: source.color.clone(),
      gradientMap,
      emissive: source.emissive ? source.emissive.clone() : new THREE.Color(0x000000),
      emissiveIntensity: source.emissiveIntensity ?? 1,
      side: source.side,
      transparent: source.transparent,
      opacity: source.opacity
    });

    if (!outline) return;
    const geometry = node.geometry;
    if (!geometry.boundingSphere) geometry.computeBoundingSphere();
    const radius = geometry.boundingSphere?.radius ?? 0;
    if (radius < minRadius) return;

    const hull = new THREE.Mesh(geometry, outlineMat);
    hull.scale.setScalar(1 + thickness);
    hull.castShadow = false;
    hull.receiveShadow = false;
    hull.userData.isOutline = true;
    node.add(hull);
    outlineCount += 1;
  });

  return { outlineCount };
}
