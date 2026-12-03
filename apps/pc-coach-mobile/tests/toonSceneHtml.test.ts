import test from 'node:test';
import assert from 'node:assert/strict';

import { buildToonSceneHtml, type ToonSceneSnapshot } from '../src/three/toonSceneHtml.ts';

function sampleProSnapshot(caseName = 'Lian Li O11 Dynamic EVO'): ToonSceneSnapshot {
  return {
    mode: 'pro',
    face: 'front',
    pro: {
      caseProfile: {
        id: 'case-lianli-o11d',
        name: caseName,
        formFactor: 'ATX',
        gpuMaxMM: 420,
        coolerMaxMM: 167,
        dimensionsMM: [465, 285, 459],
        colorHex: '#3A3F47',
      },
      installedCategories: ['case', 'motherboard', 'cpu', 'cooler', 'ram', 'gpu', 'storage', 'psu'],
      hasDiscreteGpu: true,
      coolerDeg: 0,
      psuDeg: 0,
      wiring: {
        psuCordPlugged: true,
        psuSwitchOn: true,
        displayCableTarget: 'gpu',
        frontPanelPowerWired: true,
      },
      postBooted: true,
    },
  };
}

function sampleCourseSnapshot(): ToonSceneSnapshot {
  return {
    mode: 'course',
    face: 'rear',
    lesson: 'connect',
    course: {
      placedDesk: ['monitor', 'host'],
      labelledDesk: ['host'],
      connectScene: 'pc',
      connectLinks: [{ cable: 'hdmi', from: 'pc', to: 'monitor' }],
      carePowered: true,
      carePlugged: true,
      careZones: { top: 'dirty', mid: 'dirty', bottom: 'dirty' },
      buildInstalled: ['cpu'],
    },
  };
}

test('buildToonSceneHtml emits 3渲2 Three.js markers, Canvas2D fallback, async loader, and update hook', () => {
  const html = buildToonSceneHtml(sampleProSnapshot());

  // 3渲2 Three.js markers
  for (const marker of [
    'MeshToonMaterial',
    'NearestFilter',
    'BackSide',
    'OrthographicCamera',
  ]) {
    assert.ok(html.includes(marker), `Expected 3渲2 marker ${marker}`);
  }
  assert.match(html, /#FAF5E8/i);
  assert.match(html, /#2A2721/i);

  // Canvas2D immediate fallback + non-blocking async Three.js script
  assert.match(html, /<canvas/i);
  assert.ok(html.includes("getContext('2d')") || html.includes('getContext("2d")'));
  assert.match(html, /async/i);

  // Live update hook for WebView injectJavaScript without reload
  assert.ok(html.includes('window.__PC_COACH_UPDATE__'));

  // Rear wiring hotspots / flip support
  assert.ok(html.includes('rear-gpu-port'));
  assert.ok(html.includes('rear-psu-inlet'));
  assert.ok(html.includes('rear-psu-switch'));

  // Course mode builds cleanly too
  const courseHtml = buildToonSceneHtml(sampleCourseSnapshot());
  assert.ok(courseHtml.includes('window.__PC_COACH_UPDATE__'));
  assert.ok(courseHtml.includes('MeshToonMaterial'));
});

test('buildToonSceneHtml escapes </script> and special characters against XSS injection', () => {
  const maliciousName = '</script><script>alert("xss")</script>&<>\u2028\u2029';
  const html = buildToonSceneHtml(sampleProSnapshot(maliciousName));

  // Unescaped breakout must never appear
  assert.equal(html.includes('</script><script>alert'), false);
  assert.equal(html.includes('alert("xss")</script>'), false);

  // Escaped angle brackets must be present in embedded JSON
  assert.ok(html.includes('\\u003c/script\\u003e'));
  assert.ok(html.includes('\\u0026'));

  // Number of opening and closing script tags must remain balanced
  const openCount = (html.match(/<script\b/gi) ?? []).length;
  const closeCount = (html.match(/<\/script>/gi) ?? []).length;
  assert.ok(openCount >= 1);
  assert.equal(openCount, closeCount);
});
