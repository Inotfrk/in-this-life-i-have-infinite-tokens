import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLATFORM_CONTRACT_VERSION,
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
    summary: { completedSteps: 3, totalSteps: 3, completed: true, label: '3/3 案例' },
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
