import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';

import {
  TOON_VERT, TOON_FRAG, OUTLINE_VERT, OUTLINE_FRAG, SKY_VERT, SKY_FRAG,
  FLOOR_VERT, FLOOR_FRAG, GRADE_SHADER, SHARED, toonMaterial, outlineMaterial
} from '../src/shaders.js';

test('toon shader：硬分段 + 排线 + 轮廓光 + 卡通高光', () => {
  assert.match(TOON_VERT, /vNormalW/);
  assert.match(TOON_VERT, /gl_Position/);
  assert.match(TOON_FRAG, /uniform float uSteps/);
  assert.match(TOON_FRAG, /floor\(clamp\(ndl/);
  assert.match(TOON_FRAG, /uHatch/);
  assert.match(TOON_FRAG, /uRim/);
  assert.match(TOON_FRAG, /uSpecular/);
  assert.match(TOON_FRAG, /gl_FrontFacing/);
  assert.match(TOON_FRAG, /gl_FragColor/);
});

test('outline shader：屏幕空间偏移，近大远小不变粗', () => {
  assert.match(OUTLINE_VERT, /uThickness/);
  assert.match(OUTLINE_VERT, /uResolution/);
  assert.match(OUTLINE_VERT, /normalMatrix/);
  assert.match(OUTLINE_VERT, /clip\.w/);
  assert.match(OUTLINE_FRAG, /uColor/);
});

test('天空 / 地面 / 后处理都有必需的 uniform', () => {
  for (const key of ['uTop', 'uHorizon', 'uBottom', 'uSunDir', 'uTime']) {
    assert.match(SKY_FRAG, new RegExp('uniform .* ' + key + ';'));
  }
  assert.match(SKY_VERT, /vDir/);
  assert.match(FLOOR_FRAG, /uA/);
  assert.match(FLOOR_FRAG, /uB/);
  assert.match(FLOOR_FRAG, /uFogNear/);
  assert.match(FLOOR_VERT, /vWorldPos/);
  for (const key of ['tDiffuse', 'uResolution', 'uTime', 'uVignette', 'uGrain']) {
    assert.ok(GRADE_SHADER.uniforms[key], '后处理缺少 ' + key);
  }
});

test('toonMaterial：同参数复用、共享灯光 uniform', () => {
  const a = toonMaterial(0xff8844);
  const b = toonMaterial(0xff8844);
  assert.equal(a, b, '同颜色同参数只建一个材质');
  assert.equal(a.uniforms.uLightDir, SHARED.uLightDir, '所有材质共享灯光方向');
  assert.equal(a.uniforms.uFillDir, SHARED.uFillDir);
  assert.ok(a.uniforms.uColor.value.isColor);
  assert.equal(a.uniforms.uSteps.value, 3);
  assert.equal(a.isShaderMaterial, true);

  const c = toonMaterial(0xff8844, { steps: 4 });
  assert.notEqual(c, a, '不同阶数要另建材质');
  assert.equal(c.uniforms.uSteps.value, 4);
});

test('outlineMaterial：按颜色/厚度复用，背光面 + 可调透明度', () => {
  const a = outlineMaterial(0x101010, 1.5);
  const b = outlineMaterial(0x101010, 1.5);
  assert.equal(a, b);
  assert.equal(a.side, THREE.BackSide);
  assert.equal(a.uniforms.uThickness.value, 1.5);
  assert.equal(a.uniforms.uResolution, SHARED.uResolution);
  const thick = outlineMaterial(0xffd479, 2.4, 1);
  assert.equal(thick.uniforms.uThickness.value, 2.4);
  assert.equal(thick.transparent, false);
});

test('shader 源码不含 ES module / 模板占位符等打包残留', () => {
  for (const source of [TOON_VERT, TOON_FRAG, OUTLINE_VERT, OUTLINE_FRAG, SKY_VERT, SKY_FRAG, FLOOR_VERT, FLOOR_FRAG, GRADE_SHADER.vertexShader, GRADE_SHADER.fragmentShader]) {
    assert.equal(typeof source, 'string');
    assert.doesNotMatch(source, /\$\{/);
    assert.doesNotMatch(source, /import |export /);
  }
});
