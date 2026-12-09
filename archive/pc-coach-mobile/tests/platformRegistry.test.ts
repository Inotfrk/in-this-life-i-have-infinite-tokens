import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLATFORM_CONTRACT_VERSION,
  PLATFORM_MOCK_PROBES,
  PLATFORM_MODULE_ADAPTERS,
  PLATFORM_MODULES,
  applyPlatformAction,
  createPlatformSession,
  filterPlatformModules,
  validateModuleDescriptor,
  validateModuleManifest,
} from '../src/domain/platformRegistry.ts';

test('built-in 4-in-1 manifest satisfies v0.2 contract and strong-interaction rules', () => {
  assert.equal(PLATFORM_CONTRACT_VERSION, '0.2');
  assert.equal(PLATFORM_MODULES.length, 4);
  const res = validateModuleManifest(PLATFORM_MODULES);
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.deepEqual(
      res.modules.map((m) => m.id),
      ['hw-basic', 'hw-pro', 'sw-repair', 'pseudo-lab']
    );
  }
});

test('manifest validation rejects duplicate IDs, unsafe entries, missing accessibility, and weak/display-only modules', () => {
  const valid = PLATFORM_MODULES[0];

  const dup = validateModuleManifest([valid, valid]);
  assert.equal(dup.ok, false);
  if (!dup.ok) assert.equal(dup.code, 'DUPLICATE_ID');

  const badEntry = validateModuleDescriptor({ ...valid, entry: '../secret/etc/passwd' });
  assert.equal(badEntry.ok, false);
  if (!badEntry.ok) assert.equal(badEntry.code, 'UNSAFE_ENTRY');

  const remoteEntry = validateModuleDescriptor({ ...valid, entry: 'https://evil.example/app.js' });
  assert.equal(remoteEntry.ok, false);
  if (!remoteEntry.ok) assert.equal(remoteEntry.code, 'UNSAFE_ENTRY');

  const displayOnly = validateModuleDescriptor({
    ...valid,
    id: 'mock-slideshow',
    interaction: { ...valid.interaction, displayOnly: true },
  });
  assert.equal(displayOnly.ok, false);
  if (!displayOnly.ok) {
    assert.equal(displayOnly.code, 'WEAK_INTERACTION');
    assert.ok(displayOnly.message.includes('不满足强交互要求'));
  }

  const singleStep = validateModuleDescriptor({
    ...valid,
    id: 'mock-one-step',
    interaction: { ...valid.interaction, steps: [valid.interaction.steps[0]] },
  });
  assert.equal(singleStep.ok, false);
  if (!singleStep.ok) assert.equal(singleStep.code, 'WEAK_INTERACTION');
});

test('level filtering separates basic and advanced modules accurately', () => {
  assert.equal(filterPlatformModules(PLATFORM_MODULES, 'all').length, 4);
  const basic = filterPlatformModules(PLATFORM_MODULES, 'basic');
  assert.deepEqual(
    basic.map((m) => m.id),
    ['hw-basic', 'sw-repair']
  );
  const adv = filterPlatformModules(PLATFORM_MODULES, 'advanced');
  assert.deepEqual(
    adv.map((m) => m.id),
    ['hw-pro', 'pseudo-lab']
  );
});

test('session lifecycle isolates module exits/errors, retries cleanly, and blocks skip bypasses', () => {
  let s = createPlatformSession();
  assert.equal(s.lifecycle, 'idle');
  assert.equal(s.activeModuleId, null);

  s = applyPlatformAction(s, { type: 'enter-module', moduleId: 'sw-repair' });
  assert.equal(s.lifecycle, 'loading');
  assert.equal(s.activeModuleId, 'sw-repair');

  s = applyPlatformAction(s, { type: 'mark-ready', moduleId: 'sw-repair' });
  assert.equal(s.lifecycle, 'ready');

  s = applyPlatformAction(s, {
    type: 'simulate-error',
    code: 'MOCK_LOAD_ERR',
    message: '模拟资源加载失败',
  });
  assert.equal(s.lifecycle, 'error');
  assert.equal(s.lastError?.code, 'MOCK_LOAD_ERR');

  s = applyPlatformAction(s, { type: 'retry-module' });
  assert.equal(s.lifecycle, 'ready');
  assert.equal(s.lastError, null);

  // Unknown bypass action must not mutate state or complete module
  const beforeBypass = s;
  const afterBypass = applyPlatformAction(s, {
    type: 'skip',
  } as unknown as Parameters<typeof applyPlatformAction>[1]);
  assert.equal(afterBypass, beforeBypass);
  assert.equal(afterBypass.progressByModule['sw-repair'].completed, false);

  // Record genuine progress
  s = applyPlatformAction(s, {
    type: 'record-module-progress',
    moduleId: 'sw-repair',
    summary: { completedSteps: 6, totalSteps: 6, completed: true, label: '6/6 案例' },
  });
  assert.equal(s.lifecycle, 'completed');
  assert.equal(s.progressByModule['sw-repair'].completed, true);

  // Exit clears active module and error state without losing module mastery
  s = applyPlatformAction(s, { type: 'exit-module' });
  assert.equal(s.activeModuleId, null);
  assert.equal(s.lifecycle, 'idle');
  assert.equal(s.lastError, null);
  assert.equal(s.progressByModule['sw-repair'].completed, true);
});

test('session supports themeMode & soundEnabled toggles and initializes sw-repair at 0/6 案例', () => {
  let s = createPlatformSession();
  assert.equal(s.themeMode, 'light');
  assert.equal(s.soundEnabled, true);
  assert.equal(s.progressByModule['sw-repair'].totalSteps, 6);
  assert.equal(s.progressByModule['sw-repair'].label, '0/6 案例');

  s = applyPlatformAction(s, { type: 'toggle-theme-mode' });
  assert.equal(s.themeMode, 'dark');
  s = applyPlatformAction(s, { type: 'toggle-theme-mode' });
  assert.equal(s.themeMode, 'light');

  s = applyPlatformAction(s, { type: 'toggle-sound' });
  assert.equal(s.soundEnabled, false);
  s = applyPlatformAction(s, { type: 'toggle-sound' });
  assert.equal(s.soundEnabled, true);
});

test('PLATFORM_MODULE_ADAPTERS mount/dispatch/reset/dispose/getProgress work for all 4 modules', () => {
  // hw-basic
  const hwBasic = PLATFORM_MODULE_ADAPTERS['hw-basic'];
  let sBasic = hwBasic.mount();
  assert.equal(hwBasic.getProgress(sBasic).totalSteps, 4);
  sBasic = hwBasic.dispatch(sBasic, { type: 'lesson', id: 'build' });
  sBasic = hwBasic.dispatch(sBasic, { type: 'build-select', part: 'cpu' });
  sBasic = hwBasic.dispatch(sBasic, { type: 'build-place', slot: 'cpu' });
  assert.equal(sBasic.build.installed.cpu, true);
  sBasic = hwBasic.reset(sBasic);
  assert.equal(sBasic.build.installed.cpu, undefined);
  hwBasic.dispose();

  // hw-pro
  const hwPro = PLATFORM_MODULE_ADAPTERS['hw-pro'];
  let sPro = hwPro.mount();
  assert.equal(hwPro.getProgress(sPro).totalSteps, 3);
  sPro = hwPro.dispatch(sPro, { type: 'load-preset', preset: 'demo' });
  assert.equal(hwPro.getProgress(sPro).completedSteps, 2);
  sPro = hwPro.reset(sPro);
  assert.equal(hwPro.getProgress(sPro).completedSteps, 0);
  hwPro.dispose();

  // sw-repair
  const swRepair = PLATFORM_MODULE_ADAPTERS['sw-repair'];
  let sSw = swRepair.mount();
  assert.deepEqual(swRepair.getProgress(sSw), {
    completedSteps: 0,
    totalSteps: 6,
    completed: false,
    label: '0/6 案例',
  });
  sSw = swRepair.dispatch(sSw, { type: 'select-official-channel', channelId: 'official-site' });
  assert.equal(swRepair.getProgress(sSw).completedSteps, 1);
  sSw = swRepair.reset(sSw);
  assert.equal(swRepair.getProgress(sSw).completedSteps, 0);
  swRepair.dispose();

  // pseudo-lab
  const pseudoLab = PLATFORM_MODULE_ADAPTERS['pseudo-lab'];
  let sPseudo = pseudoLab.mount();
  assert.equal(pseudoLab.getProgress(sPseudo).completed, false);
  sPseudo = pseudoLab.dispatch(sPseudo, { type: 'create-file', name: 't.pseudo' });
  assert.equal(sPseudo.files.length, 2);
  sPseudo = pseudoLab.reset(sPseudo);
  assert.equal(sPseudo.files.length, 1);
  pseudoLab.dispose();
});

test('PLATFORM_MOCK_PROBES contains 1 valid mock probe and 3 negative contract probes', () => {
  assert.equal(PLATFORM_MOCK_PROBES.length, 4);

  const results = PLATFORM_MOCK_PROBES.map((probe) => validateModuleDescriptor(probe));
  assert.equal(results[0].ok, true);
  if (results[0].ok) {
    assert.equal(results[0].descriptor.id, 'mock-probe-valid');
    assert.equal(results[0].descriptor.isMock, true);
  }

  const expectedErrorCodes = ['WEAK_INTERACTION', 'UNSAFE_ENTRY', 'MISSING_FIELD'] as const;
  for (let i = 0; i < expectedErrorCodes.length; i += 1) {
    const res = results[i + 1];
    assert.equal(res.ok, false);
    if (!res.ok) {
      assert.equal(res.code, expectedErrorCodes[i]);
    }
  }
});
