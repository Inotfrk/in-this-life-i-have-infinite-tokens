import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BINS,
  BUILD_INFO,
  BUILD_PARTS,
  BUILD_SLOTS,
  CABLES,
  CARD_INFO,
  CARDS,
  DESK_DEVICES,
  DESK_SLOTS,
  DEVICES,
  LESSONS,
  SCENES,
  TOOLS,
  ZONES,
  applyCourseAction,
  createCourseState,
  getCourseCompletion,
  getCourseProgress,
  getPortState,
  type CourseAction,
  type CourseState,
} from '../src/domain/courseMachine.ts';

function runActions(
  initial: CourseState,
  actions: ReadonlyArray<CourseAction>,
) {
  let state = initial;
  let lastFeedback = initial.feedback;
  for (const action of actions) {
    const res = applyCourseAction(state, action);
    state = res.state;
    lastFeedback = res.feedback;
  }
  return { state, feedback: lastFeedback };
}

const INTRO_DONE_ACTIONS: CourseAction[] = [
  { type: 'intro-pick', id: 'monitor' },
  { type: 'intro-place', slot: 'monitor' },
  { type: 'intro-pick', id: 'host' },
  { type: 'intro-place', slot: 'host' },
  { type: 'intro-pick', id: 'keyboard' },
  { type: 'intro-place', slot: 'keyboard' },
  { type: 'intro-pick', id: 'mouse' },
  { type: 'intro-place', slot: 'mouse' },
  { type: 'intro-pick-label', device: 'monitor' },
  { type: 'intro-label', label: 'monitor' },
  { type: 'intro-pick-label', device: 'host' },
  { type: 'intro-label', label: 'host' },
  { type: 'intro-pick-label', device: 'keyboard' },
  { type: 'intro-label', label: 'keyboard' },
  { type: 'intro-pick-label', device: 'mouse' },
  { type: 'intro-label', label: 'mouse' },
  { type: 'intro-pick-card', id: 'cpu' },
  { type: 'intro-drop-card', bin: 'compute' },
  { type: 'intro-pick-card', id: 'ram' },
  { type: 'intro-drop-card', bin: 'memory' },
  { type: 'intro-pick-card', id: 'gpu' },
  { type: 'intro-drop-card', bin: 'graphics' },
  { type: 'intro-pick-card', id: 'storage' },
  { type: 'intro-drop-card', bin: 'longterm' },
];

const CONNECT_DONE_ACTIONS: CourseAction[] = [
  { type: 'connect-cable', cable: 'hdmi' },
  { type: 'connect-port', device: 'pc', port: 'hdmi' },
  { type: 'connect-port', device: 'monitor', port: 'hdmi' },
  { type: 'connect-scene', scene: 'console' },
  { type: 'connect-cable', cable: 'hdmi' },
  { type: 'connect-port', device: 'console', port: 'hdmi' },
  { type: 'connect-port', device: 'monitor', port: 'hdmi' },
];

const CARE_DONE_ACTIONS: CourseAction[] = [
  { type: 'care-power' },
  { type: 'care-unplug' },
  { type: 'care-tool', tool: 'microfiber' },
  { type: 'care-strength', strength: 'light' },
  { type: 'care-wipe', zone: 'top' },
  { type: 'care-wipe', zone: 'mid' },
  { type: 'care-wipe', zone: 'bottom' },
  { type: 'care-stow' },
];

const BUILD_DONE_ACTIONS: CourseAction[] = [
  { type: 'build-select', part: 'cpu' },
  { type: 'build-place', slot: 'cpu' },
  { type: 'build-select', part: 'ram' },
  { type: 'build-place', slot: 'ram' },
  { type: 'build-select', part: 'gpu' },
  { type: 'build-place', slot: 'gpu' },
];

test('courseMachine exports required constants and initial state starts incomplete', () => {
  assert.equal(LESSONS.length, 4);
  assert.equal(DESK_DEVICES.length, 4);
  assert.equal(DESK_SLOTS.length, 4);
  assert.equal(CARDS.length, 4);
  assert.equal(BINS.length, 4);
  assert.equal(BUILD_PARTS.length, 3);
  assert.equal(BUILD_SLOTS.length, 3);
  assert.equal(ZONES.length, 3);
  assert.ok(DEVICES.laptop);
  assert.ok(CARD_INFO.cpu);
  assert.ok(CABLES.hdmi && CABLES.dp);
  assert.ok(SCENES.pc && SCENES.console);
  assert.ok(TOOLS.microfiber && TOOLS.spray && TOOLS.paper && TOOLS.corrosive);
  assert.equal(BUILD_INFO.cpu.price, '示意价格：未设定');

  const state = createCourseState();
  assert.equal(state.lesson, 'intro');
  assert.deepEqual(getCourseCompletion(state), {
    intro: false,
    connect: false,
    care: false,
    build: false,
    all: false,
  });
  assert.equal(state.care.powered, true);
  assert.equal(state.care.plugged, true);
  for (const zone of ZONES) {
    assert.equal(state.care.zones[zone.id], 'dirty');
  }
});

test('Stage 1 intro: requires placement, labels, and card bins; rejects laptop distractor & wrong slots', () => {
  const initial = createCourseState();

  // Laptop distractor rejected
  const laptopPick = applyCourseAction(initial, { type: 'intro-pick', id: 'laptop' });
  const laptopPlace = applyCourseAction(laptopPick.state, { type: 'intro-place', slot: 'host' });
  assert.equal(laptopPlace.feedback.kind, 'error');
  assert.equal(Object.keys(laptopPlace.state.intro.desk).length, 0);

  // Wrong desk slot rejected
  const hostPick = applyCourseAction(initial, { type: 'intro-pick', id: 'host' });
  const wrongSlot = applyCourseAction(hostPick.state, { type: 'intro-place', slot: 'monitor' });
  assert.equal(wrongSlot.feedback.kind, 'error');
  assert.equal(wrongSlot.state.intro.desk.monitor, undefined);
  assert.equal(wrongSlot.state.intro.picked, null);

  // Label before placement rejected
  const unplacedLabel = applyCourseAction(initial, { type: 'intro-pick-label', device: 'monitor' });
  assert.equal(unplacedLabel.feedback.kind, 'error');

  // Placement only is not complete
  const placed = runActions(initial, INTRO_DONE_ACTIONS.slice(0, 8));
  assert.equal(getCourseCompletion(placed.state).intro, false);

  // Wrong label rejected
  const pickLabel = applyCourseAction(placed.state, { type: 'intro-pick-label', device: 'host' });
  const wrongLabel = applyCourseAction(pickLabel.state, { type: 'intro-label', label: 'monitor' });
  assert.equal(wrongLabel.feedback.kind, 'error');
  assert.equal(wrongLabel.state.intro.labels.host, undefined);

  // Labels without cards is not complete
  const labelled = runActions(placed.state, INTRO_DONE_ACTIONS.slice(8, 16));
  assert.equal(getCourseCompletion(labelled.state).intro, false);

  // Wrong card bin rejected & does not increment count
  const pickCard = applyCourseAction(labelled.state, { type: 'intro-pick-card', id: 'ram' });
  const wrongBin = applyCourseAction(pickCard.state, { type: 'intro-drop-card', bin: 'compute' });
  assert.equal(wrongBin.feedback.kind, 'error');
  assert.equal(wrongBin.state.intro.counts.compute, 0);

  // All three sub-tasks complete intro
  const completed = runActions(labelled.state, INTRO_DONE_ACTIONS.slice(16));
  assert.equal(getCourseCompletion(completed.state).intro, true);
  assert.equal(getCourseCompletion(completed.state).all, false);
});

test('Stage 2 connect: isolates pc and console scenes, rejects DP in HDMI, and supports unplug/reset', () => {
  const initial = createCourseState();

  // Connect PC scene only
  const pcOnly = runActions(initial, CONNECT_DONE_ACTIONS.slice(0, 3));
  assert.equal(getPortState(pcOnly.state, 'pc', 'pc', 'hdmi'), 'hdmi');
  assert.equal(getPortState(pcOnly.state, 'pc', 'monitor', 'hdmi'), 'hdmi');
  assert.equal(getPortState(pcOnly.state, 'console', 'console', 'hdmi'), null);
  assert.equal(getPortState(pcOnly.state, 'console', 'monitor', 'hdmi'), null);
  assert.equal(getCourseCompletion(pcOnly.state).connect, false);

  // Switch to console and try DP into HDMI-only port
  const dpReject = runActions(pcOnly.state, [
    { type: 'connect-scene', scene: 'console' },
    { type: 'connect-cable', cable: 'dp' },
    { type: 'connect-port', device: 'console', port: 'hdmi' },
  ]);
  assert.equal(dpReject.feedback.kind, 'error');
  assert.equal(getPortState(dpReject.state, 'console', 'console', 'hdmi'), null);

  // Complete both scenes
  const bothDone = runActions(pcOnly.state, CONNECT_DONE_ACTIONS.slice(3));
  assert.equal(getCourseCompletion(bothDone.state).connect, true);

  // Unplug console monitor port clears both ends and drops completion
  const unplugged = applyCourseAction(bothDone.state, {
    type: 'connect-port',
    device: 'monitor',
    port: 'hdmi',
  });
  assert.equal(getPortState(unplugged.state, 'console', 'monitor', 'hdmi'), null);
  assert.equal(getPortState(unplugged.state, 'console', 'console', 'hdmi'), null);
  assert.equal(getPortState(unplugged.state, 'pc', 'pc', 'hdmi'), 'hdmi');
  assert.equal(getCourseCompletion(unplugged.state).connect, false);

  // connect-reset clears only active scene
  const resetConsole = applyCourseAction(bothDone.state, { type: 'connect-reset' });
  assert.equal(getPortState(resetConsole.state, 'console', 'console', 'hdmi'), null);
  assert.equal(getPortState(resetConsole.state, 'pc', 'pc', 'hdmi'), 'hdmi');
});

test('Stage 2 connect extensions: USB inspection, scene unplug, console power, and non-gating completion', () => {
  let state = createCourseState();
  assert.equal(state.connect.consolePowered, false);
  assert.deepEqual(state.connect.usbChecked, {});

  // Inspecting USB items records usbChecked without gating connect completion
  for (const item of ['usb-a', 'usb-c-video', 'usb-c-power'] as const) {
    const res = applyCourseAction(state, { type: 'connect-inspect-usb', item });
    assert.equal(res.feedback.kind, 'ok');
    assert.equal(res.state.connect.usbChecked[item], true);
    state = res.state;
  }

  // Invalid USB item rejected
  const badUsb = applyCourseAction(state, {
    type: 'connect-inspect-usb',
    item: 'usb-invalid',
  } as unknown as CourseAction);
  assert.equal(badUsb.feedback.kind, 'error');

  // Toggle console power on & off
  const pwrOn = applyCourseAction(state, { type: 'connect-toggle-console-power' });
  assert.equal(pwrOn.feedback.kind, 'ok');
  assert.equal(pwrOn.state.connect.consolePowered, true);
  const pwrOff = applyCourseAction(pwrOn.state, { type: 'connect-toggle-console-power' });
  assert.equal(pwrOff.feedback.kind, 'info');
  assert.equal(pwrOff.state.connect.consolePowered, false);

  // Inspecting USB + toggling console power alone NEVER completes connect
  assert.equal(getCourseCompletion(pwrOn.state).connect, false);
  assert.deepEqual(getCourseProgress(pwrOn.state).counts.connect, [0, 2]);

  // Conversely, connecting PC + console HDMI completes connect even if consolePowered=false and usbChecked={}
  const pureConnect = runActions(createCourseState(), CONNECT_DONE_ACTIONS).state;
  assert.equal(pureConnect.connect.consolePowered, false);
  assert.deepEqual(pureConnect.connect.usbChecked, {});
  assert.equal(getCourseCompletion(pureConnect).connect, true);
  assert.deepEqual(getCourseProgress(pureConnect).counts.connect, [2, 2]);

  // connect-unplug-scene clears only the specified scene, even when viewing the other scene
  const unplugPcWhileOnConsole = applyCourseAction(pureConnect, {
    type: 'connect-unplug-scene',
    scene: 'pc',
  });
  assert.equal(unplugPcWhileOnConsole.feedback.kind, 'info');
  assert.equal(getPortState(unplugPcWhileOnConsole.state, 'pc', 'pc', 'hdmi'), null);
  assert.equal(getPortState(unplugPcWhileOnConsole.state, 'console', 'console', 'hdmi'), 'hdmi');
  assert.equal(getCourseCompletion(unplugPcWhileOnConsole.state).connect, false);

  // connect-reset in console scene clears consolePowered too
  const poweredConsole = applyCourseAction(pureConnect, { type: 'connect-toggle-console-power' }).state;
  assert.equal(poweredConsole.connect.scene, 'console');
  assert.equal(poweredConsole.connect.consolePowered, true);
  const resetConsole = applyCourseAction(poweredConsole, { type: 'connect-reset' }).state;
  assert.equal(resetConsole.connect.consolePowered, false);
});

test('Stage 3 care: enforces safety order, error states, undo, and reset', () => {
  const initial = createCourseState();

  // Cannot unplug or pick tool while powered on
  const unplugLive = applyCourseAction(initial, { type: 'care-unplug' });
  assert.equal(unplugLive.feedback.kind, 'error');
  const toolLive = applyCourseAction(initial, { type: 'care-tool', tool: 'microfiber' });
  assert.equal(toolLive.feedback.kind, 'error');

  // Happy path completes care
  const clean = runActions(initial, CARE_DONE_ACTIONS);
  assert.equal(getCourseCompletion(clean.state).care, true);
  assert.equal(clean.state.care.stowed, true);

  // Base safe state: powered off, unplugged, microfiber
  const baseSafe = runActions(initial, CARE_DONE_ACTIONS.slice(0, 3)).state;

  // Heavy pressure marks zone and prevents completion; light wipe recovers
  const heavyWipe = runActions(baseSafe, [
    { type: 'care-strength', strength: 'heavy' },
    { type: 'care-wipe', zone: 'top' },
  ]);
  assert.equal(heavyWipe.feedback.kind, 'error');
  assert.equal(heavyWipe.state.care.zones.top, 'mark');
  assert.equal(getCourseCompletion(heavyWipe.state).care, false);

  const recovered = runActions(heavyWipe.state, [
    { type: 'care-strength', strength: 'light' },
    { type: 'care-wipe', zone: 'top' },
  ]);
  assert.equal(recovered.state.care.zones.top, 'clean');

  // Spray causes water state
  const sprayWipe = runActions(baseSafe, [
    { type: 'care-tool', tool: 'spray' },
    { type: 'care-strength', strength: 'light' },
    { type: 'care-wipe', zone: 'mid' },
  ]);
  assert.equal(sprayWipe.feedback.kind, 'error');
  assert.equal(sprayWipe.state.care.zones.mid, 'water');

  // Paper causes mark state
  const paperWipe = runActions(baseSafe, [
    { type: 'care-tool', tool: 'paper' },
    { type: 'care-strength', strength: 'light' },
    { type: 'care-wipe', zone: 'bottom' },
  ]);
  assert.equal(paperWipe.feedback.kind, 'error');
  assert.equal(paperWipe.state.care.zones.bottom, 'mark');

  // Corrosive causes hazard state
  const corrosiveWipe = runActions(baseSafe, [
    { type: 'care-tool', tool: 'corrosive' },
    { type: 'care-strength', strength: 'light' },
    { type: 'care-wipe', zone: 'top' },
  ]);
  assert.equal(corrosiveWipe.feedback.kind, 'error');
  assert.equal(corrosiveWipe.state.care.zones.top, 'hazard');

  // Undo reverts wipe and power/unplug steps; live-wipe sets hazard
  const preppedThenUndoneToLive = runActions(baseSafe, [
    { type: 'care-strength', strength: 'light' },
    { type: 'care-undo' }, // reverts unplugged -> true
    { type: 'care-undo' }, // reverts powered -> true
    { type: 'care-wipe', zone: 'top' },
  ]);
  assert.equal(preppedThenUndoneToLive.feedback.kind, 'error');
  assert.equal(preppedThenUndoneToLive.state.care.zones.top, 'hazard');

  // Undo wipe restores previous zone status
  const undoneWipe = applyCourseAction(preppedThenUndoneToLive.state, { type: 'care-undo' });
  assert.equal(undoneWipe.state.care.zones.top, 'dirty');

  // care-reset restores initial care defaults
  const resetCare = applyCourseAction(clean.state, { type: 'care-reset' });
  assert.equal(resetCare.state.care.powered, true);
  assert.equal(resetCare.state.care.plugged, true);
  assert.equal(resetCare.state.care.zones.top, 'dirty');
  assert.equal(getCourseCompletion(resetCare.state).care, false);
});

test('Stage 4 build: slot matching, remove, undo, reset, and full course progress', () => {
  const initial = createCourseState();

  // Wrong slot rejected
  const wrongSlot = runActions(initial, [
    { type: 'build-select', part: 'ram' },
    { type: 'build-place', slot: 'cpu' },
  ]);
  assert.equal(wrongSlot.feedback.kind, 'error');
  assert.equal(wrongSlot.state.build.installed.ram, undefined);

  // Two parts placed -> undo reverts only most recent
  const twoPlaced = runActions(initial, BUILD_DONE_ACTIONS.slice(0, 4)).state;
  const undone = applyCourseAction(twoPlaced, { type: 'build-undo' });
  assert.equal(undone.state.build.installed.cpu, true);
  assert.equal(undone.state.build.installed.ram, undefined);

  // Remove installed part
  const removed = applyCourseAction(undone.state, { type: 'build-remove', part: 'cpu' });
  assert.equal(removed.state.build.installed.cpu, undefined);

  // build-reset clears installed parts
  const built = runActions(initial, BUILD_DONE_ACTIONS).state;
  assert.equal(getCourseCompletion(built).build, true);
  const buildReset = applyCourseAction(built, { type: 'build-reset' });
  assert.equal(getCourseCompletion(buildReset.state).build, false);
  assert.deepEqual(buildReset.state.build.installed, {});

  // Complete all 4 stages
  const allDone = runActions(initial, [
    ...INTRO_DONE_ACTIONS,
    ...CONNECT_DONE_ACTIONS,
    ...CARE_DONE_ACTIONS,
    ...BUILD_DONE_ACTIONS,
  ]).state;
  assert.deepEqual(getCourseCompletion(allDone), {
    intro: true,
    connect: true,
    care: true,
    build: true,
    all: true,
  });
  const progress = getCourseProgress(allDone);
  assert.deepEqual(progress.done, getCourseCompletion(allDone));
  assert.deepEqual(progress.counts.build, [3, 3]);

  // Reset all clears all completion
  const resetAll = applyCourseAction(allDone, { type: 'reset', lesson: 'all' });
  assert.equal(getCourseCompletion(resetAll.state).all, false);
});

test('courseMachine strict immutability and zero skip/answer bypasses', () => {
  const before = createCourseState();
  const snapshot = JSON.stringify(before);

  const bogusActions = [
    { type: 'skip' },
    { type: 'skip-stage' },
    { type: 'finish' },
    { type: 'answer', correct: true },
    { type: 'complete', lesson: 'intro' },
    { type: 'read-guide' },
  ];

  for (const bogus of bogusActions) {
    const res = applyCourseAction(before, bogus);
    assert.equal(res.feedback.kind, 'error');
    assert.deepEqual(getCourseCompletion(res.state), {
      intro: false,
      connect: false,
      care: false,
      build: false,
      all: false,
    });
  }

  // Switching lessons never grants completion
  const switched = runActions(before, [
    { type: 'lesson', id: 'connect' },
    { type: 'lesson', id: 'care' },
    { type: 'lesson', id: 'build' },
    { type: 'lesson', id: 'intro' },
  ]);
  assert.equal(getCourseCompletion(switched.state).all, false);

  // Original state was never mutated
  assert.equal(JSON.stringify(before), snapshot);
});
