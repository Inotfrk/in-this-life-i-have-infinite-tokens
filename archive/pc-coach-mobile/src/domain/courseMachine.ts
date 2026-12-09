/**
 * Pre-group 4-stage interactive hardware learning state machine (pure, immutable, zero-skip).
 *
 * Preserves all rules from `apps/hardware-course/src/course.js`:
 * 1. `intro` (认识电脑): place 4 desk devices + attach name labels + sort 4 component cards into bins
 * 2. `connect` (虚拟连线): 2 independent scenes (`pc`, `console`), keyed port rejection, tap-to-unplug
 * 3. `care` (保养判断): strict safety order (power off -> unplug -> tool -> light strength -> wipe zones -> stow)
 * 4. `build` (虚拟装机): pick & place CPU/RAM/GPU, wrong-slot rejection, tap-to-remove, undo/reset
 */

export type LessonId = 'intro' | 'connect' | 'care' | 'build';
export type FeedbackKind = 'ok' | 'error' | 'info';

export interface Feedback {
  kind: FeedbackKind;
  text: string;
}

export type DeskDeviceId = 'monitor' | 'host' | 'keyboard' | 'mouse';
export type IntroPartId = DeskDeviceId | 'laptop';
export type CardId = 'cpu' | 'ram' | 'gpu' | 'storage';
export type BinId = 'compute' | 'memory' | 'graphics' | 'longterm';
export type CableId = 'hdmi' | 'dp';
export type ConnectSceneId = 'pc' | 'console';
export type CareToolId = 'microfiber' | 'spray' | 'paper' | 'corrosive';
export type CareStrength = 'light' | 'heavy';
export type CareZoneId = 'top' | 'mid' | 'bottom';
export type CareZoneStatus = 'dirty' | 'clean' | 'hazard' | 'water' | 'mark';
export type BuildPartId = 'cpu' | 'ram' | 'gpu';
export type UsbInspectItem = 'usb-a' | 'usb-c-video' | 'usb-c-power';

export interface ConnectLinkEnd {
  device: 'pc' | 'console' | 'monitor';
  port: CableId;
}

export interface ConnectLink {
  cable: CableId;
  from: ConnectLinkEnd;
  to: ConnectLinkEnd;
}

export interface CareHistoryEntry {
  powered?: boolean;
  plugged?: boolean;
  zones?: Record<CareZoneId, CareZoneStatus>;
}

export interface CourseState {
  lesson: LessonId;
  intro: {
    picked: IntroPartId | null;
    desk: Partial<Record<DeskDeviceId, DeskDeviceId>>;
    pickedDevice: DeskDeviceId | null;
    labels: Partial<Record<DeskDeviceId, DeskDeviceId>>;
    pickedCard: CardId | null;
    cards: Partial<Record<CardId, BinId>>;
    counts: Record<BinId, number>;
  };
  connect: {
    scene: ConnectSceneId;
    cable: CableId | null;
    pending: ConnectLinkEnd | null;
    linksByScene: Record<ConnectSceneId, ConnectLink[]>;
    consolePowered: boolean;
    usbChecked: Partial<Record<UsbInspectItem, boolean>>;
  };
  care: {
    powered: boolean;
    plugged: boolean;
    tool: CareToolId | null;
    strength: CareStrength | null;
    zones: Record<CareZoneId, CareZoneStatus>;
    stowed: boolean;
    history: CareHistoryEntry[];
  };
  build: {
    selected: BuildPartId | null;
    installed: Partial<Record<BuildPartId, boolean>>;
    undo: BuildPartId[];
  };
  feedback: Feedback;
}

export type CourseAction =
  | { type: 'lesson'; id: LessonId }
  | { type: 'intro-pick'; id: IntroPartId }
  | { type: 'intro-place'; slot: DeskDeviceId }
  | { type: 'intro-pick-label'; device: DeskDeviceId }
  | { type: 'intro-label'; label: DeskDeviceId }
  | { type: 'intro-pick-card'; id: CardId }
  | { type: 'intro-drop-card'; bin: BinId }
  | { type: 'connect-scene'; scene: ConnectSceneId }
  | { type: 'connect-cable'; cable: CableId }
  | { type: 'connect-port'; device: 'pc' | 'console' | 'monitor'; port: CableId }
  | { type: 'connect-inspect-usb'; item: UsbInspectItem }
  | { type: 'connect-unplug-scene'; scene: ConnectSceneId }
  | { type: 'connect-toggle-console-power' }
  | { type: 'connect-reset' }
  | { type: 'care-power' }
  | { type: 'care-unplug' }
  | { type: 'care-tool'; tool: CareToolId }
  | { type: 'care-strength'; strength: CareStrength }
  | { type: 'care-wipe'; zone: CareZoneId }
  | { type: 'care-stow' }
  | { type: 'care-undo' }
  | { type: 'care-reset' }
  | { type: 'build-select'; part: BuildPartId }
  | { type: 'build-place'; slot: BuildPartId }
  | { type: 'build-remove'; part: BuildPartId }
  | { type: 'build-undo' }
  | { type: 'build-reset' }
  | { type: 'reset'; lesson: LessonId | 'all' };

export interface CompletionStatus {
  intro: boolean;
  connect: boolean;
  care: boolean;
  build: boolean;
  all: boolean;
}

export interface CourseProgress {
  done: CompletionStatus;
  counts: Record<LessonId, [number, number]>;
}

export const LESSONS: ReadonlyArray<{ id: LessonId; title: string; icon: string }> = [
  { id: 'intro', title: '认识电脑', icon: '🖥️' },
  { id: 'connect', title: '虚拟连线', icon: '🔌' },
  { id: 'care', title: '保养判断', icon: '🧽' },
  { id: 'build', title: '虚拟装机', icon: '🧩' },
];

export const DESK_DEVICES: ReadonlyArray<DeskDeviceId> = ['monitor', 'host', 'keyboard', 'mouse'];

export const DEVICES: Record<IntroPartId, { name: string; use: string }> = {
  host: { name: '主机', use: '运算和输出都在里面，屏幕只是显示。' },
  monitor: { name: '显示器', use: '负责显示画面，本身不做运算。' },
  keyboard: { name: '键盘', use: '用来输入文字和快捷键。' },
  mouse: { name: '鼠标', use: '用来移动指针、点按操作。' },
  laptop: { name: '笔记本', use: '把主机、屏幕和键盘做在一起，不用外接也能用。' },
};

export const DESK_SLOTS: ReadonlyArray<{ id: DeskDeviceId; label: string; accept: DeskDeviceId }> = [
  { id: 'monitor', label: '屏幕位', accept: 'monitor' },
  { id: 'host', label: '主机位', accept: 'host' },
  { id: 'keyboard', label: '键盘位', accept: 'keyboard' },
  { id: 'mouse', label: '鼠标位', accept: 'mouse' },
];

export const CARDS: ReadonlyArray<CardId> = ['cpu', 'ram', 'gpu', 'storage'];

export const BINS: ReadonlyArray<{ id: BinId; label: string }> = [
  { id: 'compute', label: '运算（做计算）' },
  { id: 'memory', label: '暂存（运行时数据）' },
  { id: 'graphics', label: '图形（显存相关）' },
  { id: 'longterm', label: '长期存储（断电还在）' },
];

export const CARD_INFO: Record<CardId, { name: string; bin: BinId; use: string }> = {
  cpu: { name: 'CPU', bin: 'compute', use: '负责运算，程序跑得快不快主要看它。' },
  ram: { name: '内存', bin: 'memory', use: '给正在运行的程序临时存放数据，断电就清空。' },
  gpu: { name: '显卡', bin: 'graphics', use: '负责图形计算，它自己的显存专门放画面数据。' },
  storage: { name: '硬盘', bin: 'longterm', use: '长期存放系统、文件和游戏，断电也在。' },
};

export const CABLES: Record<CableId, { name: string; note: string }> = {
  hdmi: { name: 'HDMI 线', note: '既能传画面也能传声音。' },
  dp: { name: 'DP 线', note: '常见于显示器，长得和 HDMI 不一样。' },
};

export interface SceneDeviceInfo {
  name: string;
  ports: Partial<Record<CableId, string>>;
}

export const SCENES: Record<
  ConnectSceneId,
  { label: string; devices: Partial<Record<'pc' | 'console' | 'monitor', SceneDeviceInfo>> }
> = {
  pc: {
    label: '电脑 → 显示器',
    devices: {
      pc: { name: '电脑主机', ports: { hdmi: 'HDMI', dp: 'DP' } },
      monitor: { name: '显示器', ports: { hdmi: 'HDMI', dp: 'DP' } },
    },
  },
  console: {
    label: '游戏主机 → 显示器',
    devices: {
      console: { name: '游戏主机', ports: { hdmi: 'HDMI' } },
      monitor: { name: '显示器', ports: { hdmi: 'HDMI' } },
    },
  },
};

export const TOOLS: Record<CareToolId, { name: string; safe: boolean; note?: string }> = {
  microfiber: { name: '超细纤维布', safe: true },
  spray: { name: '屏幕清洁喷雾', safe: true, note: '按说明喷在布上，不要直接喷屏幕。' },
  paper: { name: '纸巾', safe: false, note: '纸巾可能留纤维，长期擦会磨花涂层。' },
  corrosive: { name: '腐蚀性清洁剂', safe: false, note: '会腐蚀屏幕涂层，绝对不要用。' },
};

export const ZONES: ReadonlyArray<{ id: CareZoneId; label: string }> = [
  { id: 'top', label: '上区' },
  { id: 'mid', label: '中区' },
  { id: 'bottom', label: '下区' },
];

export const BUILD_PARTS: ReadonlyArray<BuildPartId> = ['cpu', 'ram', 'gpu'];

export const BUILD_SLOTS: ReadonlyArray<{ id: BuildPartId; label: string; accept: BuildPartId }> = [
  { id: 'cpu', label: 'CPU 槽', accept: 'cpu' },
  { id: 'ram', label: '内存槽', accept: 'ram' },
  { id: 'gpu', label: '显卡槽', accept: 'gpu' },
];

export const BUILD_INFO: Record<BuildPartId, { name: string; use: string; specs: string; price: string }> = {
  cpu: { name: 'CPU', use: '负责运算。', specs: '示意参数：8 核 / 4.2–5.0 GHz', price: '示意价格：未设定' },
  ram: { name: '内存', use: '给运行中的程序暂存数据。', specs: '示意参数：32 GB / 6000 MT/s', price: '示意价格：未设定' },
  gpu: { name: '显卡', use: '负责图形计算，自带显存。', specs: '示意参数：16 GB 显存 / 三风扇', price: '示意价格：未设定' },
};

export const BUILD_SAFETY_DISCLAIMER = '仅模拟教学，不代表真实兼容性或实机拆装指导';

const MAX_CARE_HISTORY = 20;

function cloneState<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function say(kind: FeedbackKind, text: string): Feedback {
  return { kind, text };
}

function pushCareHistory(history: CareHistoryEntry[], entry: CareHistoryEntry): void {
  history.push(entry);
  if (history.length > MAX_CARE_HISTORY) {
    history.splice(0, history.length - MAX_CARE_HISTORY);
  }
}

export function createCourseState(): CourseState {
  return {
    lesson: 'intro',
    intro: {
      picked: null,
      desk: {},
      pickedDevice: null,
      labels: {},
      pickedCard: null,
      cards: {},
      counts: { compute: 0, memory: 0, graphics: 0, longterm: 0 },
    },
    connect: {
      scene: 'pc',
      cable: null,
      pending: null,
      linksByScene: { pc: [], console: [] },
      consolePowered: false,
      usbChecked: {},
    },
    care: {
      powered: true,
      plugged: true,
      tool: null,
      strength: null,
      zones: { top: 'dirty', mid: 'dirty', bottom: 'dirty' },
      stowed: false,
      history: [],
    },
    build: {
      selected: null,
      installed: {},
      undo: [],
    },
    feedback: { kind: 'info', text: '先拿起一件部件，再点它该去的位置。' },
  };
}

function sceneLinks(state: CourseState, scene: ConnectSceneId = state.connect.scene): ConnectLink[] {
  return state.connect.linksByScene[scene] ?? [];
}

function findLink(state: CourseState, scene: ConnectSceneId, device: string, port: CableId): ConnectLink | null {
  return (
    sceneLinks(state, scene).find(
      (link) =>
        (link.from.device === device && link.from.port === port) ||
        (link.to.device === device && link.to.port === port)
    ) ?? null
  );
}

export function getPortState(
  state: CourseState,
  scene: ConnectSceneId,
  device: string,
  port: CableId
): CableId | null {
  const link = findLink(state, scene, device, port);
  return link ? link.cable : null;
}

function hasLinkBetween(
  state: CourseState,
  scene: ConnectSceneId,
  cable: CableId,
  a: ConnectLinkEnd,
  b: ConnectLinkEnd
): boolean {
  return sceneLinks(state, scene).some(
    (link) =>
      link.cable === cable &&
      ((link.from.device === a.device &&
        link.from.port === a.port &&
        link.to.device === b.device &&
        link.to.port === b.port) ||
        (link.from.device === b.device &&
          link.from.port === b.port &&
          link.to.device === a.device &&
          link.to.port === a.port))
  );
}

export function getCourseCompletion(state: CourseState): CompletionStatus {
  const { intro, care, build } = state;

  const deskDone = DESK_SLOTS.every((slot) => intro.desk[slot.id] === slot.accept);
  const labelsDone = DESK_DEVICES.every((device) => intro.labels[device] === device);
  const cardsDone = CARDS.every((card) => Boolean(intro.cards[card]));
  const introDone = deskDone && labelsDone && cardsDone;

  const connectDone =
    hasLinkBetween(state, 'pc', 'hdmi', { device: 'pc', port: 'hdmi' }, { device: 'monitor', port: 'hdmi' }) &&
    hasLinkBetween(state, 'console', 'hdmi', { device: 'console', port: 'hdmi' }, { device: 'monitor', port: 'hdmi' });

  const careDone =
    !care.powered &&
    !care.plugged &&
    care.strength === 'light' &&
    ZONES.every((zone) => care.zones[zone.id] === 'clean');

  const buildDone = BUILD_PARTS.every((part) => Boolean(build.installed[part]));

  return {
    intro: introDone,
    connect: connectDone,
    care: careDone,
    build: buildDone,
    all: introDone && connectDone && careDone && buildDone,
  };
}

export function getCourseProgress(state: CourseState): CourseProgress {
  const done = getCourseCompletion(state);
  const connectCount = (['pc', 'console'] as const).filter((scene) => {
    if (scene === 'pc') {
      return hasLinkBetween(state, 'pc', 'hdmi', { device: 'pc', port: 'hdmi' }, { device: 'monitor', port: 'hdmi' });
    }
    return hasLinkBetween(
      state,
      'console',
      'hdmi',
      { device: 'console', port: 'hdmi' },
      { device: 'monitor', port: 'hdmi' }
    );
  }).length;

  return {
    done,
    counts: {
      intro: [
        DESK_SLOTS.filter((s) => state.intro.desk[s.id] === s.accept).length +
          DESK_DEVICES.filter((d) => state.intro.labels[d] === d).length +
          CARDS.filter((c) => Boolean(state.intro.cards[c])).length,
        DESK_SLOTS.length + DESK_DEVICES.length + CARDS.length,
      ],
      connect: [connectCount, 2],
      care: [
        ZONES.filter((zone) => state.care.zones[zone.id] === 'clean').length +
          (!state.care.powered ? 1 : 0) +
          (!state.care.plugged ? 1 : 0),
        ZONES.length + 2,
      ],
      build: [BUILD_PARTS.filter((part) => Boolean(state.build.installed[part])).length, BUILD_PARTS.length],
    },
  };
}

function isDeskDeviceId(id: unknown): id is DeskDeviceId {
  return id === 'monitor' || id === 'host' || id === 'keyboard' || id === 'mouse';
}

function isIntroPartId(id: unknown): id is IntroPartId {
  return isDeskDeviceId(id) || id === 'laptop';
}

function isCardId(id: unknown): id is CardId {
  return id === 'cpu' || id === 'ram' || id === 'gpu' || id === 'storage';
}

function isCareToolId(id: unknown): id is CareToolId {
  return id === 'microfiber' || id === 'spray' || id === 'paper' || id === 'corrosive';
}

function isBuildPartId(id: unknown): id is BuildPartId {
  return id === 'cpu' || id === 'ram' || id === 'gpu';
}

function isCableId(id: unknown): id is CableId {
  return id === 'hdmi' || id === 'dp';
}

function isSceneId(id: unknown): id is ConnectSceneId {
  return id === 'pc' || id === 'console';
}

function isSceneDevice(id: unknown): id is 'pc' | 'console' | 'monitor' {
  return id === 'pc' || id === 'console' || id === 'monitor';
}

function isUsbInspectItem(id: unknown): id is UsbInspectItem {
  return id === 'usb-a' || id === 'usb-c-video' || id === 'usb-c-power';
}

const USB_INSPECT_NOTES: Record<UsbInspectItem, string> = {
  'usb-a': 'USB-A 是经典矩形防呆口（单向插入），适合键鼠与 U 盘，不能替代 HDMI/DP 传画面。',
  'usb-c-video': 'USB-C（支持视频输出）虽可正反盲插，但只有带 DP 视频通道的口与全功能线才能亮屏。',
  'usb-c-power': 'USB-C（仅充电线）外形和全功能线一模一样，但内部缺视频线芯——同外形不代表同功能！',
};

function reduceCourse(state: CourseState, action: Record<string, unknown>): Feedback {
  switch (action.type) {
    // ------------------------------------------------------------ 认识电脑
    case 'lesson': {
      const lessonMeta = LESSONS.find((l) => l.id === action.id);
      if (!lessonMeta) return say('error', '没有这个环节');
      state.lesson = lessonMeta.id;
      return say('info', `已切到「${lessonMeta.title}」。`);
    }
    case 'intro-pick': {
      if (!isIntroPartId(action.id)) return say('error', '没有这件部件');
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
      const occupied = Object.values(state.intro.desk).includes(picked);
      if (occupied) return say('error', `${DEVICES[picked].name}已经放好了`);
      state.intro.desk[slot.id] = picked;
      state.intro.picked = null;
      return say('ok', `${DEVICES[picked].name}放好了，点它旁边的标签给它贴上名字。`);
    }
    case 'intro-pick-label': {
      if (!isDeskDeviceId(action.device)) return say('error', '先把它放到桌面上');
      if (!state.intro.desk[action.device]) {
        return say('error', `先把${DEVICES[action.device].name}放到桌面上，再贴标签`);
      }
      state.intro.pickedDevice = action.device;
      return say('info', `要给${DEVICES[action.device].name}贴哪个标签？点下面的名称标签。`);
    }
    case 'intro-label': {
      const device = state.intro.pickedDevice;
      if (!device) return say('error', '先点一件设备，再点名称标签');
      if (!isDeskDeviceId(action.label)) return say('error', '这不是桌面设备的标签');
      if (action.label !== device) {
        state.intro.pickedDevice = null;
        return say('error', `标签贴错了：${DEVICES[action.label].name}是${DEVICES[action.label].use}，和这件不一样。`);
      }
      state.intro.labels[device] = device;
      state.intro.pickedDevice = null;
      return say('ok', `标签正确，${DEVICES[device].name}点亮了。`);
    }
    case 'intro-pick-card': {
      if (!isCardId(action.id)) return say('error', '没有这张卡片');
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
      if (!isSceneId(action.scene)) return say('error', '没有这个场景');
      state.connect.scene = action.scene;
      state.connect.cable = null;
      state.connect.pending = null;
      return say('info', `切到「${SCENES[action.scene].label}」，这个场景的连线单独记录。`);
    }
    case 'connect-cable': {
      if (!isCableId(action.cable)) return say('error', '线盒里没有这根线');
      state.connect.cable = action.cable;
      state.connect.pending = null;
      return say('info', `拿起${CABLES[action.cable].name}：${CABLES[action.cable].note}`);
    }
    case 'connect-port': {
      const scene = SCENES[state.connect.scene];
      if (!isSceneDevice(action.device)) return say('error', '这个场景里没有这台设备');
      const device = scene.devices[action.device];
      if (!device) return say('error', '这个场景里没有这台设备');
      if (!isCableId(action.port)) return say('error', '这个设备没有这个端口');
      const portLabel = device.ports[action.port];
      if (!portLabel) return say('error', '这个设备没有这个端口');

      const existing = findLink(state, state.connect.scene, action.device, action.port);
      if (existing) {
        state.connect.linksByScene[state.connect.scene] = sceneLinks(state).filter((link) => link !== existing);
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
      const link: ConnectLink = {
        cable,
        from: { ...state.connect.pending },
        to: { device: action.device, port: action.port },
      };
      state.connect.linksByScene[state.connect.scene] = [...sceneLinks(state), link];
      state.connect.pending = null;
      const fromName = scene.devices[link.from.device]?.name ?? link.from.device;
      return say('ok', `信号已接通：${fromName} → ${device.name}（${cable.toUpperCase()}）。`);
    }
    case 'connect-inspect-usb': {
      if (!isUsbInspectItem(action.item)) return say('error', '没有这个 USB 接口演示项');
      if (!state.connect.usbChecked) state.connect.usbChecked = {};
      state.connect.usbChecked[action.item] = true;
      return say('ok', USB_INSPECT_NOTES[action.item]);
    }
    case 'connect-unplug-scene': {
      if (!isSceneId(action.scene)) return say('error', '没有这个场景');
      state.connect.linksByScene[action.scene] = [];
      if (state.connect.scene === action.scene) {
        state.connect.pending = null;
      }
      return say(
        'info',
        action.scene === 'pc'
          ? '电脑主机与显示器之间的连线已全部拔出。'
          : '游戏主机与显示器之间的连线已全部拔出。'
      );
    }
    case 'connect-toggle-console-power': {
      state.connect.consolePowered = !state.connect.consolePowered;
      return state.connect.consolePowered
        ? say('ok', '游戏主机背面电源已插通（待机灯亮起），确认 HDMI 也接好即可。')
        : say('info', '游戏主机电源已断开。');
    }
    case 'connect-reset': {
      state.connect.linksByScene[state.connect.scene] = [];
      state.connect.cable = null;
      state.connect.pending = null;
      if (state.connect.scene === 'console') {
        state.connect.consolePowered = false;
      }
      return say('info', '这个场景的连线清空了。');
    }

    // ------------------------------------------------------------ 保养判断
    case 'care-power': {
      if (!state.care.powered) return say('info', '已经关机了。');
      state.care.powered = false;
      pushCareHistory(state.care.history, { powered: true });
      return say('ok', '电源灯熄灭了。下一步：把插头拔掉。');
    }
    case 'care-unplug': {
      if (state.care.powered) return say('error', '先关机再拔电——带电操作不安全。');
      if (!state.care.plugged) return say('info', '已经拔掉了。');
      state.care.plugged = false;
      pushCareHistory(state.care.history, { plugged: true });
      return say('ok', '插头离开了插座。现在可以从工具架上拿工具。');
    }
    case 'care-tool': {
      if (state.care.powered) return say('error', '先关机：屏幕亮着时别动清洁工具。');
      if (!isCareToolId(action.tool)) return say('error', '工具架上没有这个工具');
      state.care.tool = action.tool;
      if (!TOOLS[action.tool].safe) {
        return say('error', `${TOOLS[action.tool].name}：${TOOLS[action.tool].note}（可以放回工具架换一个）`);
      }
      return say('info', `拿起了${TOOLS[action.tool].name}。${TOOLS[action.tool].note ?? ''}`);
    }
    case 'care-strength': {
      if (!state.care.tool) return say('error', '先拿工具，再选力度');
      if (action.strength !== 'light' && action.strength !== 'heavy') {
        return say('error', '力度只有「轻擦」和「重压」两档');
      }
      state.care.strength = action.strength;
      return say(
        'info',
        action.strength === 'light' ? '选了「轻擦」。' : '选了「重压」——屏幕上会留划痕，确认要这么做吗？'
      );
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
        pushCareHistory(state.care.history, { zones: before });
        return say('error', `带电擦拭太危险：${zone.label}出现了警示痕迹。先关机断电再来。`);
      }
      if (state.care.tool === 'corrosive') {
        state.care.zones[zone.id] = 'hazard';
        pushCareHistory(state.care.history, { zones: before });
        return say('error', `${zone.label}被腐蚀性清洁剂损伤了，涂层会花——换超细纤维布重来。`);
      }
      if (state.care.tool === 'spray') {
        state.care.zones[zone.id] = 'water';
        pushCareHistory(state.care.history, { zones: before });
        return say('error', `直接把清洁喷雾喷到${zone.label}上会进液：出现水痕。应该喷在布上再擦。`);
      }
      if (state.care.tool === 'paper') {
        state.care.zones[zone.id] = 'mark';
        pushCareHistory(state.care.history, { zones: before });
        return say('error', `纸巾在${zone.label}上留下纤维和细划痕，别用纸巾擦屏幕。`);
      }
      if (state.care.strength === 'heavy') {
        state.care.zones[zone.id] = 'mark';
        pushCareHistory(state.care.history, { zones: before });
        return say('error', `「重压」把${zone.label}压出了划痕。切回「轻擦」再擦一次可以补救。`);
      }
      if (state.care.plugged) {
        state.care.zones[zone.id] = 'hazard';
        pushCareHistory(state.care.history, { zones: before });
        return say('error', `插头还插着：${zone.label}触发了安全警示，先拔掉电源插头再擦。`);
      }
      state.care.zones[zone.id] = 'clean';
      pushCareHistory(state.care.history, { zones: before });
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
      if (last?.zones) state.care.zones = last.zones;
      if (last?.powered) state.care.powered = true;
      if (last?.plugged) state.care.plugged = true;
      return say('info', '撤销了上一步。');
    }
    case 'care-reset': {
      state.care = {
        powered: true,
        plugged: true,
        tool: null,
        strength: null,
        zones: { top: 'dirty', mid: 'dirty', bottom: 'dirty' },
        stowed: false,
        history: [],
      };
      return say('info', '清洁操作台已重置。');
    }

    // ------------------------------------------------------------ 虚拟装机
    case 'build-select': {
      if (!isBuildPartId(action.part)) return say('error', '零件盘里没有这件部件');
      if (state.build.installed[action.part]) {
        return say('error', `${BUILD_INFO[action.part].name}已经装进主板了，点槽位可以取下`);
      }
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
      const count = BUILD_PARTS.filter((p) => Boolean(state.build.installed[p])).length;
      return say('ok', `${BUILD_INFO[part].name}到位了（${count}/${BUILD_PARTS.length}）。`);
    }
    case 'build-remove': {
      if (!isBuildPartId(action.part) || !state.build.installed[action.part]) {
        return say('error', '这个槽是空的');
      }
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
      const fresh = createCourseState();
      if (action.lesson === 'all') {
        state.lesson = fresh.lesson;
        state.intro = fresh.intro;
        state.connect = fresh.connect;
        state.care = fresh.care;
        state.build = fresh.build;
        return say('info', '已全部重置：四个环节都回到初始状态。');
      }
      if (action.lesson === 'intro') {
        state.intro = fresh.intro;
        return say('info', '「认识电脑」已重置。');
      }
      if (action.lesson === 'connect') {
        state.connect = fresh.connect;
        return say('info', '「虚拟连线」已重置。');
      }
      if (action.lesson === 'care') {
        state.care = fresh.care;
        return say('info', '「保养判断」已重置。');
      }
      if (action.lesson === 'build') {
        state.build = fresh.build;
        return say('info', '「虚拟装机」已重置。');
      }
      return say('error', '没有这个环节');
    }
    default:
      return say('error', '没有这个动作');
  }
}

export function applyCourseAction(
  state: CourseState,
  action: CourseAction | { type: string; [k: string]: unknown }
): { state: CourseState; feedback: Feedback } {
  const next = cloneState(state);
  const rawAction = (action ?? {}) as Record<string, unknown>;
  const feedback = reduceCourse(next, rawAction);
  next.feedback = feedback;
  return { state: next, feedback };
}
