import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BUILD_PARTS, CARDS, DESK_SLOTS, ZONES,
  apply, completion, createState, portState, progressOf, rankOf
} from '../src/course.js';

/** 依次执行一串动作，返回最终 state 与每次反馈 */
function run(state, actions) {
  let current = state;
  const feedbacks = [];
  for (const action of actions) {
    const result = apply(current, action);
    current = result.state;
    feedbacks.push(result.feedback);
  }
  return { state: current, feedbacks };
}

/** 依次执行，返回最终 state 与最后一条反馈 */
function chain(state, actions) {
  let current = state;
  let feedback = null;
  for (const action of actions) {
    const result = apply(current, action);
    current = result.state;
    feedback = result.feedback;
  }
  return { state: current, feedback };
}

const introDone = [
  { type: 'intro-pick', id: 'monitor' }, { type: 'intro-place', slot: 'monitor' },
  { type: 'intro-pick', id: 'host' }, { type: 'intro-place', slot: 'host' },
  { type: 'intro-pick', id: 'keyboard' }, { type: 'intro-place', slot: 'keyboard' },
  { type: 'intro-pick', id: 'mouse' }, { type: 'intro-place', slot: 'mouse' },
  { type: 'intro-pick-label', device: 'monitor' }, { type: 'intro-label', label: 'monitor' },
  { type: 'intro-pick-label', device: 'host' }, { type: 'intro-label', label: 'host' },
  { type: 'intro-pick-label', device: 'keyboard' }, { type: 'intro-label', label: 'keyboard' },
  { type: 'intro-pick-label', device: 'mouse' }, { type: 'intro-label', label: 'mouse' },
  { type: 'intro-pick-card', id: 'cpu' }, { type: 'intro-drop-card', bin: 'compute' },
  { type: 'intro-pick-card', id: 'ram' }, { type: 'intro-drop-card', bin: 'memory' },
  { type: 'intro-pick-card', id: 'gpu' }, { type: 'intro-drop-card', bin: 'graphics' },
  { type: 'intro-pick-card', id: 'storage' }, { type: 'intro-drop-card', bin: 'longterm' }
];

const connectDone = [
  { type: 'connect-cable', cable: 'hdmi' },
  { type: 'connect-port', device: 'pc', port: 'hdmi' },
  { type: 'connect-port', device: 'monitor', port: 'hdmi' },
  { type: 'connect-scene', scene: 'console' },
  { type: 'connect-cable', cable: 'hdmi' },
  { type: 'connect-port', device: 'console', port: 'hdmi' },
  { type: 'connect-port', device: 'monitor', port: 'hdmi' }
];

const careDone = [
  { type: 'care-power' },
  { type: 'care-unplug' },
  { type: 'care-tool', tool: 'microfiber' },
  { type: 'care-strength', strength: 'light' },
  { type: 'care-wipe', zone: 'top' },
  { type: 'care-wipe', zone: 'mid' },
  { type: 'care-wipe', zone: 'bottom' },
  { type: 'care-stow' }
];

const buildDone = [
  { type: 'build-select', part: 'cpu' }, { type: 'build-place', slot: 'cpu' },
  { type: 'build-select', part: 'ram' }, { type: 'build-place', slot: 'ram' },
  { type: 'build-select', part: 'gpu' }, { type: 'build-place', slot: 'gpu' }
];

test('初始状态：四个环节都没完成，没有任何一步默认达标', () => {
  const state = createState();
  assert.deepEqual(completion(state), { intro: false, connect: false, care: false, build: false, all: false });
  assert.equal(state.lesson, 'intro');
  assert.equal(state.care.powered, true);
  assert.equal(state.care.plugged, true);
  for (const zone of ZONES) assert.equal(state.care.zones[zone.id], 'dirty');
});

test('A1 认识电脑：摆放 + 贴标签 + 投卡片三件事都做完才算完成', () => {
  const placed = run(createState(), introDone.slice(0, 8));
  assert.equal(completion(placed.state).intro, false, '只摆放不算完成');

  const labelled = run(placed.state, introDone.slice(8, 16));
  assert.equal(completion(labelled.state).intro, false, '只贴标签也不算');

  const cards = run(labelled.state, introDone.slice(16));
  assert.equal(completion(cards.state).intro, true);
  for (const card of CARDS) assert.ok(cards.state.intro.cards[card], `${card} 应该投对箱`);
});

test('A1 认识电脑：放错位置会给原因、不落位、不计完成', () => {
  let state = createState();
  state = apply(state, { type: 'intro-pick', id: 'host' }).state;
  const wrong = apply(state, { type: 'intro-place', slot: 'monitor' });
  assert.equal(wrong.feedback.kind, 'error');
  assert.match(wrong.feedback.text, /屏幕位/);
  assert.equal(Object.keys(wrong.state.intro.desk).length, 0, '放错不落位');
  assert.equal(wrong.state.intro.picked, null, '放错后部件回到零件盘');
});

test('A1 认识电脑：笔记本是干扰项，投错箱不给计数', () => {
  let state = apply(createState(), { type: 'intro-pick', id: 'laptop' }).state;
  const placed = apply(state, { type: 'intro-place', slot: 'host' });
  assert.equal(placed.feedback.kind, 'error');
  assert.match(placed.feedback.text, /笔记本/);

  state = apply(createState(), { type: 'intro-pick-card', id: 'ram' }).state;
  const wrongBin = apply(state, { type: 'intro-drop-card', bin: 'compute' });
  assert.equal(wrongBin.feedback.kind, 'error');
  assert.equal(wrongBin.state.intro.counts.compute, 0, '投错箱不计数');
});

test('A2 连线：两个场景各自接好 HDMI 才算完成；DP 插不进只有 HDMI 的口', () => {
  const pcOnly = run(createState(), connectDone.slice(0, 3));
  assert.equal(completion(pcOnly.state).connect, false, '只接好电脑不算完成');
  assert.equal(portState(pcOnly.state, 'pc', 'pc', 'hdmi'), 'hdmi');

  const both = run(pcOnly.state, connectDone.slice(3));
  assert.equal(completion(both.state).connect, true);

  // DP 接到游戏主机（只有 HDMI）
  const state = chain(pcOnly.state, [{ type: 'connect-scene', scene: 'console' }]).state;
  const withDp = chain(state, [{ type: 'connect-cable', cable: 'dp' }, { type: 'connect-port', device: 'console', port: 'hdmi' }]);
  assert.equal(withDp.feedback.kind, 'error');
  assert.match(withDp.feedback.text, /HDMI/);
  assert.equal(portState(withDp.state, 'console', 'console', 'hdmi'), null, '端口保持未连接');
});

test('A2 连线：拔出后端口恢复为空、完成状态回退', () => {
  const done = run(createState(), connectDone.slice(0, 3));
  assert.equal(portState(done.state, 'pc', 'monitor', 'hdmi'), 'hdmi');
  const unplugged = apply(done.state, { type: 'connect-port', device: 'monitor', port: 'hdmi' });
  assert.equal(portState(unplugged.state, 'pc', 'monitor', 'hdmi'), null);
  assert.equal(portState(unplugged.state, 'pc', 'pc', 'hdmi'), null, '另一端也一起断开');
  assert.equal(completion(unplugged.state).connect, false);
});

test('A3 保养：正确的顺序 + 轻擦 + 三个分区才完成', () => {
  const wrongOrder = apply(createState(), { type: 'care-tool', tool: 'microfiber' });
  assert.equal(wrongOrder.feedback.kind, 'error');
  assert.match(wrongOrder.feedback.text, /关机/);

  const unplugFirst = apply(createState(), { type: 'care-unplug' });
  assert.equal(unplugFirst.feedback.kind, 'error', '带电不能拔电');

  const done = run(createState(), careDone);
  assert.equal(completion(done.state).care, true);
});

test('A3 保养：重压留划痕、喷液留水痕、带电擦拭拉响警示，且都能撤销重来', () => {
  const base = run(createState(), careDone.slice(0, 3)).state; // 关机 + 拔电 + 拿布
  const heavy = chain(base, [{ type: 'care-strength', strength: 'heavy' }, { type: 'care-wipe', zone: 'top' }]);
  assert.equal(heavy.feedback.kind, 'error');
  assert.equal(heavy.state.care.zones.top, 'mark');
  assert.equal(completion(heavy.state).care, false);

  const fixed = chain(heavy.state, [{ type: 'care-strength', strength: 'light' }, { type: 'care-wipe', zone: 'top' }]);
  assert.equal(fixed.state.care.zones.top, 'clean', '切回轻擦可以补救');

  const sprayBase = { ...base, care: { ...base.care, tool: 'spray', strength: 'light' } };
  const watered = chain(sprayBase, [{ type: 'care-wipe', zone: 'mid' }]);
  assert.match(watered.feedback.text, /水痕|进液/);
  assert.notEqual(watered.state.care.zones.mid, 'clean');

  const powered = run(createState(), [{ type: 'care-power' }, { type: 'care-undo' }]);
  assert.equal(powered.state.care.powered, true, '撤销能把电源状态退回去');
});

test('A4 装机：三件放对才完成；错槽、已占、重复都不改状态', () => {
  const twoThirds = run(createState(), buildDone.slice(0, 4));
  assert.equal(completion(twoThirds.state).build, false);

  const done = run(twoThirds.state, buildDone.slice(4));
  assert.equal(completion(done.state).build, true);

  const wrongSlot = chain(createState(), [{ type: 'build-select', part: 'ram' }, { type: 'build-place', slot: 'cpu' }]);
  assert.equal(wrongSlot.feedback.kind, 'error');
  assert.deepEqual(wrongSlot.state.build.installed, {});

  const reselect = chain(twoThirds.state, [{ type: 'build-select', part: 'cpu' }]);
  assert.equal(reselect.feedback.kind, 'error', '已装部件不能再被拿起');
  assert.match(reselect.feedback.text, /已经/);
  assert.equal(reselect.state.build.selected, null);
  const duplicate = chain(reselect.state, [{ type: 'build-place', slot: 'cpu' }]);
  assert.equal(duplicate.feedback.kind, 'error');
  assert.equal(Object.keys(duplicate.state.build.installed).length, 2, '状态不被重复放置改变');

  const noSlot = chain(createState(), [{ type: 'build-select', part: 'cpu' }, { type: 'build-place', slot: 'nowhere' }]);
  assert.equal(noSlot.feedback.kind, 'error');
  assert.match(noSlot.feedback.text, /不是插槽/);
});

test('A5 撤销与重置：撤销只退最近一次成功放置，重置清空全部', () => {
  const two = run(createState(), buildDone.slice(0, 4));
  const undone = apply(two.state, { type: 'build-undo' });
  assert.equal(undone.state.build.installed.ram, undefined);
  assert.equal(undone.state.build.installed.cpu, true, '更早的放置要保留');

  const empty = apply(undone.state, { type: 'build-undo' });
  const nothing = apply(empty.state, { type: 'build-undo' });
  assert.equal(nothing.feedback.kind, 'info', '没有可撤销时不报错');

  const reset = apply(run(createState(), buildDone).state, { type: 'reset', lesson: 'build' });
  assert.deepEqual(reset.state.build.installed, {});
  assert.equal(completion(reset.state).build, false);
});

test('A11 通关不能被旁路：没有跳过动作、说明与答题都不产生完成标记', () => {
  for (const bogus of [{ type: 'skip' }, { type: 'finish' }, { type: 'answer', correct: true }, { type: 'read', card: 'cpu' }]) {
    const result = apply(createState(), bogus);
    assert.equal(result.feedback.kind, 'error');
    assert.equal(completion(result.state).all, false);
  }
  // 反复点说明 / 切环节也不产生完成
  const chatty = run(createState(), [
    { type: 'lesson', id: 'care' }, { type: 'lesson', id: 'intro' }, { type: 'lesson', id: 'build' }
  ]);
  assert.equal(completion(chatty.state).all, false);
});

test('四件事都做完才算整课完成；重置全部后回到初始', () => {
  const { state } = run(createState(), [...introDone, ...connectDone, ...careDone, ...buildDone]);
  const done = completion(state);
  assert.deepEqual(done, { intro: true, connect: true, care: true, build: true, all: true });
  assert.deepEqual(progressOf(state).counts.build, [3, 3]);

  const cleared = apply(state, { type: 'reset', lesson: 'all' });
  assert.equal(completion(cleared.state).all, false);
  assert.equal(cleared.state.intro.picked, null);
  assert.equal(cleared.state.care.powered, true);
});

test('I11 连点不会重复占用或重复计数', () => {
  let state = run(createState(), [{ type: 'intro-pick-card', id: 'cpu' }]).state;
  state = apply(state, { type: 'intro-drop-card', bin: 'compute' }).state;
  const again = apply(state, { type: 'intro-drop-card', bin: 'compute' });
  assert.equal(again.state.intro.counts.compute, 1, '重复投不发卡不给两次计数');

  const installed = run(createState(), buildDone.slice(0, 2)).state;
  const twice = chain(installed, [{ type: 'build-select', part: 'cpu' }, { type: 'build-place', slot: 'cpu' }]);
  assert.equal(Object.keys(twice.state.build.installed).length, 1);
});

test('状态是纯数据：apply 不修改传入的 state', () => {
  const before = createState();
  const snapshot = JSON.stringify(before);
  apply(before, { type: 'intro-pick', id: 'host' });
  assert.equal(JSON.stringify(before), snapshot);
});

// ---------------------------------------------------------------- 课程进度（新增）

test('G1 环节完成即结算 XP，奖励只发一次', () => {
  const done = run(createState(), introDone).state;
  assert.equal(done.guild.xp, 100, '完成「识器之眼」应得 100 XP');
  assert.equal(done.guild.awarded.intro, true);

  // 状态仍然达标时再执行任意动作，不会重复加 XP
  const again = apply(done, { type: 'lesson', id: 'intro' });
  assert.equal(again.state.guild.xp, 100);
  assert.equal(again.reward, null, '重复动作没有新奖励');
});

test('G2 拆掉重装不会重复结算，四个环节共 400 XP', () => {
  const all = run(createState(), [...introDone, ...connectDone, ...careDone, ...buildDone]).state;
  assert.equal(all.guild.xp, 400);
  assert.deepEqual(Object.keys(all.guild.awarded).sort(), ['build', 'care', 'connect', 'intro']);

  const removed = apply(all, { type: 'build-remove', part: 'gpu' });
  assert.equal(completion(removed.state).build, false);
  assert.equal(removed.state.guild.xp, 400, '拆件不扣 XP');

  const reselected = apply(removed.state, { type: 'build-select', part: 'gpu' }).state;
  const back = apply(reselected, { type: 'build-place', slot: 'gpu' });
  assert.equal(completion(back.state).build, true);
  assert.equal(back.state.guild.xp, 400, '重装不重复发奖励');
  assert.equal(back.reward, null);
});

test('G3 等级：按 XP 分五档，进度与下一级正确', () => {
  assert.equal(rankOf(0).name, '见习学员');
  assert.equal(rankOf(99).name, '见习学员');
  assert.equal(rankOf(100).name, '装机技师');
  assert.equal(rankOf(200).name, '硬件工匠');
  assert.equal(rankOf(300).name, '课程导师');
  assert.equal(rankOf(400).name, '硬件大师');
  assert.equal(rankOf(400).next, null);
  assert.equal(rankOf(400).progress, 1);
  assert.equal(rankOf(150).progress, 0.5);
  assert.equal(rankOf(150).toNext, 50);
  assert.equal(rankOf(-5).name, '见习学员', '负 XP 视为 0');
});

test('G4 全部重置清空练习进度；单环节重置保留练习进度', () => {
  const done = run(createState(), [...introDone, ...buildDone]).state;
  assert.equal(done.guild.xp, 200);

  const resetOne = apply(done, { type: 'reset', lesson: 'build' });
  assert.equal(resetOne.state.guild.xp, 200, '只重置一个工位不动练习进度');
  assert.equal(completion(resetOne.state).build, false);

  const resetAll = apply(done, { type: 'reset', lesson: 'all' });
  assert.equal(resetAll.state.guild.xp, 0);
  assert.deepEqual(resetAll.state.guild.awarded, {});
});

test('G5 奖励对象带上了环节名、XP 与晋升信息', () => {
  const result = apply(run(createState(), introDone.slice(0, -1)).state, introDone[introDone.length - 1]);
  assert.equal(result.reward.quests[0], '识器之眼');
  assert.equal(result.reward.xp, 100);
  assert.equal(result.reward.rankBefore.name, '见习学员');
  assert.equal(result.reward.rankAfter.name, '装机技师');
  assert.equal(result.reward.rankedUp, true);
});

