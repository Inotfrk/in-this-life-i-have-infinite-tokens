import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CATEGORIES,
  COMPACT_ITX_BUILD_IDS,
  DEMO_BUILD_IDS,
  PARTS,
  VENDORS,
  demoBuildParts,
  getCaseProfile,
  partById,
  partsByCategory,
  partsFiltered,
  type HardwarePart,
  type PartCategory,
} from '../src/domain/catalog.ts';
import {
  IDEAL_PASTE_ML,
  PASTE_PATTERNS,
  applyProStudioAction,
  checkCompatibility,
  createProStudioState,
  evaluatePaste,
  getHighlightedErrorCategories,
  isBuildComplete,
  runPostDiagnostics,
  scoreBuild,
  thermalReport,
  type CoolerOrientationDeg,
  type PasteState,
  type PsuOrientationDeg,
  type RearWiringState,
} from '../src/domain/proStudio.ts';

function validWiring(): RearWiringState {
  return {
    psuCordPlugged: true,
    psuSwitchOn: true,
    displayCableTarget: 'gpu',
    frontPanelPowerWired: true,
  };
}

function goodPaste(pressed = true, stale = false): PasteState {
  return {
    patternId: 'dot',
    amountMl: IDEAL_PASTE_ML,
    offsetCm: 0,
    pressed,
    stale,
  };
}

function requirePart(id: string): HardwarePart {
  const part = partById(id);
  assert.ok(part, `Expected catalog part ${id} to exist`);
  return part;
}

test('catalog exports 8 categories, 3 case profiles (ATX/mATX/ITX), and complete presets', () => {
  assert.equal(CATEGORIES.length, 8);
  assert.ok(VENDORS.length >= 10);
  assert.ok(PARTS.length >= 20);

  const byCat = partsByCategory();
  for (const cat of CATEGORIES) {
    assert.ok((byCat.get(cat.id)?.length ?? 0) >= 1, `Category ${cat.id} must have parts`);
  }

  const atxCase = getCaseProfile(requirePart('case-lianli-o11d'));
  const matxCase = getCaseProfile(requirePart('case-mesh-matx'));
  const itxCase = getCaseProfile(requirePart('case-itx-cube'));
  assert.equal(atxCase.formFactor, 'ATX');
  assert.equal(atxCase.gpuMaxMM, 420);
  assert.equal(atxCase.coolerMaxMM, 167);
  assert.equal(matxCase.formFactor, 'mATX');
  assert.equal(matxCase.gpuMaxMM, 320);
  assert.equal(matxCase.coolerMaxMM, 155);
  assert.equal(itxCase.formFactor, 'ITX');
  assert.equal(itxCase.gpuMaxMM, 255);
  assert.equal(itxCase.coolerMaxMM, 140);

  assert.ok(partById('mb-msi-b650m-matx'));
  assert.ok(partById('mb-asus-b760i-itx'));
  assert.ok(partsFiltered({ category: 'case' }).length >= 3);

  const demo = demoBuildParts();
  assert.equal(isBuildComplete(demo), true);
  assert.ok(DEMO_BUILD_IDS.case);
  assert.ok(COMPACT_ITX_BUILD_IDS.case);

  const itxState = applyProStudioAction(createProStudioState(), {
    type: 'load-preset',
    preset: 'compact-itx',
  }).state;
  assert.equal(isBuildComplete(itxState.parts), true);
});

test('compatibility engine allows selecting incompatible parts and flags all hard errors', () => {
  const base = demoBuildParts();

  const shortCooler = partsFiltered({ category: 'cooler' }).find(
    (c) => Number(c.metrics.heightMM) <= 140,
  ) ?? requirePart(COMPACT_ITX_BUILD_IDS.cooler);
  // ATX motherboard in ITX case -> form-factor-fit error
  const atxInItx: Partial<Record<PartCategory, HardwarePart>> = {
    ...base,
    case: requirePart('case-itx-cube'),
    motherboard: requirePart('mb-asus-b650e-f'),
    gpu: requirePart('gpu-nvidia-4060ti'),
    cooler: shortCooler,
  };
  const ffIssues = checkCompatibility(atxInItx);
  assert.ok(
    ffIssues.some((i) => i.level === 'error' && i.code === 'form-factor-fit'),
    'ATX board in ITX case must emit form-factor-fit error',
  );

  // Long GPU in ITX case -> gpu-length error
  const longGpuInItx: Partial<Record<PartCategory, HardwarePart>> = {
    ...base,
    case: requirePart('case-itx-cube'),
    motherboard: requirePart('mb-asus-b760i-itx'),
    cpu: requirePart('cpu-intel-14600k'),
    gpu: requirePart('gpu-nvidia-4070tis'), // 336mm > 255mm
  };
  const gpuIssues = checkCompatibility(longGpuInItx);
  assert.ok(
    gpuIssues.some((i) => i.level === 'error' && i.code === 'gpu-length'),
    '336mm GPU in 255mm ITX case must emit gpu-length error',
  );

  // Tall cooler in ITX case -> cooler-height error
  const tallCoolerInItx: Partial<Record<PartCategory, HardwarePart>> = {
    ...base,
    case: requirePart('case-itx-cube'),
    cooler: requirePart('cooler-noctua-nhd15'), // 165mm > 140mm
  };
  const coolerIssues = checkCompatibility(tallCoolerInItx);
  assert.ok(
    coolerIssues.some((i) => i.level === 'error' && i.code === 'cooler-height'),
    '165mm cooler in 140mm ITX case must emit cooler-height error',
  );

  // AM5 CPU on LGA1700 motherboard -> socket error
  const socketMismatch: Partial<Record<PartCategory, HardwarePart>> = {
    ...base,
    cpu: requirePart('cpu-amd-7800x3d'),
    motherboard: requirePart('mb-msi-b760-tomahawk'),
  };
  assert.ok(
    checkCompatibility(socketMismatch).some((i) => i.level === 'error' && i.code === 'socket'),
  );

  // DDR4 RAM on DDR5 motherboard -> ram-type error
  const ramMismatch: Partial<Record<PartCategory, HardwarePart>> = {
    ...base,
    ram: requirePart('ram-kingston-ddr4-3200'),
    motherboard: requirePart('mb-asus-b650e-f'),
  };
  assert.ok(
    checkCompatibility(ramMismatch).some((i) => i.level === 'error' && i.code === 'ram-type'),
  );

  // Insufficient PSU wattage -> psu-power error (4090 450W + 14900K 253W + 70W = 773W vs 650W)
  const underpowered: Partial<Record<PartCategory, HardwarePart>> = {
    ...base,
    motherboard: requirePart('mb-msi-b760-tomahawk'),
    cpu: requirePart('cpu-intel-14900k'),
    gpu: requirePart('gpu-nvidia-4090'),
    psu: requirePart('psu-seasonic-gx650'),
  };
  assert.ok(
    checkCompatibility(underpowered).some((i) => i.level === 'error' && i.code === 'psu-power'),
  );

  // ProStudioState allows storing incompatible selections via select-part
  let state = createProStudioState(DEMO_BUILD_IDS);
  state = applyProStudioAction(state, { type: 'select-part', partId: 'case-itx-cube' }).state;
  assert.equal(state.parts.case?.id, 'case-itx-cube');
  assert.equal(isBuildComplete(state.parts), false);
});

test('evaluatePaste sanitizes NaN/Infinity/negatives and cooler/CPU removal invalidates paste', () => {
  assert.ok(PASTE_PATTERNS.length >= 4);
  assert.equal(IDEAL_PASTE_ML, 0.1);

  const ideal = evaluatePaste({ patternId: 'dot', amountMl: 0.1, offsetCm: 0, pressed: true });
  assert.equal(ideal.quality, 'good');
  assert.ok(ideal.coverage > 0.85);

  const tooMuch = evaluatePaste({ patternId: 'cross', amountMl: 0.45, offsetCm: 0 });
  assert.ok(tooMuch.spill > 0);

  const badInputs = [
    { patternId: 'dot' as const, amountMl: Number.NaN, offsetCm: Number.NaN },
    { patternId: 'line' as const, amountMl: Number.POSITIVE_INFINITY, offsetCm: Number.NEGATIVE_INFINITY },
    { patternId: 'spread' as const, amountMl: -5, offsetCm: -2 },
  ];
  for (const input of badInputs) {
    const res = evaluatePaste(input);
    assert.ok(Number.isFinite(res.amountMl), 'amountMl must be finite');
    assert.ok(Number.isFinite(res.offsetCm), 'offsetCm must be finite');
    assert.ok(Number.isFinite(res.coverage), 'coverage must be finite');
    assert.ok(Number.isFinite(res.spill), 'spill must be finite');
    assert.ok(Number.isFinite(res.thickness), 'thickness must be finite');
    assert.ok(Number.isFinite(res.bubble), 'bubble must be finite');
    assert.ok(Number.isFinite(res.penaltyC), 'penaltyC must be finite');
    assert.ok(res.amountMl >= 0 && res.amountMl <= 0.5);
    assert.ok(res.offsetCm >= 0 && res.offsetCm <= 3);

    const therm = thermalReport({ parts: demoBuildParts(), paste: res });
    assert.ok(therm.cpuTemp !== null && Number.isFinite(therm.cpuTemp));
  }

  // Paste lifecycle: mounting cooler presses paste; removing cooler marks paste stale; removing CPU clears paste
  let state = createProStudioState(DEMO_BUILD_IDS);
  state = applyProStudioAction(state, { type: 'remove-part', category: 'cooler' }).state;
  state = applyProStudioAction(state, { type: 'set-paste', patternId: 'dot', amountMl: 0.1 }).state;
  assert.equal(state.paste?.pressed, false);
  assert.equal(state.paste?.stale, false);

  // Mount cooler -> paste becomes pressed
  state = applyProStudioAction(state, { type: 'select-part', partId: 'cooler-noctua-nhd15' }).state;
  assert.equal(state.paste?.pressed, true);
  assert.equal(state.paste?.stale, false);

  // Remove cooler -> pressed paste becomes stale and unpressed
  state = applyProStudioAction(state, { type: 'remove-part', category: 'cooler' }).state;
  assert.ok(state.paste !== null);
  assert.equal(state.paste?.pressed, false);
  assert.equal(state.paste?.stale, true);

  // Re-mounting cooler without fresh paste keeps paste stale and triggers THERMAL_THROTTLE on POST
  state = applyProStudioAction(state, { type: 'select-part', partId: 'cooler-noctua-nhd15' }).state;
  assert.equal(state.paste?.stale, true);
  const postStale = runPostDiagnostics({
    parts: state.parts,
    paste: state.paste,
    coolerDeg: state.coolerDeg,
    psuDeg: state.psuDeg,
    wiring: validWiring(),
  });
  assert.equal(postStale.booted, false);
  assert.equal(postStale.stage, 'THERMAL_THROTTLE');

  // Removing CPU clears paste to null
  state = applyProStudioAction(state, { type: 'remove-part', category: 'cpu' }).state;
  assert.equal(state.paste, null);
});

test('cooler and PSU orientation thermal penalties and scoreBuild FPS/score calculations', () => {
  const parts = demoBuildParts();
  const paste = goodPaste(true, false);

  const t0 = thermalReport({ parts, paste, coolerDeg: 0, psuDeg: 0 });
  const t90 = thermalReport({ parts, paste, coolerDeg: 90, psuDeg: 0 });
  const t180 = thermalReport({ parts, paste, coolerDeg: 180, psuDeg: 0 });
  const t270 = thermalReport({ parts, paste, coolerDeg: 270, psuDeg: 0 });
  const tPsuChoked = thermalReport({ parts, paste, coolerDeg: 0, psuDeg: 180 });

  assert.ok(t0.cpuTemp !== null && t90.cpuTemp !== null && t180.cpuTemp !== null && t270.cpuTemp !== null);
  assert.equal(t90.cpuTemp - t0.cpuTemp, 4);
  assert.equal(t270.cpuTemp - t0.cpuTemp, 6);
  assert.equal(t180.cpuTemp - t0.cpuTemp, 8);
  assert.ok(tPsuChoked.issues.length > t0.issues.length, 'Choked PSU 180° must emit a thermal warning');

  const score = scoreBuild(parts);
  assert.ok(score.total >= 0 && score.total <= 100);
  assert.ok(score.gaming >= 0 && score.gaming <= 100);
  assert.ok(score.productivity >= 0 && score.productivity <= 100);
  assert.ok(score.fps.fhd > score.fps.qhd && score.fps.qhd > score.fps.uhd && score.fps.uhd > 0);
  assert.ok(score.load.total > 0 && score.load.recommendedPsu >= score.load.total);
  assert.ok(['入门', '主流', '主流偏高', '高端', '旗舰'].includes(score.tier));

  // Imbalanced build emits bottleneck
  const imbalanced = scoreBuild({
    ...parts,
    cpu: requirePart('cpu-amd-7600'),
    gpu: requirePart('gpu-nvidia-4090'),
  });
  assert.ok(imbalanced.bottlenecks.length >= 1);
});

test('runPostDiagnostics covers NO_POWER, POST_ERROR, NO_DISPLAY, THERMAL_THROTTLE, and BOOT_OK', () => {
  const parts = demoBuildParts();
  const paste = goodPaste(true, false);

  // 1. NO_POWER variants
  for (const wiringOverride of [
    { psuCordPlugged: false },
    { psuSwitchOn: false },
    { frontPanelPowerWired: false },
  ]) {
    const res = runPostDiagnostics({
      parts,
      paste,
      wiring: { ...validWiring(), ...wiringOverride },
    });
    assert.equal(res.booted, false);
    assert.equal(res.stage, 'NO_POWER');
    assert.equal(res.debugLed, 'OFF');
  }

  const noPsu = runPostDiagnostics({
    parts: { ...parts, psu: undefined },
    paste,
    wiring: validWiring(),
  });
  assert.equal(noPsu.booted, false);
  assert.equal(noPsu.stage, 'NO_POWER');
  assert.equal(noPsu.debugLed, 'OFF');

  // 2. POST_ERROR variants
  const missingRam = runPostDiagnostics({
    parts: { ...parts, ram: undefined },
    paste,
    wiring: validWiring(),
  });
  assert.equal(missingRam.booted, false);
  assert.equal(missingRam.stage, 'POST_ERROR');
  assert.equal(missingRam.debugLed, 'DRAM');

  const socketErr = runPostDiagnostics({
    parts: { ...parts, motherboard: requirePart('mb-msi-b760-tomahawk') },
    paste,
    wiring: validWiring(),
  });
  assert.equal(socketErr.booted, false);
  assert.equal(socketErr.stage, 'POST_ERROR');
  assert.equal(socketErr.debugLed, 'CPU');

  // 3. NO_DISPLAY variants
  const noCable = runPostDiagnostics({
    parts,
    paste,
    wiring: { ...validWiring(), displayCableTarget: 'none' },
  });
  assert.equal(noCable.booted, false);
  assert.equal(noCable.stage, 'NO_DISPLAY');
  assert.equal(noCable.debugLed, 'VGA');
  assert.equal(noCable.beepCode, '1-long-3-short');

  // Cable plugged into motherboard I/O when discrete GPU is installed -> NO_DISPLAY (NEVER BOOT_OK)
  const wrongMbIoPort = runPostDiagnostics({
    parts,
    paste,
    wiring: { ...validWiring(), displayCableTarget: 'motherboard' },
  });
  assert.equal(wrongMbIoPort.booted, false);
  assert.equal(wrongMbIoPort.stage, 'NO_DISPLAY');
  assert.equal(wrongMbIoPort.debugLed, 'VGA');
  assert.equal(wrongMbIoPort.beepCode, '1-long-3-short');

  // Cable in 'gpu' when GPU missing cannot boot
  const gpuPortWithoutGpu = runPostDiagnostics({
    parts: { ...parts, gpu: undefined },
    paste,
    wiring: { ...validWiring(), displayCableTarget: 'gpu' },
  });
  assert.equal(gpuPortWithoutGpu.booted, false);
  assert.ok(['NO_DISPLAY', 'POST_ERROR'].includes(gpuPortWithoutGpu.stage));

  // 4. THERMAL_THROTTLE variants
  const noPaste = runPostDiagnostics({
    parts,
    paste: null,
    wiring: validWiring(),
  });
  assert.equal(noPaste.booted, false);
  assert.equal(noPaste.stage, 'THERMAL_THROTTLE');
  assert.equal(noPaste.debugLed, 'CPU');

  const stalePaste = runPostDiagnostics({
    parts,
    paste: goodPaste(true, true),
    wiring: validWiring(),
  });
  assert.equal(stalePaste.booted, false);
  assert.equal(stalePaste.stage, 'THERMAL_THROTTLE');
  assert.equal(stalePaste.debugLed, 'CPU');

  // 5. BOOT_OK
  const ok = runPostDiagnostics({
    parts,
    paste,
    coolerDeg: 0,
    psuDeg: 0,
    wiring: validWiring(),
  });
  assert.equal(ok.booted, true);
  assert.equal(ok.stage, 'BOOT_OK');
  assert.equal(ok.debugLed, 'OK');
  assert.equal(ok.beepCode, '1-short');

  // Verify rear wiring actions integrate into applyProStudioAction('run-post')
  let studio = createProStudioState(DEMO_BUILD_IDS);
  studio = applyProStudioAction(studio, { type: 'set-paste', patternId: 'dot', amountMl: 0.1 }).state;
  studio = applyProStudioAction(studio, { type: 'toggle-psu-cord' }).state;
  studio = applyProStudioAction(studio, { type: 'toggle-psu-switch' }).state;
  studio = applyProStudioAction(studio, { type: 'set-display-cable', target: 'gpu' }).state;
  // Ensure front panel wired (if default false, toggle on; if default true, keep true)
  if (!studio.wiring.frontPanelPowerWired) {
    studio = applyProStudioAction(studio, { type: 'toggle-front-panel-power' }).state;
  }
  // Ensure cord & switch are both true regardless of initial default
  if (!studio.wiring.psuCordPlugged) {
    studio = applyProStudioAction(studio, { type: 'toggle-psu-cord' }).state;
  }
  if (!studio.wiring.psuSwitchOn) {
    studio = applyProStudioAction(studio, { type: 'toggle-psu-switch' }).state;
  }
  const bootRes = applyProStudioAction(studio, { type: 'run-post' });
  assert.equal(bootRes.feedback.kind, 'ok');
  assert.equal(bootRes.state.lastPost?.booted, true);
  assert.equal(bootRes.state.lastPost?.stage, 'BOOT_OK');
});

test('getHighlightedErrorCategories maps compatibility and POST errors and returns [] on clean build', () => {
  const base = demoBuildParts();
  const paste = goodPaste(true, false);

  // Clean booted build -> []
  const cleanPost = runPostDiagnostics({ parts: base, paste, wiring: validWiring() });
  assert.equal(cleanPost.booted, true);
  assert.deepEqual(getHighlightedErrorCategories(base, cleanPost), []);

  // Compatibility errors
  assert.deepEqual(
    getHighlightedErrorCategories(
      { ...base, cpu: requirePart('cpu-amd-7800x3d'), motherboard: requirePart('mb-msi-b760-tomahawk') },
      null
    ).sort(),
    ['cpu', 'motherboard']
  );
  assert.deepEqual(
    getHighlightedErrorCategories(
      { ...base, ram: requirePart('ram-kingston-ddr4-3200'), motherboard: requirePart('mb-asus-b650e-f') },
      null
    ).sort(),
    ['motherboard', 'ram']
  );
  assert.deepEqual(
    getHighlightedErrorCategories(
      {
        ...base,
        case: requirePart('case-itx-cube'),
        motherboard: requirePart('mb-asus-b650e-f'),
        gpu: requirePart('gpu-nvidia-4060ti'),
        cooler: requirePart(COMPACT_ITX_BUILD_IDS.cooler),
      },
      null
    ).sort(),
    ['case', 'motherboard']
  );
  assert.deepEqual(
    getHighlightedErrorCategories(
      {
        ...base,
        case: requirePart('case-itx-cube'),
        motherboard: requirePart('mb-asus-b760i-itx'),
        cpu: requirePart('cpu-intel-14600k'),
        gpu: requirePart('gpu-nvidia-4070tis'),
        cooler: requirePart(COMPACT_ITX_BUILD_IDS.cooler),
      },
      null
    ).sort(),
    ['case', 'gpu']
  );
  assert.deepEqual(
    getHighlightedErrorCategories(
      {
        ...base,
        case: requirePart('case-itx-cube'),
        motherboard: requirePart('mb-asus-b760i-itx'),
        cpu: requirePart('cpu-intel-14600k'),
        gpu: requirePart('gpu-nvidia-4060ti'),
        cooler: requirePart('cooler-noctua-nhd15'),
      },
      null
    ).sort(),
    ['case', 'cooler']
  );
  assert.deepEqual(
    getHighlightedErrorCategories(
      {
        ...base,
        motherboard: requirePart('mb-msi-b760-tomahawk'),
        cpu: requirePart('cpu-intel-14900k'),
        gpu: requirePart('gpu-nvidia-4090'),
        psu: requirePart('psu-seasonic-gx650'),
      },
      null
    ),
    ['psu']
  );

  // Thermal POST errors (no-paste, stale-paste, thermal-throttle)
  for (const badPaste of [null, goodPaste(true, true)]) {
    const post = runPostDiagnostics({ parts: base, paste: badPaste, wiring: validWiring() });
    assert.equal(post.stage, 'THERMAL_THROTTLE');
    assert.deepEqual(getHighlightedErrorCategories(base, post).sort(), ['cooler', 'cpu']);
  }

  // Overheat without stale paste (cooler removed -> cpuTemp 97 >= 95 triggers thermal-throttle if missing-cooler not hit,
  // or coolerDeg=180 + weak paste triggers thermal-throttle)
  const weakPaste = { patternId: 'dot' as const, amountMl: 0, offsetCm: 3, pressed: true, stale: false };
  const hotParts = {
    ...base,
    motherboard: requirePart('mb-msi-b760-tomahawk'),
    cpu: requirePart('cpu-intel-14900k'),
    cooler: requirePart(COMPACT_ITX_BUILD_IDS.cooler),
  };
  const hotPost = runPostDiagnostics({
    parts: hotParts,
    paste: weakPaste,
    coolerDeg: 180,
    wiring: validWiring(),
  });
  assert.equal(hotPost.stage, 'THERMAL_THROTTLE');
  assert.ok(hotPost.errors.some((e) => e.code === 'thermal-throttle'));
  assert.deepEqual(getHighlightedErrorCategories(hotParts, hotPost).sort(), ['cooler', 'cpu']);

  // Display cable POST errors (none, motherboard with gpu, gpu without gpu)
  const noCablePost = runPostDiagnostics({
    parts: base,
    paste,
    wiring: { ...validWiring(), displayCableTarget: 'none' },
  });
  assert.deepEqual(getHighlightedErrorCategories(base, noCablePost).sort(), ['gpu', 'motherboard']);

  const mbCablePost = runPostDiagnostics({
    parts: base,
    paste,
    wiring: { ...validWiring(), displayCableTarget: 'motherboard' },
  });
  assert.deepEqual(getHighlightedErrorCategories(base, mbCablePost).sort(), ['gpu', 'motherboard']);

  const partsNoGpu = { ...base };
  delete partsNoGpu.gpu;
  const noGpuCablePost = runPostDiagnostics({
    parts: partsNoGpu,
    paste,
    wiring: { ...validWiring(), displayCableTarget: 'gpu' },
  });
  assert.ok(getHighlightedErrorCategories(partsNoGpu, noGpuCablePost).includes('gpu'));
});

test('set-cooler-orientation and set-psu-orientation reject invalid runtime degrees without throwing or mutating state', () => {
  let state = createProStudioState(DEMO_BUILD_IDS);
  state = applyProStudioAction(state, { type: 'set-cooler-orientation', degrees: 90 }).state;
  state = applyProStudioAction(state, { type: 'set-psu-orientation', degrees: 180 }).state;
  assert.equal(state.coolerDeg, 90);
  assert.equal(state.psuDeg, 180);

  for (const badCooler of [45, -90, Number.NaN, 'toString'] as unknown as CoolerOrientationDeg[]) {
    const res = applyProStudioAction(state, {
      type: 'set-cooler-orientation',
      degrees: badCooler,
    });
    assert.equal(res.feedback.kind, 'error');
    assert.equal(res.state.coolerDeg, 90);
  }

  for (const badPsu of [90, 270, Number.NaN, 'constructor'] as unknown as PsuOrientationDeg[]) {
    const res = applyProStudioAction(state, {
      type: 'set-psu-orientation',
      degrees: badPsu,
    });
    assert.equal(res.feedback.kind, 'error');
    assert.equal(res.state.psuDeg, 180);
  }
});
