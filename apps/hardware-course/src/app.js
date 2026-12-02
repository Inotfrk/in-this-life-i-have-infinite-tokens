/**
 * 渲染层：把 course.js 的状态画成课程界面，并把「点一下拿起、点一下放下」翻译成动作。
 *
 * 交互硬约束（文档第 3 节）：
 * - 主路径是点选 → 点目标，不要求拖拽，也不依赖悬停；
 * - 所有可操作对象都是真 <button>，键盘 Tab 走一圈、Enter / 空格触发；
 * - 触控目标不小于 44×44 CSS px（见 styles.css 的 --tap）；
 * - 状态只用图标 + 文字双通道表达，不只靠颜色；
 * - 没有「跳过」「直接完成」入口；重置重建全部状态。
 *
 * 3D 部分在 world.js：自定义 shader 的三渲二世界，点画面里的东西 = 执行同一个动作。
 */

import {
  BINS, BUILD_INFO, BUILD_PARTS, BUILD_SLOTS, CABLES, CARDS, CARD_INFO,
  DESK_DEVICES, DESK_SLOTS, DEVICES, PROGRESS, LESSONS, SCENES, TOOLS, ZONES,
  apply, completion, createState, portState, progressOf, rankOf
} from './course.js';
import { createWorld } from './world.js';
import { visualState } from './visual.js';

const params = new URLSearchParams(location.search);

let state = createState();
let lastCompleted = completion(state);

const stageEl = document.getElementById('stage');
const controlsEl = document.getElementById('controls');
const canvasEl = document.getElementById('worldCanvas');
const hoverHint = document.getElementById('hoverHint');
const drawerEl = document.getElementById('drawer');
const btnDrawer = document.getElementById('btnDrawer');
const btnDrawerClose = document.getElementById('btnDrawerClose');
const panelBody = document.getElementById('panelBody');
const panelTitle = document.getElementById('panelTitle');
const feedbackEl = document.getElementById('feedback');
const navEl = document.getElementById('nav');
const chipsEl = document.getElementById('chips');
const progressEl = document.getElementById('progressText');
const resetLessonBtn = document.getElementById('btnResetLesson');
const rankNameEl = document.getElementById('rankName');
const rankXpEl = document.getElementById('rankXp');
const rankTitleEl = document.getElementById('rankTitle');
const xpFillEl = document.getElementById('xpFill');
const questCardEl = document.getElementById('questCard');
const toastEl = document.getElementById('toast');

const act = (type, extra = {}) => `data-act='${JSON.stringify({ type, ...extra })}'`;
const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const pressed = (flag) => (flag ? 'aria-pressed="true"' : 'aria-pressed="false"');

/** 三渲二 3D 世界：WebGL 不可用时为 null，界面自动退回纯 DOM */
let world = null;
let worldError = null;
try {
  world = createWorld(document.getElementById('worldCanvas'), { post: !params.has('nopost') });
} catch (error) {
  console.warn('[world] 初始化失败，退回纯界面', error);
  world = null;
  worldError = error && error.stack
    ? String(error.stack).split('\n').slice(0, 4).join(' | ')
    : String(error);
}
if (!world) {
  stageEl.classList.add('no-webgl');
  if (hoverHint) {
    hoverHint.textContent = worldError
      ? '3D 初始化失败：' + worldError
      : '这个环境不支持 WebGL，已退回纯界面（用右下角操作面板）';
  }
  if (drawerEl) drawerEl.hidden = false;
}
window.addEventListener('resize', () => world?.resize());
// 画布尺寸随布局变化（旋转屏幕 / 面板收起）也要重新适配
if (stageEl && typeof ResizeObserver !== 'undefined') {
  new ResizeObserver(() => world?.resize()).observe(stageEl);
}

// 操作面板：键盘 / 读屏 / 无 WebGL 时的备用入口
const setDrawer = (open) => {
  if (!drawerEl) return;
  drawerEl.hidden = !open;
  btnDrawer?.setAttribute('aria-expanded', String(open));
};
btnDrawer?.addEventListener('click', () => setDrawer(Boolean(drawerEl?.hidden)));
btnDrawerClose?.addEventListener('click', () => setDrawer(false));

// 直接在 3D 里点：射线拾取 → 执行同一个动作（动作可以依赖当前状态：装上的部件点一下就是取下）
canvasEl?.addEventListener('click', (event) => {
  if (!world) return;
  const hit = world.hitTest(event.clientX, event.clientY);
  if (!hit) return;
  const action = typeof hit.action === 'function' ? hit.action(state) : hit.action;
  if (action) dispatch(action);
});
canvasEl?.addEventListener('pointermove', (event) => {
  if (!world) return;
  canvasEl.style.cursor = world.hover(event.clientX, event.clientY) ? 'pointer' : 'default';
});
world?.onHover((label) => {
  if (hoverHint) hoverHint.textContent = label ? '点它：' + label : '点画面里的东西就能操作';
});

const LESSON_TEXT = {
  intro: {
    body: [
      '桌上这台电脑由几件设备组成：主机负责运算，显示器只负责显示，键盘和鼠标用来操作。',
      '先把零件盘里的设备摆到桌面上，再给每件设备贴名字标签；最后把机箱里的部件卡投进对应的分类箱。'
    ],
    hints: [
      '点一下部件把它拿起来，再点它该去的位置——不用拖。',
      '放错地方会说明原因，部件自动回到零件盘，可以重来。',
      '标签要贴对才会点亮设备；内存是运行时暂存，硬盘是长期存储，显存是显卡自己的图形数据。'
    ]
  },
  connect: {
    body: [
      '真实设备和线缆接口长什么样，就按示意图去连：先从线盒拿一根线，再点两端的端口。',
      '电脑和游戏主机是两个独立场景，各自记录自己的连线状态。'
    ],
    hints: [
      'DP 接不进只标 HDMI 的端口——外形不同，功能也不同。',
      '点已经插好的端口可以把线拔掉，端口回到「空」。',
      '真实设备请按说明书断电后再操作，本课不指示拔插真实线缆。'
    ]
  },
  care: {
    body: [
      '清洁屏幕的顺序是：关机 → 拔掉电源 → 拿超细纤维布 → 选「轻擦」→ 逐个分区擦干净 → 收起工具。',
      '力度用屏幕上的档位按钮表达，不靠手指按压；直接用喷雾、纸巾或腐蚀性清洁剂都会留下痕迹。'
    ],
    hints: [
      '没关机就动工具会先被拦下；带电擦拭会出现警示痕迹。',
      '选「重压」会留下划痕，切回「轻擦」再擦一遍可以补救。',
      '具体清洁方法以设备说明书为准；出现进液、异味或发热异常就停下来找专业人员。'
    ]
  },
  build: {
    body: [
      '这是示意用的简化主板：只有 CPU、内存、显卡三个槽，用来练习「拿起 → 放进」和纠错。',
      '槽位、尺寸和顺序都是教学简化，不代表真实接口或兼容性，不能照此装实体机。'
    ],
    hints: [
      '点部件拿起，再点对应的空槽放入；放错槽、放到已占的槽或空白处都会说明原因。',
      '点已安装的部件可以取下来；「撤销」只退最近一次成功放置。',
      '右侧显示的是示意参数与「示意价格：未设定」，不是实时价格或选购建议。'
    ]
  }
};

// ---------------------------------------------------------------- 视图

function renderIntro() {
  const { intro } = state;
  const tray = ['host', 'monitor', 'keyboard', 'mouse', 'laptop']
    .map((id) => {
      const placed = Object.values(intro.desk).includes(id);
      return `<button class="card ${intro.picked === id ? 'picked' : ''}" ${act('intro-pick', { id })}
        ${pressed(intro.picked === id)} ${placed ? 'disabled' : ''} aria-label="拿起${esc(DEVICES[id].name)}">
        <span class="ico" aria-hidden="true">${iconOf(id)}</span>
        <span class="nm">${esc(DEVICES[id].name)}</span>
        <span class="use">${placed ? '已在桌面上' : '点一下拿起'}</span>
      </button>`;
    }).join('');

  const desk = DESK_SLOTS.map((slot) => {
    const device = intro.desk[slot.id];
    const labelled = device ? intro.labels[device] === device : false;
    const selected = device && intro.pickedDevice === device;
    // 空位 = 放下；有设备 = 选中它去贴标签
    const action = device ? act('intro-pick-label', { device }) : act('intro-place', { slot: slot.id });
    return `<button class="slot ${device ? 'filled' : ''} ${labelled ? 'lit' : ''}" ${action}
      ${pressed(selected)}
      aria-label="${esc(slot.label)}：${device ? esc(DEVICES[device].name) + (labelled ? '，标签正确' : '，还没贴标签') : '空，点一下把拿起的部件放下'}">
      <span class="lab">${esc(slot.label)}</span>
      <span class="who">${device ? iconOf(device) + ' ' + esc(DEVICES[device].name) : '（空）'}</span>
      <span class="use">${device ? (labelled ? '✅ 标签正确，已点亮' : '点它，再点下面的标签') : '点这里放下'}</span>
    </button>`;
  }).join('');

  const labelChips = DESK_DEVICES.map((id) => `<button ${act('intro-label', { label: id })}
    ${pressed(false)} ${intro.pickedDevice ? '' : 'disabled'}
    aria-label="贴标签：${esc(DEVICES[id].name)}">${iconOf(id)} ${esc(DEVICES[id].name)}</button>`).join('');

  const cardTray = CARDS.map((id) => `<button class="card ${intro.pickedCard === id ? 'picked' : ''}" ${act('intro-pick-card', { id })}
    ${pressed(intro.pickedCard === id)} ${intro.cards[id] ? 'disabled' : ''}
    aria-label="拿起${esc(CARD_INFO[id].name)}卡片">
    <span class="ico" aria-hidden="true">${CARD_ICON[id]}</span>
    <span class="nm">${esc(CARD_INFO[id].name)}</span>
    <span class="use">${intro.cards[id] ? '已投箱' : '点一下拿起'}</span>
  </button>`).join('');

  const bins = BINS.map((bin) => `<button class="bin" ${act('intro-drop-card', { bin: bin.id })}
    ${pressed(false)} ${intro.pickedCard ? '' : 'disabled'}
    aria-label="把卡片投进${esc(bin.label)}，当前 ${intro.counts[bin.id]} 张">
    <span class="nm">${esc(bin.label)}</span>
    <span class="cnt">已投 ${intro.counts[bin.id]} 张</span>
  </button>`).join('');

  return `
    <section>
      <h3>① 零件盘：点一下拿起</h3>
      <div class="tray">${tray}</div>
    </section>
    <section>
      <h3>② 桌面：点一下放下</h3>
      <div class="desk">${desk}</div>
      <h3>③ 给设备贴名称标签</h3>
      <div class="row">${labelChips}</div>
    </section>
    <section>
      <h3>④ 机箱内部件卡 → 分类箱</h3>
      <div class="tray">${cardTray}</div>
      <div class="bins">${bins}</div>
    </section>`;
}

function renderConnect() {
  const { connect } = state;
  const scene = SCENES[connect.scene];
  const sceneButtons = Object.entries(SCENES).map(([id, item]) => `<button ${act('connect-scene', { scene: id })}
    ${pressed(connect.scene === id)} aria-label="切换到${esc(item.label)}">${esc(item.label)}</button>`).join('');

  const cables = Object.entries(CABLES).map(([id, cable]) => `<button ${act('connect-cable', { cable: id })}
    ${pressed(connect.cable === id)} aria-label="拿起${esc(cable.name)}">🧵 ${esc(cable.name)}<br><small>${esc(cable.note)}</small></button>`).join('');

  const devices = Object.entries(scene.devices).map(([deviceId, device]) => {
    const ports = Object.entries(device.ports).map(([portId, label]) => {
      const cable = portState(state, connect.scene, deviceId, portId);
      return `<button class="port ${cable ? 'on' : ''}" ${act('connect-port', { device: deviceId, port: portId })}
        aria-label="${esc(device.name)}的 ${esc(label)} 端口：${cable ? '已插 ' + cable.toUpperCase() + ' 线，点一下拔出' : '空，点一下接线'}">
        ${esc(label)}<br><small>${cable ? '已连接 ' + cable.toUpperCase() : '空'}</small>
      </button>`;
    }).join('');
    return `<div class="card" aria-label="${esc(device.name)}">
      <span class="ico" aria-hidden="true">${deviceId === 'monitor' ? '🖥️' : deviceId === 'pc' ? '💻' : '🎮'}</span>
      <span class="nm">${esc(device.name)}</span>
      <div class="ports">${ports}</div>
    </div>`;
  }).join('');

  const pending = connect.pending
    ? `<p class="info">一端已接好：${esc(scene.devices[connect.pending.device].name)} 的 ${esc(scene.devices[connect.pending.device].ports[connect.pending.port])}，再点另一台设备的端口。</p>`
    : '';

  return `
    <section>
      <h3>场景</h3>
      <div class="row">${sceneButtons}</div>
    </section>
    <section>
      <h3>线盒：点一下拿起</h3>
      <div class="cablebox">${cables}</div>
    </section>
    <section>
      <h3>点两端的端口接线（点已接的端口可拔出）</h3>
      <div class="scene">${devices}</div>
      ${pending}
    </section>
    <section>
      <button ${act('connect-reset')} aria-label="清空当前场景的连线">清空当前场景连线</button>
    </section>`;
}

function renderCare() {
  const { care } = state;
  const power = `<button ${act('care-power')} ${pressed(!care.powered)}
    aria-label="电源键：${care.powered ? '点一下关机' : '已关机'}">⏻ 电源键<br><small>${care.powered ? '亮着，点它关机' : '已熄灭'}</small></button>`;
  const plug = `<button ${act('care-unplug')} ${pressed(!care.plugged)}
    aria-label="插头：${care.plugged ? '点一下拔电' : '已拔出'}">🔌 插头<br><small>${care.plugged ? '还插在插座上' : '已离开插座'}</small></button>`;

  const tools = Object.entries(TOOLS).map(([id, tool]) => `<button class="tool" ${act('care-tool', { tool: id })}
    ${pressed(care.tool === id)} aria-label="拿起${esc(tool.name)}：${esc(tool.note ?? '')}">
    <span>${TOOL_ICON[id]} ${esc(tool.name)}</span>
    <small>${esc(tool.note ?? (tool.safe ? '可以用来擦屏幕' : '不建议使用'))}</small>
  </button>`).join('');

  const strengths = [['light', '轻擦'], ['heavy', '重压']].map(([id, label]) => `<button ${act('care-strength', { strength: id })}
    ${pressed(care.strength === id)} aria-label="力度：${label}">${id === 'light' ? '🪶' : '💪'} ${label}</button>`).join('');

  const zones = ZONES.map((zone) => {
    const status = care.zones[zone.id];
    const text = {
      dirty: '还没擦',
      clean: '✅ 已清洁',
      mark: '⚠ 有划痕',
      water: '💧 进水痕',
      hazard: '⛔ 危险痕迹'
    }[status];
    return `<button class="zone ${status}" ${act('care-wipe', { zone: zone.id })}
      aria-label="${esc(zone.label)}：${text}，点一下擦拭">${esc(zone.label)} · ${text}</button>`;
  }).join('');

  return `
    <section>
      <h3>① 关机 → ② 拔电</h3>
      <div class="row">${power}${plug}</div>
    </section>
    <section>
      <h3>③ 工具架（点一下拿起）</h3>
      <div class="tools">${tools}</div>
      <h3>④ 力度档位</h3>
      <div class="row tight">${strengths}</div>
    </section>
    <section>
      <h3>⑤ 逐个分区擦拭</h3>
      <div class="screen">${zones}</div>
    </section>
    <section class="row">
      <button ${act('care-stow')} aria-label="收起工具">🧺 收起工具</button>
      <button ${act('care-undo')} aria-label="撤销上一步">↩ 撤销上一步</button>
      <button ${act('care-reset')} aria-label="重置清洁操作台">重置操作台</button>
    </section>`;
}

function renderBuild() {
  const { build } = state;
  const tray = BUILD_PARTS.map((id) => {
    const installed = Boolean(build.installed[id]);
    return `<button class="card ${build.selected === id ? 'picked' : ''}" ${act('build-select', { part: id })}
      ${pressed(build.selected === id)} ${installed ? 'disabled' : ''} aria-label="拿起${esc(BUILD_INFO[id].name)}">
      <span class="ico" aria-hidden="true">${BUILD_ICON[id]}</span>
      <span class="nm">${esc(BUILD_INFO[id].name)}</span>
      <span class="use">${installed ? '已装进主板' : '点一下拿起'}</span>
    </button>`;
  }).join('');

  const slots = BUILD_SLOTS.map((slot) => {
    const part = BUILD_PARTS.find((id) => build.installed[id] && id === slot.id) ?? null;
    return `<button class="bslot ${part ? 'filled' : ''}" ${part ? act('build-remove', { part }) : act('build-place', { slot: slot.id })}
      aria-label="${esc(slot.label)}：${part ? '已装 ' + esc(BUILD_INFO[part].name) + '，点一下取下' : '空槽，点一下放入'}">
      <span class="lab">${esc(slot.label)}</span>
      <span class="who">${part ? BUILD_ICON[part] + ' ' + esc(BUILD_INFO[part].name) : '（空槽）'}</span>
      <span class="use">${part ? '点一下取下' : '点一下放入'}</span>
    </button>`;
  }).join('');

  const shown = build.selected ?? BUILD_PARTS.find((id) => build.installed[id]) ?? null;
  const info = shown
    ? `<dl class="info">
        <dt>名称</dt><dd>${esc(BUILD_INFO[shown].name)}</dd>
        <dt>用途</dt><dd>${esc(BUILD_INFO[shown].use)}</dd>
        <dt>参数（示意）</dt><dd>${esc(BUILD_INFO[shown].specs)}</dd>
        <dt>价格</dt><dd>${esc(BUILD_INFO[shown].price)}</dd>
      </dl>`
    : '<p class="info">右侧会显示选中部件的名称、用途、示意参数与「示意价格：未设定」。</p>';

  return `
    <section>
      <h3>零件盘</h3>
      <div class="tray">${tray}</div>
    </section>
    <section>
      <h3>点槽位放入（点已装的部件可取下）</h3>
      <div class="board">${slots}</div>
    </section>
    <section class="row">
      <button ${act('build-undo')} aria-label="撤销最近一次放置">↩ 撤销</button>
      <button ${act('build-reset')} aria-label="重置装机练习">重置练习</button>
      ${info}
    </section>`;
}

const iconOf = (id) => ({ host: '💻', monitor: '🖥️', keyboard: '⌨️', mouse: '🖱️', laptop: '📓' }[id] ?? '❓');
const CARD_ICON = { cpu: '🧠', ram: '📏', gpu: '🎮', storage: '💾' };
const TOOL_ICON = { microfiber: '🧽', spray: '🧴', paper: '🧻', corrosive: '☠️' };
const BUILD_ICON = { cpu: '🧠', ram: '📏', gpu: '🎮' };

// ---------------------------------------------------------------- 渲染

function renderNav() {
  const { counts } = progressOf(state);
  const done = completion(state);
  navEl.innerHTML = LESSONS.map((lesson) => {
    const [cDone, cTotal] = counts[lesson.id];
    const quest = PROGRESS.quests[lesson.id];
    const cleared = Boolean(done[lesson.id]);
    return `<button class="quest ${state.lesson === lesson.id ? 'active' : ''} ${cleared ? 'cleared' : ''}" ${act('lesson', { id: lesson.id })} ${pressed(state.lesson === lesson.id)}
      aria-label="${esc(quest.code)} ${esc(quest.title)}，进度 ${cDone}/${cTotal}${cleared ? '，已结算' : ''}">
      <span class="q-code">${quest.code}</span>
      <span class="q-title">${esc(quest.title)}</span>
      <span class="q-meta"><span class="q-count">${cDone}/${cTotal}</span><span class="q-state">${cleared ? '✓ 已结算' : '进行中'}</span></span>
    </button>`;
  }).join('');
}

function renderChips() {
  const done = completion(state);
  chipsEl.innerHTML = LESSONS.map((lesson) => `<span class="chip ${done[lesson.id] ? 'done' : ''}">
    ${done[lesson.id] ? '✓' : '○'} ${esc(lesson.title)}</span>`).join('')
    + `<span class="chip ${done.all ? 'done' : ''}">${done.all ? '🏁 整课完成' : '整课未完成'}</span>`;
}

function renderGuild() {
  const rank = rankOf(state.guild.xp);
  if (rankNameEl) rankNameEl.textContent = rank.name;
  if (rankXpEl) rankXpEl.textContent = rank.next ? `${rank.xp} / ${rank.next.minXp} XP` : `${rank.xp} XP · 满级`;
  if (rankTitleEl) rankTitleEl.textContent = rank.title;
  if (xpFillEl) xpFillEl.style.width = `${Math.round(rank.progress * 100)}%`;

  if (questCardEl) {
    const quest = PROGRESS.quests[state.lesson];
    const cleared = completion(state)[state.lesson];
    const { counts } = progressOf(state);
    const [done, total] = counts[state.lesson];
    questCardEl.innerHTML = `<span class="q-code">${quest.code}</span>
      <strong>${esc(quest.title)}</strong>
      <p>${esc(quest.brief)}</p>
      <span class="q-progress">${cleared ? '✓ 已结算' : '进行中'} · ${done}/${total}</span>`;
  }
}

function renderPanel() {
  const text = LESSON_TEXT[state.lesson];
  const quest = PROGRESS.quests[state.lesson];
  panelTitle.textContent = `${quest.code} · ${quest.title}`;
  panelBody.innerHTML = `<p class="brief">${esc(quest.brief)} 完成奖励：+${quest.xp} XP。</p>`
    + text.body.map((p) => `<p>${esc(p)}</p>`).join('');
  panelBody.innerHTML += '<h3>操作提示</h3><ul class="hints">'
    + text.hints.map((hint) => `<li>${esc(hint)}</li>`).join('')
    + '</ul>';
  const feedback = state.feedback;
  feedbackEl.textContent = feedback.text;
  feedbackEl.className = 'hud-feedback'
    + (feedback.kind === 'ok' ? ' ok' : feedback.kind === 'error' ? ' error' : '');
}

function renderProgress() {
  const { counts } = progressOf(state);
  const [done, total] = counts[state.lesson];
  progressEl.textContent = `本环节进度 ${done}/${total} · 只统计模拟状态，答题与看说明不计入`;
  resetLessonBtn.dataset.act = JSON.stringify({ type: 'reset', lesson: state.lesson });
  resetLessonBtn.textContent = `重置「${LESSONS.find((l) => l.id === state.lesson).title}」`;
}

function viewFor(lesson) {
  if (lesson === 'intro') return renderIntro();
  if (lesson === 'connect') return renderConnect();
  if (lesson === 'care') return renderCare();
  return renderBuild();
}

function render(options = {}) {
  renderNav();
  renderChips();
  renderGuild();
  controlsEl.innerHTML = viewFor(state.lesson);
  renderPanel();
  renderProgress();

  const done = completion(state);
  // 本环节达标就当场给反馈（不是一次性弹窗，重置后自然消失）
  if (done[state.lesson]) {
    const banner = document.createElement('div');
    banner.className = 'done-banner';
    banner.textContent = state.lesson === 'build'
      ? '✅ 三件部件都在正确槽位：模拟装机练习完成（仅模拟，不代表真实机器能开机或组合兼容）。'
      : state.lesson === 'care'
        ? '✅ 关机、断电、轻擦三个分区：屏幕已清洁（具体方法仍以设备说明书为准）。'
        : state.lesson === 'connect'
          ? '✅ 两个模拟场景都接通了：信号已接通（仅模拟，不指示拔插真实线缆）。'
          : '✅ 设备就位、标签正确、部件卡都投对箱：本环节完成。';
    controlsEl.prepend(banner);
  }
  if (done.all && !lastCompleted.all) {
    const banner = document.createElement('div');
    banner.className = 'done-banner';
    banner.textContent = '🏁 四个环节的模拟操作都完成了：这台「模拟电脑」可以收工（仅模拟练习，不代表真实机器可用）。';
    controlsEl.prepend(banner);
  }
  lastCompleted = done;

  // 三渲二：把状态映射进 3D 世界（WebGL 不可用时 world 为 null）
  if (world) {
    try {
      world.update(visualState(state));
      // ?diag=1：把画布尺寸 / draw call / 着色器状态写到提示条上，并把这一帧读回成 <img>
      // （无头浏览器的页面截图抓不到 WebGL 内容，这样才看得到 3D 画面）
      if (params.has('diag') && hoverHint) {
        world.renderOnce();
        const stats = world.stats();
        const gl = world.renderer.getContext();
        stats.gl = gl.getParameter(gl.VERSION);
        stats.css = [canvasEl.clientWidth, canvasEl.clientHeight];
        stats.outlines = world.shadeInfo.outlineCount;
        hoverHint.textContent = 'diag ' + JSON.stringify(stats);

        const w = gl.drawingBufferWidth;
        const h = gl.drawingBufferHeight;
        const pixels = new Uint8Array(w * h * 4);
        gl.readPixels(0, 0, w, h, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
        const flat = document.createElement('canvas');
        flat.width = w;
        flat.height = h;
        const ctx = flat.getContext('2d');
        const frame = ctx.createImageData(w, h);
        for (let y = 0; y < h; y += 1) {
          frame.data.set(pixels.subarray((h - 1 - y) * w * 4, (h - y) * w * 4), y * w * 4);
        }
        ctx.putImageData(frame, 0, 0);
        let shot = document.getElementById('diagShot');
        if (!shot) {
          shot = document.createElement('img');
          shot.id = 'diagShot';
          shot.alt = '3D 画面回读';
          shot.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#0b1620;z-index:2';
          stageEl.append(shot);
        }
        shot.src = flat.toDataURL('image/png');
      }
    } catch (error) {
      console.warn('[world] 渲染失败，退回纯界面', error);
      world = null;
      stageEl.classList.add('no-webgl');
      if (hoverHint) {
        hoverHint.textContent = '3D 渲染失败：' + (error && error.stack
          ? String(error.stack).split('\n').slice(0, 3).join(' | ')
          : String(error));
      }
    }
  }

  if (options.focusAct) {
    const el = stageEl.querySelector(`[data-act='${options.focusAct}']`)
      ?? navEl.querySelector(`[data-act='${options.focusAct}']`);
    el?.focus();
  }
}

let toastTimer = null;

/** 环节结算：3D 礼花 + 顶部晋升提示（奖励只由 course.js 结算，这里只负责表现） */
function showReward(reward) {
  world?.celebrate(reward);
  if (!toastEl) return;
  toastEl.hidden = false;
  toastEl.className = 'toast show' + (reward.rankedUp ? ' rankup' : '');
  toastEl.innerHTML = '<strong>环节完成</strong><span>' + reward.quests.map(esc).join(' / ')
    + ' · +' + reward.xp + ' XP</span>'
    + (reward.rankedUp ? '<em>晋升为「' + esc(reward.rankAfter.name) + '」</em>' : '');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 4600);
}

function dispatch(action) {
  const active = document.activeElement;
  const focusAct = active?.dataset?.act;
  const result = apply(state, action);
  state = result.state;
  render({ focusAct });
  if (result.reward) showReward(result.reward);
}

// 所有可操作元素都走同一个入口：按钮自带文字，键盘 Tab / Enter 天然可用
document.addEventListener('click', (event) => {
  const el = event.target.closest('[data-act]');
  if (!el || el.disabled) return;
  try {
    dispatch(JSON.parse(el.dataset.act));
  } catch (error) {
    console.error('[course] 动作解析失败', error);
  }
});

// ?preview=intro|connect|care|build：把某个环节驱动到一个展示用状态（截图 / 美术验收用）
const PREVIEW_SCRIPTS = {
  intro: [
    ['intro-pick', { id: 'monitor' }], ['intro-place', { slot: 'monitor' }],
    ['intro-pick', { id: 'host' }], ['intro-place', { slot: 'host' }],
    ['intro-pick', { id: 'keyboard' }], ['intro-place', { slot: 'keyboard' }],
    ['intro-pick', { id: 'mouse' }], ['intro-place', { slot: 'mouse' }],
    ['intro-pick-label', { device: 'monitor' }], ['intro-label', { label: 'monitor' }],
    ['intro-pick-label', { device: 'host' }], ['intro-label', { label: 'host' }],
    ['intro-pick-card', { id: 'cpu' }], ['intro-drop-card', { bin: 'compute' }],
    ['intro-pick-card', { id: 'ram' }], ['intro-drop-card', { bin: 'memory' }]
  ],
  connect: [
    ['connect-cable', { cable: 'hdmi' }],
    ['connect-port', { device: 'pc', port: 'hdmi' }],
    ['connect-port', { device: 'monitor', port: 'hdmi' }]
  ],
  care: [
    ['care-power', {}], ['care-unplug', {}], ['care-tool', { tool: 'microfiber' }],
    ['care-strength', { strength: 'light' }],
    ['care-wipe', { zone: 'top' }], ['care-wipe', { zone: 'mid' }]
  ],
  build: [
    ['build-select', { part: 'cpu' }], ['build-place', { slot: 'cpu' }],
    ['build-select', { part: 'ram' }], ['build-place', { slot: 'ram' }]
  ]
};

// ?lesson=connect|care|build 直接切到某个环节（截图 / 验收用）
if (params.has('lesson')) {
  const wanted = LESSONS.find((lesson) => lesson.id === params.get('lesson'));
  if (wanted) state = apply(state, { type: 'lesson', id: wanted.id }).state;
}

if (params.has('preview')) {
  const lesson = params.get('preview');
  state = apply(state, { type: 'lesson', id: lesson }).state;
  for (const [type, extra] of PREVIEW_SCRIPTS[lesson] ?? []) {
    state = apply(state, { type, ...extra }).state;
  }
}

// 带 lesson / preview 参数时直接落到目标机位，不要从上一个工位飞过来（截图与验收用）
if (params.has('preview') || params.has('lesson')) world?.setLesson(state.lesson, true);

render();

// ---------------------------------------------------------------- 自检（?selftest=1）

/**
 * 在真实浏览器里按文档的 I1–I16 走一遍（能自动化的部分），
 * 结果打到控制台；无头环境没有手指，这也是触屏主路径的等价验证。
 */
function runSelfTest() {
  const results = [];
  const check = (name, ok, detail = '') => {
    results.push({ name, ok });
    console.log(`[selftest] ${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' :: ' + detail : ''}`);
  };
  const send = (action) => {
    const result = apply(state, action);
    state = result.state;
    return result.feedback;
  };
  const resetAll = () => { send({ type: 'reset', lesson: 'all' }); };

  resetAll();

  // I1/I2 认识：正确摆放 + 标签；放错给原因
  send({ type: 'intro-pick', id: 'host' });
  const wrongPlace = send({ type: 'intro-place', slot: 'monitor' });
  check('I2 放错位置给原因且不落位', wrongPlace.kind === 'error' && Object.keys(state.intro.desk).length === 0);

  for (const [id, slot] of [['monitor', 'monitor'], ['host', 'host'], ['keyboard', 'keyboard'], ['mouse', 'mouse']]) {
    send({ type: 'intro-pick', id });
    send({ type: 'intro-place', slot });
  }
  check('I1 四件设备落位', DESK_SLOTS.every((slot) => state.intro.desk[slot.id] === slot.accept));

  send({ type: 'intro-pick-label', device: 'host' });
  const wrongLabel = send({ type: 'intro-label', label: 'monitor' });
  check('I2 贴错标签给原因、不点亮', wrongLabel.kind === 'error' && !state.intro.labels.host);
  for (const device of DESK_DEVICES) {
    send({ type: 'intro-pick-label', device });
    send({ type: 'intro-label', label: device });
  }
  check('I1 标签全部正确', DESK_DEVICES.every((device) => state.intro.labels[device] === device));

  for (const [card, bin] of [['cpu', 'compute'], ['ram', 'memory'], ['gpu', 'graphics'], ['storage', 'longterm']]) {
    send({ type: 'intro-pick-card', id: card });
    send({ type: 'intro-drop-card', bin });
  }
  check('I1 四张卡片都投对箱', CARDS.every((card) => Boolean(state.intro.cards[card])) && completion(state).intro === true);

  // G1 环节完成时结算 XP，且只结算一次
  check('G1 环节完成结算 XP（+100）', state.guild.xp === 100 && state.guild.awarded.intro === true);
  send({ type: 'intro-label', label: 'host' });
  check('G1 重复动作不重复加 XP', state.guild.xp === 100);

  // I3/I4/I5 连线
  send({ type: 'lesson', id: 'connect' });
  send({ type: 'connect-cable', cable: 'dp' });
  const wrongPort = send({ type: 'connect-port', device: 'console', port: 'hdmi' });
  check('I4 DP 接 HDMI 口被拒且状态不变', wrongPort.kind === 'error' && portState(state, 'pc', 'console', 'hdmi') === null);

  send({ type: 'connect-cable', cable: 'hdmi' });
  send({ type: 'connect-port', device: 'pc', port: 'hdmi' });
  send({ type: 'connect-port', device: 'monitor', port: 'hdmi' });
  check('I3 电脑 → 显示器 HDMI 接通', portState(state, 'pc', 'pc', 'hdmi') === 'hdmi' && portState(state, 'pc', 'monitor', 'hdmi') === 'hdmi');

  send({ type: 'connect-scene', scene: 'console' });
  check('I5 切场景后原场景状态保留', portState(state, 'pc', 'pc', 'hdmi') === 'hdmi');
  send({ type: 'connect-cable', cable: 'hdmi' });
  send({ type: 'connect-port', device: 'console', port: 'hdmi' });
  send({ type: 'connect-port', device: 'monitor', port: 'hdmi' });
  check('I3/I5 两个场景都接通', completion(state).connect === true);

  const unplug = send({ type: 'connect-port', device: 'monitor', port: 'hdmi' });
  check('I3 可拔出重接', unplug.kind === 'info' && portState(state, 'console', 'monitor', 'hdmi') === null);
  send({ type: 'connect-cable', cable: 'hdmi' });
  send({ type: 'connect-port', device: 'console', port: 'hdmi' });
  send({ type: 'connect-port', device: 'monitor', port: 'hdmi' });
  check('拔出后能重新接通', completion(state).connect === true);

  // I6 保养
  send({ type: 'lesson', id: 'care' });
  const early = send({ type: 'care-tool', tool: 'microfiber' });
  check('I6 没关机就取工具被拦', early.kind === 'error' && state.care.tool === null);
  send({ type: 'care-power' });
  const unplugTooEarly = send({ type: 'care-unplug' });
  check('I6 已关机可以拔电', unplugTooEarly.kind === 'ok' && state.care.plugged === false);
  send({ type: 'care-tool', tool: 'microfiber' });
  send({ type: 'care-strength', strength: 'heavy' });
  const heavy = send({ type: 'care-wipe', zone: 'top' });
  check('I6 重压留划痕且可撤销', heavy.kind === 'error' && state.care.zones.top === 'mark');
  send({ type: 'care-undo' });
  check('I6 撤销把痕迹退回去', state.care.zones.top === 'dirty');
  send({ type: 'care-tool', tool: 'spray' });
  const spray = send({ type: 'care-wipe', zone: 'mid' });
  check('I6 直接喷液留水痕', spray.kind === 'error' && state.care.zones.mid === 'water');
  send({ type: 'care-undo' });
  send({ type: 'care-tool', tool: 'microfiber' });
  send({ type: 'care-strength', strength: 'light' });
  for (const zone of ZONES) send({ type: 'care-wipe', zone: zone.id });
  send({ type: 'care-stow' });
  check('I6 正确顺序 + 轻擦三区完成', completion(state).care === true);

  // I7/I8/I9 装机
  send({ type: 'lesson', id: 'build' });
  send({ type: 'build-select', part: 'ram' });
  const wrongSlot = send({ type: 'build-place', slot: 'cpu' });
  check('I8 错槽给原因且状态不变', wrongSlot.kind === 'error' && Object.keys(state.build.installed).length === 0);
  for (const part of BUILD_PARTS) {
    send({ type: 'build-select', part });
    send({ type: 'build-place', slot: part });
  }
  check('I7 三件到位', completion(state).build === true);

  const duplicate = send({ type: 'build-select', part: 'cpu' });
  check('I8 已装部件不能重复拿', duplicate.kind === 'error' && state.build.selected === null);
  const undone = send({ type: 'build-undo' });
  check('I9 撤销只退最近一次', undone.kind === 'info' && !state.build.installed.gpu && state.build.installed.cpu === true);

  // I15 通关判定与旁路
  const before = completion(state).all;
  send({ type: 'skip' });
  send({ type: 'answer', correct: true });
  check('I15 没有跳过与答题通关', before === false && completion(state).all === false);

  send({ type: 'build-select', part: 'gpu' });
  const beforeReinstall = state.guild.xp;
  send({ type: 'build-place', slot: 'gpu' });
  check('I15 补回动作后整课完成', completion(state).all === true);
  check('G2 拆装重装不重复结算 XP', state.guild.xp === beforeReinstall && state.guild.xp === 400);
  check('G2 四个环节都已结算', LESSONS.every((lesson) => state.guild.awarded[lesson.id]));
  check('G2 满 XP 是「硬件大师」', rankOf(state.guild.xp).name === '硬件大师' && rankOf(0).name === '见习学员');

  // G3 3D：着色器编译 & 三渲二管线
  if (world) {
    check('G3 自定义 shader 全部编译通过', world.shaderErrors.length === 0, world.shaderErrors.join(' | ').slice(0, 120));
    check('G3 三渲二描边已生成', world.shadeInfo.outlineCount > 20, 'outlines=' + world.shadeInfo.outlineCount);
    const visual = visualState(state);
    check('G3 状态映射带课程等级', visual.guild.rank.name === '硬件大师' && visual.quests.every((quest) => quest.done));

    world.update(visual, { instant: true });
    const probe = world.probeFirstHotspot();
    const hit = probe ? world.hitTest(probe.x, probe.y) : null;
    check('G3 射线拾取：点 3D 物体能命中热点', Boolean(hit), probe ? ('probe=' + probe.label + ' → ' + (hit ? hit.label : 'miss')) : 'no hotspot');
    const missed = world.hitTest(4, 4);
    check('G3 空白处不会误触热点', missed === null);
  } else {
    check('G3 3D 世界可用（无 WebGL 时本项不通过）', false, worldError ?? '');
  }

  send({ type: 'reset', lesson: 'all' });
  check('I9 全部重置后清空完成标记', completion(state).all === false && state.care.powered === true);
  check('G4 全部重置会清空练习进度', state.guild.xp === 0 && Object.keys(state.guild.awarded).length === 0);

  // 触控目标尺寸（I13）：先把操作面板打开，检查的是真实可见的按钮
  if (drawerEl) drawerEl.hidden = false;
  render();
  const small = [...document.querySelectorAll('#stage button, #nav button')]
    .filter((el) => {
      const rect = el.getBoundingClientRect();
      return rect.width > 0 && (rect.width < 44 || rect.height < 44);
    });
  check('I13 所有按钮不小于 44×44 CSS px', small.length === 0, small.map((el) => el.textContent.trim().slice(0, 12)).join(' / '));

  // 不依赖悬停（I12 / I16）：所有信息都在文本里
  const unlabelled = [...document.querySelectorAll('#stage button, #nav button')]
    .filter((el) => !(el.getAttribute('aria-label') || el.textContent.trim()));
  check('所有按钮都有可见文字或 aria-label', unlabelled.length === 0);

  if (drawerEl) drawerEl.hidden = true;

  // 自检跑完把相机拉回当前工位，别停在上一段运镜中间（截图验收用）
  world?.setLesson(state.lesson, true);

  const failed = results.filter((r) => !r.ok);
  const summary = (failed.length ? 'COURSE_FAIL' : 'COURSE_PASS') + ' (' + (results.length - failed.length) + '/' + results.length + ')';
  console.log('[selftest] ' + summary);

  // 无头环境不一定抓得到 console，把结果也写进页面，截图即可验收
  const out = document.createElement('section');
  out.id = 'selftestOut';
  out.style.cssText = 'position:fixed;top:12px;right:12px;z-index:30;width:380px;max-height:86vh;overflow:auto;padding:12px;border:2px solid #9fc4ac;border-radius:12px;background:rgba(12,22,29,0.96);color:#d7f5ea;font:11px/1.55 monospace;box-shadow:0 18px 40px rgba(0,0,0,0.5)';
  out.innerHTML = '<strong>自检结果：' + summary + '</strong>'
    + '<ul style="margin:8px 0 0;padding-left:18px">'
    + results.map((r) => '<li>' + (r.ok ? 'ok' : 'FAIL') + ' · ' + String(r.name).replace(/[<>&]/g, '') + '</li>').join('')
    + '</ul>';
  // 放在导航下面，截图一眼就能看到（页面很长，放 body 末尾会被埋在下面）
  const navRef = document.getElementById('nav');
  if (navRef) navRef.after(out);
  else document.body.append(out);

  render();
}

if (params.has('selftest')) {
  try {
    runSelfTest();
  } catch (error) {
    const box = document.createElement('pre');
    box.id = 'selftestOut';
    box.style.cssText = 'margin:12px 16px;padding:12px;border:2px solid #e0b6a2;border-radius:12px;background:#fcefe8;color:#8c3f22;white-space:pre-wrap;font:12px/1.6 monospace';
    box.textContent = '自检出错：' + (error && error.stack ? error.stack : String(error));
    const nav = document.getElementById('nav');
    if (nav) nav.after(box);
    console.error('[selftest] error', error);
  }
}
