/**
 * Hardware Course · 硬件课：状态机（纯函数，可单测）。
 *
 * 在《01｜硬件课程与装机模拟 Agent 项目文档》第 3 节的四个环节之上，
 * 加了一层「课程环节」：每个环节对应一条进度，完成时记 XP 与徽章，按 XP 升等级。
 * 四个环节都靠「拿起 / 放置 / 插拔 / 擦拭」这些模拟动作推进；
 * 答题、看说明、点「下一步」都不产生完成标记，也不存在「跳过」动作。
 *
 * 约定：
 * - 状态全部在内存里，重置即重建；不读写 localStorage、不发请求；
 * - 每件组件都有稳定 id、中文名称、通俗用途、示意参数与「示意价格：未设定」；
 * - 动作 = { type, ... }，apply() 返回新的 state、一条反馈 { kind, text } 与本次奖励；
 * - 完成判定只看模拟状态，不看反馈文本、不看是否点过说明；
 * - 奖励只发一次：拆掉重装不会重复加 XP，只有「全部重置」会把练习进度一起清空。
 */

const clone = (value) => JSON.parse(JSON.stringify(value));

export const LESSONS = [
  { id: 'intro', title: '认识电脑', icon: '🖥️' },
  { id: 'connect', title: '虚拟连线', icon: '🔌' },
  { id: 'care', title: '保养判断', icon: '🧽' },
  { id: 'build', title: '虚拟装机', icon: '🧩' }
];

// ---------------------------------------------------------------- 课程进度

/** 四个环节：与环节一一对应，完成条件仍然只看 completion() */
export const PROGRESS = {
  xpPerQuest: 100,
  quests: {
    intro: { id: 'intro', code: '环节 Ⅰ', title: '识器之眼', brief: '把桌面上的设备认全，把内部件分进正确的箱子。', xp: 100 },
    connect: { id: 'connect', code: '环节 Ⅱ', title: '接线之手', brief: '把电脑和游戏主机分别接到显示器上。', xp: 100 },
    care: { id: 'care', code: '环节 Ⅲ', title: '护屏之心', brief: '关机断电，用正确的工具和力度把屏幕擦干净。', xp: 100 },
    build: { id: 'build', code: '环节 Ⅳ', title: '装机之魂', brief: '把 CPU、内存、显卡放进各自该去的槽位。', xp: 100 }
  },
  ranks: [
    { id: 'novice', name: '见习学员', minXp: 0, title: '刚在门口报到的学员' },
    { id: 'tinker', name: '装机技师', minXp: 100, title: '第一台机器已经能独立装好' },
    { id: 'artisan', name: '硬件工匠', minXp: 200, title: '每一条线都知道该去哪' },
    { id: 'master', name: '课程导师', minXp: 300, title: '硬件知识随手可取' },
    { id: 'legend', name: '硬件大师', minXp: 400, title: '四个环节都完成了' }
  ]
};

/** 由 XP 取当前等级与下一级（纯函数，界面与自检共用） */
export function rankOf(xp = 0) {
  const safeXp = Number.isFinite(xp) ? Math.max(0, xp) : 0;
  let index = 0;
  PROGRESS.ranks.forEach((rank, i) => {
    if (safeXp >= rank.minXp) index = i;
  });
  const rank = PROGRESS.ranks[index];
  const next = PROGRESS.ranks[index + 1] ?? null;
  const span = next ? next.minXp - rank.minXp : 1;
  return {
    ...rank,
    index,
    xp: safeXp,
    next,
    // 0~1：距离下一级的进度（满级固定 1）
    progress: next ? Math.min(1, Math.max(0, (safeXp - rank.minXp) / span)) : 1,
    toNext: next ? Math.max(0, next.minXp - safeXp) : 0
  };
}

export const DESK_DEVICES = ['monitor', 'host', 'keyboard', 'mouse'];

export const DEVICES = {
  host: { name: '主机', use: '运算和输出都在里面，屏幕只是显示。' },
  monitor: { name: '显示器', use: '负责显示画面，本身不做运算。' },
  keyboard: { name: '键盘', use: '用来输入文字和快捷键。' },
  mouse: { name: '鼠标', use: '用来移动指针、点按操作。' },
  laptop: { name: '笔记本', use: '把主机、屏幕和键盘做在一起，不用外接也能用。' }
};

/** 桌面上的落位（每件设备一个位置，放错位置给原因） */
export const DESK_SLOTS = [
  { id: 'monitor', label: '屏幕位', accept: 'monitor' },
  { id: 'host', label: '主机位', accept: 'host' },
  { id: 'keyboard', label: '键盘位', accept: 'keyboard' },
  { id: 'mouse', label: '鼠标位', accept: 'mouse' }
];

/** 内部部件卡与分类箱：投对箱才算数 */
export const CARDS = ['cpu', 'ram', 'gpu', 'storage'];

export const BINS = [
  { id: 'compute', label: '运算（做计算）' },
  { id: 'memory', label: '暂存（运行时数据）' },
  { id: 'graphics', label: '图形（显存相关）' },
  { id: 'longterm', label: '长期存储（断电还在）' }
];

export const CARD_INFO = {
  cpu: { name: 'CPU', bin: 'compute', use: '负责运算，程序跑得快不快主要看它。' },
  ram: { name: '内存', bin: 'memory', use: '给正在运行的程序临时存放数据，断电就清空。' },
  gpu: { name: '显卡', bin: 'graphics', use: '负责图形计算，它自己的显存专门放画面数据。' },
  storage: { name: '硬盘', bin: 'longterm', use: '长期存放系统、文件和游戏，断电也在。' }
};

export const CABLES = {
  hdmi: { name: 'HDMI 线', note: '既能传画面也能传声音。' },
  dp: { name: 'DP 线', note: '常见于显示器，长得和 HDMI 不一样。' }
};

/** 两个场景各自独立的端口状态 */
export const SCENES = {
  pc: {
    label: '电脑 → 显示器',
    devices: {
      pc: { name: '电脑主机', ports: { hdmi: 'HDMI', dp: 'DP' } },
      monitor: { name: '显示器', ports: { hdmi: 'HDMI', dp: 'DP' } }
    }
  },
  console: {
    label: '游戏主机 → 显示器',
    devices: {
      console: { name: '游戏主机', ports: { hdmi: 'HDMI' } },
      monitor: { name: '显示器', ports: { hdmi: 'HDMI' } }
    }
  }
};

export const TOOLS = {
  microfiber: { name: '超细纤维布', safe: true },
  spray: { name: '屏幕清洁喷雾', safe: true, note: '按说明喷在布上，不要直接喷屏幕。' },
  paper: { name: '纸巾', safe: false, note: '纸巾可能留纤维，长期擦会磨花涂层。' },
  corrosive: { name: '腐蚀性清洁剂', safe: false, note: '会腐蚀屏幕涂层，绝对不要用。' }
};

export const ZONES = [
  { id: 'top', label: '上区' },
  { id: 'mid', label: '中区' },
  { id: 'bottom', label: '下区' }
];

export const BUILD_PARTS = ['cpu', 'ram', 'gpu'];

export const BUILD_SLOTS = [
  { id: 'cpu', label: 'CPU 槽', accept: 'cpu' },
  { id: 'ram', label: '内存槽', accept: 'ram' },
  { id: 'gpu', label: '显卡槽', accept: 'gpu' }
];

export const BUILD_INFO = {
  cpu: { name: 'CPU', use: '负责运算。', specs: '示意参数：8 核 / 4.2–5.0 GHz', price: '示意价格：未设定' },
  ram: { name: '内存', use: '给运行中的程序暂存数据。', specs: '示意参数：32 GB / 6000 MT/s', price: '示意价格：未设定' },
  gpu: { name: '显卡', use: '负责图形计算，自带显存。', specs: '示意参数：16 GB 显存 / 三风扇', price: '示意价格：未设定' }
};

const MAX_CARE_HISTORY = 20;

export function createState() {
  return {
    lesson: 'intro',
    intro: {
      picked: null,
      desk: {},          // slotId -> deviceId
      pickedDevice: null, // 贴标签时先选中的设备
      labels: {},        // deviceId -> labelId
      pickedCard: null,
      cards: {},         // cardId -> binId（投对才算）
      counts: { compute: 0, memory: 0, graphics: 0, longterm: 0 }
    },
    connect: {
      scene: 'pc',
      cable: null,
      pending: null,     // { device, port }
      linksByScene: { pc: [], console: [] }
    },
    care: {
      powered: true,
      plugged: true,
      tool: null,
      strength: null,
      zones: { top: 'dirty', mid: 'dirty', bottom: 'dirty' },
      stowed: false,
      history: []
    },
    build: {
      selected: null,
      installed: {},
      undo: []
    },
    guild: {
      xp: 0,
      awarded: {}   // lessonId -> true，奖励只发一次
    },
    lastReward: null,
    feedback: { kind: 'info', text: '先拿起一件部件，再点它该去的位置。' }
  };
}

const say = (kind, text) => ({ kind, text });

const emptySlots = () => [null, null, null];

function sceneLinks(state, scene = state.connect.scene) {
  return state.connect.linksByScene[scene] ?? emptySlots();
}

function findLink(state, scene, device, port) {
  return sceneLinks(state, scene).find(
    (link) => (link.from.device === device && link.from.port === port)
      || (link.to.device === device && link.to.port === port)
  ) ?? null;
}

/** 只读：某端口当前插着什么线 */
export function portState(state, scene, device, port) {
  const link = findLink(state, scene, device, port);
  return link ? link.cable : null;
}

/** 只读：完成情况（唯一的完成判定来源） */
export function completion(state) {
  const { intro, care, build } = state;

  const deskDone = DESK_SLOTS.every((slot) => intro.desk[slot.id] === slot.accept);
  const labelsDone = DESK_DEVICES.every((device) => intro.labels[device] === device);
  const cardsDone = CARDS.every((card) => Boolean(intro.cards[card]));

  const linkOf = (scene, cable, a, b) => sceneLinks(state, scene).some((link) => link.cable === cable
    && ((link.from.device === a.device && link.from.port === a.port && link.to.device === b.device && link.to.port === b.port)
      || (link.from.device === b.device && link.from.port === b.port && link.to.device === a.device && link.to.port === a.port)));

  const connectDone = linkOf('pc', 'hdmi', { device: 'pc', port: 'hdmi' }, { device: 'monitor', port: 'hdmi' })
    && linkOf('console', 'hdmi', { device: 'console', port: 'hdmi' }, { device: 'monitor', port: 'hdmi' });

  const careDone = !care.powered && !care.plugged && care.strength === 'light'
    && ZONES.every((zone) => care.zones[zone.id] === 'clean');

  const buildDone = BUILD_PARTS.every((part) => Boolean(build.installed[part]));

  return {
    intro: deskDone && labelsDone && cardsDone,
    connect: connectDone,
    care: careDone,
    build: buildDone,
    all: deskDone && labelsDone && cardsDone && connectDone && careDone && buildDone
  };
}

/** 只读：给界面用的进度文案 */
export function progressOf(state) {
  const done = completion(state);
  const counts = {
    intro: [DESK_SLOTS.filter((s) => state.intro.desk[s.id] === s.accept).length + DESK_DEVICES.filter((d) => state.intro.labels[d] === d).length + CARDS.filter((c) => state.intro.cards[c]).length, DESK_SLOTS.length + DESK_DEVICES.length + CARDS.length],
    connect: [['pc', 'console'].filter((scene) => {
      const link = (cable, a, b) => sceneLinks(state, scene).some((l) => l.cable === cable
        && ((l.from.device === a.device && l.from.port === a.port && l.to.device === b.device && l.to.port === b.port)
          || (l.from.device === b.device && l.from.port === b.port && l.to.device === a.device && l.to.port === a.port)));
      if (scene === 'pc') return link('hdmi', { device: 'pc', port: 'hdmi' }, { device: 'monitor', port: 'hdmi' });
      return link('hdmi', { device: 'console', port: 'hdmi' }, { device: 'monitor', port: 'hdmi' });
    }).length, 2],
    care: [ZONES.filter((zone) => state.care.zones[zone.id] === 'clean').length
      + (!state.care.powered ? 1 : 0) + (!state.care.plugged ? 1 : 0), ZONES.length + 2],
    build: [BUILD_PARTS.filter((part) => state.build.installed[part]).length, BUILD_PARTS.length]
  };
  return { done, counts };
}

// ---------------------------------------------------------------- 动作

/**
 * 执行一个动作，并在状态真正达标时结算课程环节。
 * @returns {{state: object, feedback: {kind: 'ok'|'error'|'info', text: string}, reward: null|object}}
 */
export function apply(state, action) {
  const next = clone(state);
  const result = reduce(next, action ?? {});
  const before = rankOf(next.guild.xp);

  const done = completion(next);
  const gained = [];
  for (const lesson of LESSONS) {
    if (!done[lesson.id] || next.guild.awarded[lesson.id]) continue;
    const quest = PROGRESS.quests[lesson.id];
    next.guild.awarded[lesson.id] = true;
    next.guild.xp += quest.xp;
    gained.push(quest);
  }

  let reward = null;
  if (gained.length) {
    const after = rankOf(next.guild.xp);
    const xp = gained.reduce((sum, quest) => sum + quest.xp, 0);
    const names = gained.map((quest) => '「' + quest.title + '」').join('、');
    next.feedback = say('ok', result.text + ' 课程记下了环节' + names + '，+' + xp + ' XP。'
      + (after.index > before.index ? ' 晋升为「' + after.name + '」。' : ''));
    reward = {
      quests: gained.map((quest) => quest.title),
      xp,
      rankBefore: before,
      rankAfter: after,
      rankedUp: after.index > before.index
    };
  } else {
    next.feedback = result;
  }
  next.lastReward = reward;
  return { state: next, feedback: next.feedback, reward };
}

function reduce(state, action) {
  switch (action.type) {
    // ------------------------------------------------------------ 认识电脑
    case 'lesson': {
      if (!LESSONS.some((lesson) => lesson.id === action.id)) return say('error', '没有这个环节');
      state.lesson = action.id;
      return say('info', `已切到「${LESSONS.find((l) => l.id === action.id).title}」。`);
    }
    case 'intro-pick': {
      if (!DEVICES[action.id]) return say('error', '没有这件部件');
      state.intro.picked = action.id;
      return say('info', `拿起了${DEVICES[action.id].name}：${DEVICES[action.id].use}`);
    }
    case 'intro-place': {
      const { picked } = state.intro;
      const slot = DESK_SLOTS.find((s) => s.id === action.slot);
      if (!picked) return say('error', '先拿起一件部件，再点位置');
      if (!slot) return say('error', '这里不是桌面上的位置');
      if (picked === 'laptop') {
        state.intro.picked = null;
        return say('error', `${DEVICES.laptop.name}不需要摆在这张桌面上：${DEVICES.laptop.use}`);
      }
      if (slot.accept !== picked) {
        state.intro.picked = null;
        return say('error', `这里是${slot.label}，放不下${DEVICES[picked].name}（${DEVICES[picked].use}）`);
      }
      const occupied = Object.entries(state.intro.desk).find(([, device]) => device === picked);
      if (occupied) return say('error', `${DEVICES[picked].name}已经放好了`);
      state.intro.desk[slot.id] = picked;
      state.intro.picked = null;
      return say('ok', `${DEVICES[picked].name}放好了，点它旁边的标签给它贴上名字。`);
    }
    case 'intro-pick-label': {
      if (!state.intro.desk[action.device] && !DEVICES[action.device]) return say('error', '先把它放到桌面上');
      if (!state.intro.desk[action.device]) return say('error', `先把${DEVICES[action.device].name}放到桌面上，再贴标签`);
      state.intro.pickedDevice = action.device;
      return say('info', `要给${DEVICES[action.device].name}贴哪个标签？点下面的名称标签。`);
    }
    case 'intro-label': {
      const device = state.intro.pickedDevice;
      if (!device) return say('error', '先点一件设备，再点名称标签');
      if (!DEVICES[action.label] || action.label === 'laptop') return say('error', '这不是桌面设备的标签');
      if (action.label !== device) {
        state.intro.pickedDevice = null;
        return say('error', `标签贴错了：${DEVICES[action.label].name}是${DEVICES[action.label].use}，和这件不一样。`);
      }
      state.intro.labels[device] = device;
      state.intro.pickedDevice = null;
      return say('ok', `标签正确，${DEVICES[device].name}点亮了。`);
    }
    case 'intro-pick-card': {
      if (!CARD_INFO[action.id]) return say('error', '没有这张卡片');
      state.intro.pickedCard = action.id;
      return say('info', `拿起${CARD_INFO[action.id].name}卡片：${CARD_INFO[action.id].use}`);
    }
    case 'intro-drop-card': {
      const card = state.intro.pickedCard;
      const bin = BINS.find((b) => b.id === action.bin);
      if (!card) return say('error', '先拿起一张部件卡');
      if (!bin) return say('error', '这不是分类箱');
      if (state.intro.cards[card]) return say('error', `${CARD_INFO[card].name}已经投过箱了`);
      if (CARD_INFO[card].bin !== bin.id) {
        state.intro.pickedCard = null;
        return say('error', `投错箱了：${CARD_INFO[card].name}是${CARD_INFO[card].use}找找更合适的箱子。`);
      }
      state.intro.cards[card] = bin.id;
      state.intro.counts[bin.id] += 1;
      state.intro.pickedCard = null;
      return say('ok', `${CARD_INFO[card].name}投进了「${bin.label}」，计数 +1。`);
    }

    // ------------------------------------------------------------ 虚拟连线
    case 'connect-scene': {
      if (!SCENES[action.scene]) return say('error', '没有这个场景');
      state.connect.scene = action.scene;
      state.connect.cable = null;
      state.connect.pending = null;
      return say('info', `切到「${SCENES[action.scene].label}」，这个场景的连线单独记录。`);
    }
    case 'connect-cable': {
      if (!CABLES[action.cable]) return say('error', '线盒里没有这根线');
      state.connect.cable = action.cable;
      state.connect.pending = null;
      return say('info', `拿起${CABLES[action.cable].name}：${CABLES[action.cable].note}`);
    }
    case 'connect-port': {
      const scene = SCENES[state.connect.scene];
      const device = scene.devices[action.device];
      if (!device) return say('error', '这个场景里没有这台设备');
      const portLabel = device.ports[action.port];
      if (!portLabel) return say('error', '这个设备没有这个端口');

      // 已经插着线 → 拔出
      const existing = findLink(state, state.connect.scene, action.device, action.port);
      if (existing) {
        state.connect.linksByScene[state.connect.scene] = sceneLinks(state)
          .filter((link) => link !== existing);
        return say('info', '线已拔出，端口恢复为空。');
      }

      const cable = state.connect.cable;
      if (!cable) return say('error', '先从线盒里拿一根线');
      if (cable !== action.port) {
        return say('error', `这个端口标的是 ${portLabel}，${CABLES[cable].name}插不进去——换一根线试试。`);
      }
      if (!state.connect.pending) {
        state.connect.pending = { device: action.device, port: action.port };
        return say('info', `${device.name}的 ${portLabel} 接好一端了，再点另一台设备的端口。`);
      }
      if (state.connect.pending.device === action.device && state.connect.pending.port === action.port) {
        state.connect.pending = null;
        return say('info', '取消这一端，重新点。');
      }
      const link = {
        cable,
        from: { ...state.connect.pending },
        to: { device: action.device, port: action.port }
      };
      state.connect.linksByScene[state.connect.scene] = [...sceneLinks(state), link];
      state.connect.pending = null;
      return say('ok', `信号已接通：${scene.devices[link.from.device].name} → ${device.name}（${cable.toUpperCase()}）。`);
    }
    case 'connect-reset': {
      state.connect.linksByScene[state.connect.scene] = [];
      state.connect.cable = null;
      state.connect.pending = null;
      return say('info', '这个场景的连线清空了。');
    }

    // ------------------------------------------------------------ 保养判断
    case 'care-power': {
      if (!state.care.powered) return say('info', '已经关机了。');
      state.care.powered = false;
      const before = state.care.history.length;
      state.care.history.push({ powered: true });
      if (state.care.history.length > MAX_CARE_HISTORY) state.care.history.splice(0, state.care.history.length - MAX_CARE_HISTORY);
      void before;
      return say('ok', '电源灯熄灭了。下一步：把插头拔掉。');
    }
    case 'care-unplug': {
      if (state.care.powered) return say('error', '先关机再拔电——带电操作不安全。');
      if (!state.care.plugged) return say('info', '已经拔掉了。');
      state.care.plugged = false;
      state.care.history.push({ plugged: true });
      return say('ok', '插头离开了插座。现在可以从工具架上拿工具。');
    }
    case 'care-tool': {
      if (state.care.powered) return say('error', '先关机：屏幕亮着时别动清洁工具。');
      if (!TOOLS[action.tool]) return say('error', '工具架上没有这个工具');
      state.care.tool = action.tool;
      if (!TOOLS[action.tool].safe) {
        return say('error', `${TOOLS[action.tool].name}：${TOOLS[action.tool].note}（可以放回工具架换一个）`);
      }
      return say('info', `拿起了${TOOLS[action.tool].name}。${TOOLS[action.tool].note ?? ''}`);
    }
    case 'care-strength': {
      if (!state.care.tool) return say('error', '先拿工具，再选力度');
      if (!['light', 'heavy'].includes(action.strength)) return say('error', '力度只有「轻擦」和「重压」两档');
      state.care.strength = action.strength;
      return say('info', action.strength === 'light' ? '选了「轻擦」。' : '选了「重压」——屏幕上会留划痕，确认要这么做吗？');
    }
    case 'care-wipe': {
      const zone = ZONES.find((z) => z.id === action.zone);
      if (!zone) return say('error', '没有这个屏幕分区');
      if (!state.care.tool) return say('error', '先从工具架上拿起清洁工具');
      if (!state.care.strength) return say('error', '先选力度档位（轻擦 / 重压）');
      state.care.stowed = false;
      const before = { ...state.care.zones };

      if (state.care.powered) {
        state.care.zones[zone.id] = 'hazard';
        state.care.history.push({ zones: before });
        return say('error', `带电擦拭太危险：${zone.label}出现了警示痕迹。先关机断电再来。`);
      }
      if (!state.care.plugged && state.care.tool === 'corrosive') {
        state.care.zones[zone.id] = 'hazard';
        state.care.history.push({ zones: before });
        return say('error', `${zone.label}被腐蚀性清洁剂损伤了，涂层会花——换超细纤维布重来。`);
      }
      if (state.care.tool === 'spray') {
        state.care.zones[zone.id] = 'water';
        state.care.history.push({ zones: before });
        return say('error', `直接把清洁喷雾喷到${zone.label}上会进液：出现水痕。应该喷在布上再擦。`);
      }
      if (state.care.tool === 'paper') {
        state.care.zones[zone.id] = 'mark';
        state.care.history.push({ zones: before });
        return say('error', `纸巾在${zone.label}上留下纤维和细划痕，别用纸巾擦屏幕。`);
      }
      if (state.care.strength === 'heavy') {
        state.care.zones[zone.id] = 'mark';
        state.care.history.push({ zones: before });
        return say('error', `「重压」把${zone.label}压出了划痕。切回「轻擦」再擦一次可以补救。`);
      }
      state.care.zones[zone.id] = 'clean';
      state.care.history.push({ zones: before });
      return say('ok', `${zone.label}擦干净了（超细纤维布 + 轻擦）。`);
    }
    case 'care-stow': {
      if (!state.care.tool) return say('error', '手里还没有工具');
      state.care.tool = null;
      state.care.stowed = true;
      const done = ZONES.every((zone) => state.care.zones[zone.id] === 'clean');
      return say(done ? 'ok' : 'info', done ? '工具收起。三个分区都干净了。' : '工具收起，但还有分区没擦干净。');
    }
    case 'care-undo': {
      if (!state.care.history.length) return say('info', '没有可撤销的步骤');
      const last = state.care.history.pop();
      if (last.zones) state.care.zones = last.zones;
      if (last.powered) state.care.powered = true;
      if (last.plugged) state.care.plugged = true;
      return say('info', '撤销了上一步。');
    }
    case 'care-reset': {
      state.care = { powered: true, plugged: true, tool: null, strength: null, zones: { top: 'dirty', mid: 'dirty', bottom: 'dirty' }, stowed: false, history: [] };
      return say('info', '清洁操作台已重置。');
    }

    // ------------------------------------------------------------ 虚拟装机
    case 'build-select': {
      if (!BUILD_INFO[action.part]) return say('error', '零件盘里没有这件部件');
      if (state.build.installed[action.part]) return say('error', `${BUILD_INFO[action.part].name}已经装进主板了，点槽位可以取下`);
      state.build.selected = action.part;
      return say('info', `拿起了${BUILD_INFO[action.part].name}：${BUILD_INFO[action.part].use}`);
    }
    case 'build-place': {
      const slot = BUILD_SLOTS.find((s) => s.id === action.slot);
      const part = state.build.selected;
      if (!part) return say('error', '先从零件盘拿起一件部件');
      if (!slot) return say('error', '这里不是插槽');
      if (state.build.installed[part]) return say('error', `${BUILD_INFO[part].name}已经放进去了`);
      if (slot.accept !== part) {
        state.build.selected = null;
        return say('error', `${BUILD_INFO[part].name}只能放进它自己的槽，这里是${slot.label}。`);
      }
      state.build.installed[part] = true;
      state.build.undo.push(part);
      state.build.selected = null;
      const count = BUILD_PARTS.filter((p) => state.build.installed[p]).length;
      return say('ok', `${BUILD_INFO[part].name}到位了（${count}/${BUILD_PARTS.length}）。`);
    }
    case 'build-remove': {
      if (!state.build.installed[action.part]) return say('error', '这个槽是空的');
      delete state.build.installed[action.part];
      state.build.undo = state.build.undo.filter((p) => p !== action.part);
      return say('info', `${BUILD_INFO[action.part].name}取下来了，槽位回空。`);
    }
    case 'build-undo': {
      const part = state.build.undo.pop();
      if (!part) return say('info', '没有可撤销的放置');
      delete state.build.installed[part];
      return say('info', `撤销了最近一次放置：${BUILD_INFO[part].name}回到零件盘。`);
    }
    case 'build-reset': {
      state.build = { selected: null, installed: {}, undo: [] };
      return say('info', '装机练习已重置。');
    }

    // ------------------------------------------------------------ 全局
    case 'reset': {
      if (action.lesson === 'all') {
        const fresh = createState();
        Object.assign(state, fresh);
        return say('info', '已全部重置：四个环节都回到初始状态。');
      }
      const fresh = createState();
      if (LESSONS.some((lesson) => lesson.id === action.lesson)) {
        state[action.lesson] = fresh[action.lesson];
        return say('info', `「${LESSONS.find((l) => l.id === action.lesson).title}」已重置。`);
      }
      return say('error', '没有这个环节');
    }
    default:
      return say('error', '没有这个动作');
  }
}
