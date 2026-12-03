import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';

import {
  createDeepSeekCoach,
  type CoachRequest,
} from '../src/ai/deepseekCoach.ts';
import { DEMO_BUILD_IDS, demoBuildParts } from '../src/domain/catalog.ts';
import {
  applyCourseAction,
  createCourseState,
  getCourseCompletion,
} from '../src/domain/courseMachine.ts';
import {
  applyProStudioAction,
  createProStudioState,
  evaluatePaste,
  runPostDiagnostics,
  thermalReport,
} from '../src/domain/proStudio.ts';
import {
  createCaseFlipState,
  stepCaseFlip,
  toggleCaseFlip,
} from '../src/three/caseFlip.ts';
import { buildToonSceneHtml } from '../src/three/toonSceneHtml.ts';

const APP_ROOT = fileURLToPath(new URL('..', import.meta.url));

function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const v of Object.values(value as Record<string, unknown>)) {
      deepFreeze(v);
    }
  }
  return value;
}

test('adversarial Pro-Studio: extreme paste values, cooler/CPU lifecycle, and rear display faults', () => {
  const parts = demoBuildParts();
  for (const val of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, -5, 999]) {
    const ev = evaluatePaste({ patternId: 'dot', amountMl: val, offsetCm: val, pressed: true });
    assert.ok(Number.isFinite(ev.amountMl) && Number.isFinite(ev.coverage) && Number.isFinite(ev.penaltyC));
    const tr = thermalReport({ parts, paste: ev });
    assert.ok(tr.cpuTemp !== null && Number.isFinite(tr.cpuTemp));

    const studio = createProStudioState(DEMO_BUILD_IDS);
    const setRes = applyProStudioAction(studio, {
      type: 'set-paste',
      patternId: 'cross',
      amountMl: val,
      offsetCm: val,
    });
    assert.ok(setRes.state.paste && Number.isFinite(setRes.state.paste.amountMl));
    assert.equal(setRes.feedback.text.includes('NaN'), false);
  }

  // Missing GPU + cable on 'gpu' -> never BOOT_OK, VGA LED lit
  const noGpuParts = { ...parts };
  delete noGpuParts.gpu;
  const noGpuPost = runPostDiagnostics({
    parts: noGpuParts,
    paste: { patternId: 'dot', amountMl: 0.1, offsetCm: 0, pressed: true, stale: false },
    wiring: { psuCordPlugged: true, psuSwitchOn: true, displayCableTarget: 'gpu', frontPanelPowerWired: true },
  });
  assert.equal(noGpuPost.booted, false);
  assert.notEqual(noGpuPost.stage, 'BOOT_OK');
  assert.equal(noGpuPost.debugLed, 'VGA');
});

test('adversarial courseMachine: deepFreeze immutability and rapid repeated taps', () => {
  let state = deepFreeze(createCourseState());
  for (let i = 0; i < 12; i += 1) {
    state = deepFreeze(applyCourseAction(state, { type: 'care-power' }).state);
  }
  assert.equal(state.care.powered, false);
  assert.equal(state.care.history.length, 1);

  for (const invalid of [
    { type: 'skip' },
    { type: 'answer' },
    { type: 'intro-pick', id: '__proto__' },
    { type: 'lesson', id: 'constructor' },
  ]) {
    const res = applyCourseAction(state, invalid);
    assert.equal(res.feedback.kind, 'error');
    assert.equal(getCourseCompletion(res.state).all, false);
    state = deepFreeze(res.state);
  }
});

test('adversarial caseFlip & toonSceneHtml: rapid oscillation bounds and vm.Script XSS validation', () => {
  let flip = toggleCaseFlip(createCaseFlipState('front'));
  for (let i = 0; i < 100; i += 1) {
    const dt = i % 5 === 0 ? 100000 : i % 5 === 1 ? -10 : i % 5 === 2 ? Number.NaN : i % 5 === 3 ? 0 : 16;
    flip = stepCaseFlip(flip, dt);
    assert.ok(Number.isFinite(flip.angleRad) && flip.angleRad >= 0 && flip.angleRad <= Math.PI);
    if (i % 3 === 0) {
      flip = toggleCaseFlip(flip);
    }
  }
  for (let i = 0; i < 200 && flip.isAnimating; i += 1) {
    flip = stepCaseFlip(flip, 16);
    assert.ok(flip.angleRad >= 0 && flip.angleRad <= Math.PI);
  }
  assert.equal(flip.isAnimating, false);
  assert.ok(flip.angleRad === 0 || flip.angleRad === Math.PI);

  const payload = '</script><script>alert(1)</script>\u2028\u2029&<>';
  const html = buildToonSceneHtml({
    mode: 'pro',
    face: 'front',
    lesson: payload as unknown as 'intro',
    pro: {
      caseProfile: {
        id: payload,
        name: payload,
        formFactor: 'ATX',
        gpuMaxMM: 400,
        coolerMaxMM: 160,
        dimensionsMM: [400, 200, 400],
        colorHex: '#fff;background:url(javascript:alert(1))',
      },
      installedCategories: ['case'],
      hasDiscreteGpu: false,
      coolerDeg: 0,
      psuDeg: 0,
      wiring: { psuCordPlugged: false, psuSwitchOn: false, displayCableTarget: 'none', frontPanelPowerWired: true },
      postBooted: false,
    },
  });
  assert.equal(html.includes('\u2028'), false);
  assert.equal(html.includes('\u2029'), false);
  const inlineScripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  assert.equal(inlineScripts.length, 1);
  new vm.Script(inlineScripts[0][1]);
});

test('adversarial DeepSeek coach: empty choices, malformed JSON, real AbortError timeout, and key redaction', async () => {
  const secretSk = ['sk', 'probeRegressionSecret001'].join('-');
  const secretCustom = 'custom-bearer-token-xyz-9876';
  const req: CoachRequest = { kind: 'qa', prompt: '测试故障排查' };

  const cEmpty = createDeepSeekCoach({
    apiKey: secretSk,
    fetchImpl: (async () => ({ ok: true, status: 200, json: async () => ({ choices: [] }) }) as Response) as typeof fetch,
  });
  const rEmpty = await cEmpty.askCoach(req);
  assert.equal(rEmpty.source, 'offline-fallback');

  const cMalformed = createDeepSeekCoach({
    apiKey: secretSk,
    fetchImpl: (async () => ({
      ok: true,
      status: 200,
      json: async () => {
        throw new SyntaxError(`Invalid JSON ${secretSk}`);
      },
    }) as unknown as Response) as typeof fetch,
  });
  const rMalformed = await cMalformed.askCoach(req);
  assert.equal(rMalformed.source, 'offline-fallback');
  assert.equal((rMalformed.fallbackReason ?? '').includes(secretSk), false);

  const cCustomErr = createDeepSeekCoach({
    apiKey: secretCustom,
    fetchImpl: (async () => {
      throw new Error(`Rejected with ${secretCustom}`);
    }) as typeof fetch,
  });
  const rCustomErr = await cCustomErr.askCoach(req);
  assert.equal(rCustomErr.source, 'offline-fallback');
  assert.equal((rCustomErr.fallbackReason ?? '').includes(secretCustom), false);

  const cTimeout = createDeepSeekCoach({
    apiKey: secretSk,
    timeoutMs: 20,
    fetchImpl: ((_url: unknown, init?: RequestInit) =>
      new Promise((_resolve, reject) => {
        init?.signal?.addEventListener('abort', () => {
          const e = new Error(`Aborted ${secretSk}`);
          e.name = 'AbortError';
          reject(e);
        });
      })) as typeof fetch,
  });
  const rTimeout = await cTimeout.askCoach(req);
  assert.equal(rTimeout.source, 'offline-fallback');
  assert.equal(rTimeout.fallbackReason, 'request-timeout');
  assert.equal(JSON.stringify(rTimeout).includes(secretSk), false);
});

test('static TSX coherence: all relative imports, named exports, package deps, and StyleSheet keys resolve', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'package.json'), 'utf8')) as {
    dependencies: Record<string, string>;
    devDependencies: Record<string, string>;
  };
  const declaredDeps = new Set([
    ...Object.keys(pkg.dependencies ?? {}),
    ...Object.keys(pkg.devDependencies ?? {}),
  ]);

  const tsxFiles = [
    path.join(APP_ROOT, 'App.tsx'),
    ...fs.readdirSync(path.join(APP_ROOT, 'src', 'screens')).filter((f) => f.endsWith('.tsx')).map((f) => path.join(APP_ROOT, 'src', 'screens', f)),
    ...fs.readdirSync(path.join(APP_ROOT, 'src', 'components')).filter((f) => f.endsWith('.tsx')).map((f) => path.join(APP_ROOT, 'src', 'components', f)),
  ];

  const exportPatterns = [
    /export\s+(?:async\s+)?function\s+([A-Za-z0-9_]+)/g,
    /export\s+(?:const|let|var|class|type|interface)\s+([A-Za-z0-9_]+)/g,
    /export\s*\{([^}]+)\}/g,
  ];

  for (const file of tsxFiles) {
    const src = fs.readFileSync(file, 'utf8');
    const rel = path.relative(APP_ROOT, file);

    // Import & export verification
    const importRe = /import\s+(?:type\s+)?([\s\S]*?)\s+from\s+['"]([^'"]+)['"]\s*;/g;
    let m: RegExpExecArray | null;
    while ((m = importRe.exec(src)) !== null) {
      const clause = m[1].trim();
      const spec = m[2].trim();
      if (spec.startsWith('.')) {
        const resolved = path.resolve(path.dirname(file), spec);
        assert.equal(fs.existsSync(resolved), true, `${rel}: missing relative import ${spec}`);
        const targetSrc = fs.readFileSync(resolved, 'utf8');
        const exported = new Set<string>();
        for (const re of exportPatterns) {
          re.lastIndex = 0;
          let em: RegExpExecArray | null;
          while ((em = re.exec(targetSrc)) !== null) {
            if (re === exportPatterns[2]) {
              for (const item of em[1].split(',')) {
                const clean = item.trim().replace(/^type\s+/, '');
                if (!clean) continue;
                const parts = clean.split(/\s+as\s+/);
                exported.add((parts[1] ?? parts[0]).trim());
              }
            } else {
              exported.add(em[1]);
            }
          }
        }
        const braceMatch = clause.match(/\{([\s\S]*)\}/);
        if (braceMatch) {
          for (const rawItem of braceMatch[1].split(',')) {
            const clean = rawItem.trim().replace(/^type\s+/, '');
            if (!clean) continue;
            const origName = clean.split(/\s+as\s+/)[0].trim();
            assert.equal(exported.has(origName), true, `${rel}: '${origName}' not exported by ${spec}`);
          }
        }
      } else {
        const pkgName = spec.startsWith('@') ? spec.split('/').slice(0, 2).join('/') : spec.split('/')[0];
        assert.equal(declaredDeps.has(pkgName), true, `${rel}: undeclared package '${pkgName}'`);
      }
    }

    // StyleSheet key verification
    const ssIdx = src.indexOf('StyleSheet.create({');
    if (ssIdx !== -1) {
      const ssBlock = src.slice(ssIdx);
      const definedKeys = new Set<string>();
      const keyRe = /^\s{2}([A-Za-z0-9_]+)\s*:\s*\{/gm;
      let km: RegExpExecArray | null;
      while ((km = keyRe.exec(ssBlock)) !== null) {
        definedKeys.add(km[1]);
      }
      const body = src.slice(0, ssIdx);
      const refRe = /\bstyles\.([A-Za-z0-9_]+)/g;
      let rm: RegExpExecArray | null;
      while ((rm = refRe.exec(body)) !== null) {
        assert.equal(definedKeys.has(rm[1]), true, `${rel}: missing StyleSheet key styles.${rm[1]}`);
      }
    }
  }
});
