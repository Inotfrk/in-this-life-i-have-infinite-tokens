import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';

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

test('buildToonSceneHtml supports dark themeMode, showLabels, explodedStep, highlightedErrors, beepEvent, course hotspots, and single valid inline script', () => {
  const proEnhancedSnap: ToonSceneSnapshot = {
    ...sampleProSnapshot('Pro <Toon> & "Dark"'),
    themeMode: 'dark',
    showLabels: true,
    exploded: true,
    explodedStep: 2,
    highlightedErrors: ['cpu', 'gpu'],
    soundEnabled: true,
    beepEvent: { seq: 3, kind: 'alarm' },
  };
  const html = buildToonSceneHtml(proEnhancedSnap);

  // Embedded snapshot preserves all new flags
  assert.ok(html.includes('"themeMode":"dark"'));
  assert.ok(html.includes('"showLabels":true'));
  assert.ok(html.includes('"exploded":true'));
  assert.ok(html.includes('"explodedStep":2'));
  assert.ok(html.includes('"highlightedErrors":["cpu","gpu"]'));
  assert.ok(html.includes('"soundEnabled":true'));
  assert.ok(html.includes('"beepEvent":{"seq":3,"kind":"alarm"}'));

  // Renderer contains handlers for theme, labels, exploded step, error rings, sound beep, and course rear hotspots
  for (const marker of [
    'isDarkMode',
    'applyTheme',
    'PRO_EXPLODE_OFFSETS',
    'isActiveExplodeStep',
    'isHighlightedError',
    'drawFocusOrErrorRing',
    'playToonBeep',
    'course-pc-hdmi',
    'course-pc-dp',
    'course-console-hdmi',
    'course-console-dp',
    'course-console-power',
  ]) {
    assert.ok(html.includes(marker), `Expected renderer marker ${marker}`);
  }

  // Strictly 1 inline script block and valid JS syntax under vm.Script
  const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(inlineScripts.length, 1);
  new vm.Script(inlineScripts[0][1]);

  // Course console snapshot with XSS payload in case/lesson compiles cleanly too
  const courseConsoleHtml = buildToonSceneHtml({
    ...sampleCourseSnapshot(),
    themeMode: 'dark',
    showLabels: true,
    exploded: true,
    soundEnabled: false,
    course: {
      placedDesk: ['monitor', 'host'],
      labelledDesk: ['host'],
      connectScene: 'console',
      connectLinks: [{ cable: 'hdmi', from: 'console', to: 'monitor' }],
      consolePowered: true,
      carePowered: false,
      carePlugged: false,
      careZones: { top: 'clean', mid: 'clean', bottom: 'clean' },
      buildInstalled: ['cpu', 'ram', 'gpu'],
    },
  });
  const courseScripts = [...courseConsoleHtml.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(courseScripts.length, 1);
  new vm.Script(courseScripts[0][1]);
});

test('beepEvent received while soundEnabled is false updates lastBeepSeq and does not replay when soundEnabled turns true', () => {
  const baseSnap: ToonSceneSnapshot = {
    ...sampleProSnapshot(),
    soundEnabled: false,
  };
  const html = buildToonSceneHtml(baseSnap);
  const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(inlineScripts.length, 1);

  let oscCount = 0;
  const noop = () => {};
  const fakeCtx2d = {
    save: noop,
    restore: noop,
    setTransform: noop,
    clearRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    arcTo: noop,
    arc: noop,
    ellipse: noop,
    quadraticCurveTo: noop,
    fill: noop,
    stroke: noop,
    setLineDash: noop,
    measureText: () => ({ width: 40 }),
    fillText: noop,
  };
  const makeEl = () => ({
    style: {} as Record<string, string>,
    classList: { add: noop },
    clientWidth: 640,
    clientHeight: 420,
    width: 640,
    height: 420,
    textContent: '',
    getContext: () => fakeCtx2d,
    getBoundingClientRect: () => ({ left: 0, top: 0 }),
    addEventListener: noop,
  });
  const fakeWindow: Record<string, unknown> = {
    devicePixelRatio: 1,
    innerWidth: 640,
    innerHeight: 420,
    requestAnimationFrame: noop,
    addEventListener: noop,
    AudioContext: function FakeAudioContext() {
      return {
        state: 'running',
        currentTime: 0,
        destination: {},
        createOscillator: () => {
          oscCount += 1;
          return {
            type: 'sine',
            frequency: { setValueAtTime: noop },
            connect: noop,
            start: noop,
            stop: noop,
          };
        },
        createGain: () => ({
          gain: { setValueAtTime: noop, exponentialRampToValueAtTime: noop },
          connect: noop,
        }),
      };
    },
  };
  fakeWindow.window = fakeWindow;

  const sandbox = {
    window: fakeWindow,
    document: {
      documentElement: { style: {} as Record<string, string> },
      body: { style: {} as Record<string, string> },
      getElementById: () => makeEl(),
    },
    setTimeout: () => 1,
    clearTimeout: noop,
  };

  vm.runInNewContext(inlineScripts[0][1], sandbox);
  const update = fakeWindow.__PC_COACH_UPDATE__ as (payload: unknown) => void;
  assert.equal(typeof update, 'function');

  // 1. Beep event arrives while muted -> must NOT play, but MUST record seq=10
  update({
    snapshot: {
      ...baseSnap,
      soundEnabled: false,
      beepEvent: { seq: 10, kind: 'alarm' },
    },
  });
  assert.equal(oscCount, 0);

  // 2. Unmute later with the SAME seq=10 -> must NOT replay stale muted beep
  update({
    snapshot: {
      ...baseSnap,
      soundEnabled: true,
      beepEvent: { seq: 10, kind: 'alarm' },
    },
  });
  assert.equal(oscCount, 0);

  // 3. New beep seq=11 while unmuted -> MUST play once
  update({
    snapshot: {
      ...baseSnap,
      soundEnabled: true,
      beepEvent: { seq: 11, kind: 'ok' },
    },
  });
  assert.equal(oscCount, 1);
});
