import test from 'node:test';
import assert from 'node:assert/strict';

import {
  createCaseFlipState,
  setCaseFace,
  stepCaseFlip,
  toggleCaseFlip,
  visibleCaseHotspots,
  type CaseHotspotId,
} from '../src/three/caseFlip.ts';

test('createCaseFlipState initializes front and rear defaults cleanly', () => {
  const front = createCaseFlipState();
  assert.equal(front.face, 'front');
  assert.equal(front.targetFace, 'front');
  assert.equal(front.angleRad, 0);
  assert.equal(front.targetAngleRad, 0);
  assert.equal(front.isAnimating, false);
  assert.equal(front.flipCount, 0);

  const rear = createCaseFlipState('rear');
  assert.equal(rear.face, 'rear');
  assert.equal(rear.targetFace, 'rear');
  assert.equal(rear.angleRad, Math.PI);
  assert.equal(rear.targetAngleRad, Math.PI);
  assert.equal(rear.isAnimating, false);
  assert.equal(rear.flipCount, 0);
});

test('toggleCaseFlip and setCaseFace initiate smooth front <-> rear transitions', () => {
  const s0 = createCaseFlipState('front');
  const s1 = toggleCaseFlip(s0);
  assert.equal(s1.targetFace, 'rear');
  assert.equal(s1.targetAngleRad, Math.PI);
  assert.equal(s1.isAnimating, true);
  assert.equal(s1.flipCount, 1);

  // Mid-animation toggle reverses back to front
  const mid = stepCaseFlip(s1, 32);
  const s2 = toggleCaseFlip(mid);
  assert.equal(s2.targetFace, 'front');
  assert.equal(s2.targetAngleRad, 0);
  assert.equal(s2.isAnimating, true);
  assert.equal(s2.flipCount, 2);

  // setCaseFace to already settled face stays idle
  const settledFront = setCaseFace(s0, 'front');
  assert.equal(settledFront.isAnimating, false);
  assert.equal(settledFront.targetAngleRad, 0);

  // setCaseFace to opposite face starts animation
  const toRear = setCaseFace(s0, 'rear');
  assert.equal(toRear.targetFace, 'rear');
  assert.equal(toRear.targetAngleRad, Math.PI);
  assert.equal(toRear.isAnimating, true);
});

test('stepCaseFlip guards NaN/negative/huge deltaMs, clamps [0, Math.PI], and snaps within epsilon', () => {
  const flipping = toggleCaseFlip(createCaseFlipState('front'));

  // Non-positive or non-finite deltaMs leaves state unchanged
  for (const badDelta of [Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, 0, -16]) {
    const unchanged = stepCaseFlip(flipping, badDelta);
    assert.equal(unchanged.angleRad, flipping.angleRad);
    assert.equal(unchanged.isAnimating, flipping.isAnimating);
  }

  // Huge deltaMs is clamped to 100ms
  const clamped100 = stepCaseFlip(flipping, 100);
  const clampedHuge = stepCaseFlip(flipping, 50_000);
  assert.equal(clampedHuge.angleRad, clamped100.angleRad);
  assert.ok(clampedHuge.angleRad > 0 && clampedHuge.angleRad <= Math.PI);

  // Repeated steps converge monotonically and snap cleanly to Math.PI
  let cur = flipping;
  let prevAngle = cur.angleRad;
  for (let i = 0; i < 120 && cur.isAnimating; i += 1) {
    cur = stepCaseFlip(cur, 16);
    assert.ok(cur.angleRad >= prevAngle, 'Angle must advance monotonically toward Math.PI');
    assert.ok(cur.angleRad >= 0 && cur.angleRad <= Math.PI, 'Angle must stay within [0, Math.PI]');
    prevAngle = cur.angleRad;
  }
  assert.equal(cur.isAnimating, false);
  assert.equal(cur.face, 'rear');
  assert.equal(cur.angleRad, Math.PI);

  // Reverse flip rear -> front snaps cleanly to 0
  let back = toggleCaseFlip(cur);
  prevAngle = back.angleRad;
  for (let i = 0; i < 120 && back.isAnimating; i += 1) {
    back = stepCaseFlip(back, 16);
    assert.ok(back.angleRad <= prevAngle, 'Angle must decrease monotonically toward 0');
    assert.ok(back.angleRad >= 0 && back.angleRad <= Math.PI, 'Angle must stay within [0, Math.PI]');
    prevAngle = back.angleRad;
  }
  assert.equal(back.isAnimating, false);
  assert.equal(back.face, 'front');
  assert.equal(back.angleRad, 0);
});

test('visibleCaseHotspots exposes front body and all 5 rear wiring hotspots', () => {
  const frontSpots = visibleCaseHotspots('front');
  assert.ok(frontSpots.some((h) => h.id === 'case-body'));
  assert.ok(frontSpots.every((h) => h.face === 'front'));

  const rearSpots = visibleCaseHotspots('rear');
  const expectedRearIds: CaseHotspotId[] = [
    'rear-mb-io',
    'rear-gpu-port',
    'rear-psu-inlet',
    'rear-psu-switch',
    'rear-front-panel',
  ];
  for (const id of expectedRearIds) {
    const found = rearSpots.find((h) => h.id === id);
    assert.ok(found, `Expected rear hotspot ${id}`);
    assert.equal(found.face, 'rear');
    assert.ok(found.label.length > 0);
    assert.ok(found.actionType.length > 0);
  }
});

test('visibleCaseHotspots supports course mode rear hotspots for pc and console while keeping 1-arg compatibility', () => {
  // 1-arg call remains pro mode
  const defaultRear = visibleCaseHotspots('rear');
  assert.ok(defaultRear.some((h) => h.id === 'rear-psu-inlet'));
  assert.equal(defaultRear.some((h) => h.id.startsWith('course-')), false);

  // Front face in course mode still exposes case-body flip hotspot
  const courseFront = visibleCaseHotspots('front', 'course', 'pc');
  assert.equal(courseFront.length, 1);
  assert.equal(courseFront[0].id, 'case-body');

  // Course PC rear hotspots
  const coursePcRear = visibleCaseHotspots('rear', 'course', 'pc');
  assert.deepEqual(
    coursePcRear.map((h) => h.id),
    ['case-body', 'course-pc-hdmi', 'course-pc-dp']
  );
  assert.ok(coursePcRear.every((h) => h.face === 'rear' && h.label.length > 0 && h.actionType.length > 0));

  // Course Console rear hotspots
  const courseConsoleRear = visibleCaseHotspots('rear', 'course', 'console');
  assert.deepEqual(
    courseConsoleRear.map((h) => h.id),
    ['case-body', 'course-console-hdmi', 'course-console-dp', 'course-console-power']
  );
  assert.ok(courseConsoleRear.every((h) => h.face === 'rear' && h.label.length > 0 && h.actionType.length > 0));
});
