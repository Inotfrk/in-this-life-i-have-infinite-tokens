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

// ---------------------------------------------------------------- 课程进度（新增）

test('进度映射：初始等级、XP 与四个环节状态', () => {
  const visual = visualState(createState());
  assert.equal(visual.guild.xp, 0);
  assert.equal(visual.guild.rank.name, '见习学员');
  assert.equal(visual.guild.rank.next.name, '装机技师');
  assert.equal(visual.quests.length, 4);
  assert.ok(visual.quests.every((quest) => quest.done === false));
  assert.equal(visual.quests[0].title, '识器之眼');
});

test('进度映射：完成环节后 XP、等级与结算标记同步', () => {
  let state = createState();
  const introDone = [
    ['intro-pick', { id: 'monitor' }], ['intro-place', { slot: 'monitor' }],
    ['intro-pick', { id: 'host' }], ['intro-place', { slot: 'host' }],
    ['intro-pick', { id: 'keyboard' }], ['intro-place', { slot: 'keyboard' }],
    ['intro-pick', { id: 'mouse' }], ['intro-place', { slot: 'mouse' }],
    ['intro-pick-label', { device: 'monitor' }], ['intro-label', { label: 'monitor' }],
    ['intro-pick-label', { device: 'host' }], ['intro-label', { label: 'host' }],
    ['intro-pick-label', { device: 'keyboard' }], ['intro-label', { label: 'keyboard' }],
    ['intro-pick-label', { device: 'mouse' }], ['intro-label', { label: 'mouse' }],
    ['intro-pick-card', { id: 'cpu' }], ['intro-drop-card', { bin: 'compute' }],
    ['intro-pick-card', { id: 'ram' }], ['intro-drop-card', { bin: 'memory' }],
    ['intro-pick-card', { id: 'gpu' }], ['intro-drop-card', { bin: 'graphics' }],
    ['intro-pick-card', { id: 'storage' }], ['intro-drop-card', { bin: 'longterm' }]
  ];
  for (const [type, extra] of introDone) state = apply(state, { type, ...extra }).state;

  const visual = visualState(state);
  assert.equal(visual.guild.xp, 100);
  assert.equal(visual.guild.rank.name, '装机技师');
  assert.equal(visual.quests.find((quest) => quest.id === 'intro').done, true);
  assert.equal(visual.quests.find((quest) => quest.id === 'intro').cleared, true);
  assert.equal(visual.quests.find((quest) => quest.id === 'build').done, false);
  assert.equal(visual.done.intro, true);
});

