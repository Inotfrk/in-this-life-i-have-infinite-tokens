import test from 'node:test';
import assert from 'node:assert/strict';

import { apply, createState } from '../src/course.js';
import { visualState } from '../src/visual.js';

test('画面映射：初始状态什么都不显示', () => {
  const visual = visualState(createState());
  assert.equal(visual.lesson, 'intro');
  assert.deepEqual(visual.intro.placed, []);
  assert.deepEqual(visual.connect.links, []);
  assert.equal(visual.care.powered, true);
  assert.deepEqual(visual.build.installed, {});
  assert.equal(visual.done.all, false);
});

test('画面映射：放下设备、贴对标签后桌面与标签都亮', () => {
  let state = createState();
  for (const [id, slot] of [['monitor', 'monitor'], ['host', 'host']]) {
    state = apply(state, { type: 'intro-pick', id }).state;
    state = apply(state, { type: 'intro-place', slot }).state;
  }
  state = apply(state, { type: 'intro-pick-label', device: 'host' }).state;
  state = apply(state, { type: 'intro-label', label: 'host' }).state;

  const visual = visualState(state);
  assert.deepEqual(visual.intro.placed.sort(), ['host', 'monitor']);
  assert.equal(visual.intro.desk.monitor, 'monitor');
  assert.equal(visual.intro.labels.host, true, '贴对标签才算亮');
  assert.equal(visual.intro.labels.monitor, undefined, '没贴标签不亮');
});

test('画面映射：只显示当前场景的连线，切场景画面跟着换', () => {
  let state = createState();
  state = apply(state, { type: 'connect-cable', cable: 'hdmi' }).state;
  state = apply(state, { type: 'connect-port', device: 'pc', port: 'hdmi' }).state;
  state = apply(state, { type: 'connect-port', device: 'monitor', port: 'hdmi' }).state;

  let visual = visualState(state);
  assert.equal(visual.connect.scene, 'pc');
  assert.equal(visual.connect.links.length, 1);
  assert.deepEqual(visual.connect.links[0].from, { device: 'pc', port: 'hdmi' });

  state = apply(state, { type: 'connect-scene', scene: 'console' }).state;
  visual = visualState(state);
  assert.equal(visual.connect.scene, 'console');
  assert.deepEqual(visual.connect.links, [], '新场景没有连线');
});

test('画面映射：保养状态与三个分区的痕迹', () => {
  let state = createState();
  state = apply(state, { type: 'care-power' }).state;
  state = apply(state, { type: 'care-unplug' }).state;
  state = apply(state, { type: 'care-tool', tool: 'microfiber' }).state;
  state = apply(state, { type: 'care-strength', strength: 'heavy' }).state;
  state = apply(state, { type: 'care-wipe', zone: 'top' }).state;

  const visual = visualState(state);
  assert.equal(visual.care.powered, false);
  assert.equal(visual.care.plugged, false);
  assert.equal(visual.care.zones.top, 'mark');
  assert.equal(visual.care.zones.mid, 'dirty');
});

test('画面映射：装机槽位', () => {
  let state = createState();
  state = apply(state, { type: 'build-select', part: 'cpu' }).state;
  state = apply(state, { type: 'build-place', slot: 'cpu' }).state;
  const visual = visualState(state);
  assert.deepEqual(visual.build.installed, { cpu: true });
  assert.equal(visual.build.selected, null);
});
