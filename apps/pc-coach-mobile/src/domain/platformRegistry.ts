/**
 * Unified Interactive Learning Platform Registry & Lifecycle State Machine (03).
 *
 * Implements the v0.2 platform contract:
 * - Basic / Advanced module catalog & manifest validation
 * - Strong-interaction enforcement (rejects display-only / single-step / bypass)
 * - Safe relative entry validation (rejects traversal & remote code URLs)
 * - Pure session lifecycle (idle -> loading -> ready -> active -> completed / error)
 * - Unified LearningModuleAdapter wrappers & PI9 mock/negative contract probes
 */

import {
  applyCourseAction,
  createCourseState,
  getCourseCompletion,
  type CourseAction,
  type CourseState,
} from './courseMachine.ts';
import {
  applyProStudioAction,
  checkCompatibility,
  createProStudioState,
  evaluatePaste,
  isBuildComplete,
  type ProStudioAction,
  type ProStudioState,
} from './proStudio.ts';
import {
  applyPseudoWorkspaceAction,
  createInitialPseudoWorkspace,
  type PseudoWorkspaceAction,
  type PseudoWorkspaceState,
} from './pseudocodeEngine.ts';
import {
  applySoftwareAction,
  createInitialSoftwareCourseState,
  getSoftwareCourseCompletion,
  type SoftwareAction,
  type SoftwareCourseState,
} from './softwareCourse.ts';

export const PLATFORM_CONTRACT_VERSION = '0.2' as const;
export const PLATFORM_SAFETY_DISCLAIMER =
  '仅模拟教学，不会读写或修改您的真实电脑、系统配置与文件。' as const;

export type PlatformLevel = 'basic' | 'advanced';
export type PlatformModuleId = 'hw-basic' | 'hw-pro' | 'sw-repair' | 'pseudo-lab';
export type PlatformLifecycleState =
  | 'idle'
  | 'loading'
  | 'ready'
  | 'active'
  | 'completed'
  | 'error';

export type ManifestErrorCode =
  | 'INVALID_MANIFEST'
  | 'MISSING_FIELD'
  | 'DUPLICATE_ID'
  | 'INVALID_LEVEL'
  | 'UNSAFE_ENTRY'
  | 'MISSING_ACCESSIBILITY'
  | 'WEAK_INTERACTION';

export interface PlatformInteractionStep {
  step: number;
  actionObject: string;
  stateChangePoint: string;
  feedbackSummary: string;
}

export interface PlatformInteractionSpec {
  steps: ReadonlyArray<PlatformInteractionStep>;
  resettable: boolean;
  touchPrimaryPath: boolean;
  keyboardPath: boolean;
  minTapTargetPx: number;
  orientationSafeArea: boolean;
  strongInteractionCompliant: boolean;
  displayOnly?: boolean;
}

export interface PlatformModuleDescriptor {
  id: string;
  version: string;
  title: string;
  summary: string;
  level: PlatformLevel;
  kind: string;
  entry: string;
  icon: string;
  accessibility: {
    instructions: string;
    textAlternative: string;
    supportedInputs: ReadonlyArray<'touch' | 'keyboard'>;
  };
  interaction: PlatformInteractionSpec;
  isMock?: boolean;
}

export interface ModuleProgressSummary {
  completedSteps: number;
  totalSteps: number;
  completed: boolean;
  label: string;
}

export interface PlatformEventItem {
  type: 'ready' | 'action' | 'feedback' | 'complete' | 'error' | 'exit';
  moduleId?: string;
  message: string;
}

export interface PlatformSessionState {
  contractVersion: string;
  levelFilter: 'all' | PlatformLevel;
  activeModuleId: PlatformModuleId | null;
  lifecycle: PlatformLifecycleState;
  reducedMotion: boolean;
  themeMode: 'light' | 'dark';
  soundEnabled: boolean;
  lastError: { code: string; message: string } | null;
  progressByModule: Record<PlatformModuleId, ModuleProgressSummary>;
  eventLog: ReadonlyArray<PlatformEventItem>;
  disclaimer: string;
}

export type PlatformAction =
  | { type: 'filter-level'; level: 'all' | PlatformLevel }
  | { type: 'enter-module'; moduleId: PlatformModuleId }
  | { type: 'mark-ready'; moduleId: PlatformModuleId }
  | {
      type: 'record-module-progress';
      moduleId: PlatformModuleId;
      summary: ModuleProgressSummary;
    }
  | { type: 'simulate-error'; code: string; message: string }
  | { type: 'retry-module' }
  | { type: 'exit-module' }
  | { type: 'toggle-reduced-motion' }
  | { type: 'toggle-theme-mode' }
  | { type: 'toggle-sound' };

export interface LearningModuleAdapter<TState = unknown, TAction = unknown> {
  id: PlatformModuleId;
  mount: () => TState;
  dispatch: (state: TState, action: TAction) => TState;
  reset: (state: TState) => TState;
  dispose: () => void;
  getProgress: (state: TState) => ModuleProgressSummary;
}

export const PLATFORM_MODULES: ReadonlyArray<PlatformModuleDescriptor> = [
  {
    id: 'hw-basic',
    version: '1.0.0',
    title: '硬件基础四课',
    summary: '亲手摆放桌面设备、插拔 HDMI 线材、执行安全清洁顺序并组装三大核心部件。',
    level: 'basic',
    kind: 'hardware-course',
    entry: 'modules/hw-basic/index',
    icon: '🎒',
    accessibility: {
      instructions: '点选部件或工具后，再点击目标槽位、端口或屏幕分区；支持 44pt 以上触控热区与状态文本反馈。',
      textAlternative: '所有桌面部件、线缆接口、清洁力度档位和装机槽位均提供中文标签与状态徽章。',
      supportedInputs: ['touch', 'keyboard'],
    },
    interaction: {
      steps: [
        {
          step: 1,
          actionObject: '桌面设备与内部部件卡',
          stateChangePoint: '设备落位点亮与分类箱计数',
          feedbackSummary: '区分主机、显示器与内部核心部件用途',
        },
        {
          step: 2,
          actionObject: 'HDMI / DP 线材与端口',
          stateChangePoint: '双场景端口连接与信号接通状态',
          feedbackSummary: '拒绝 DP 误插仅 HDMI 端口，支持拔出重接',
        },
        {
          step: 3,
          actionObject: '电源键、插头、清洁布与三区屏幕',
          stateChangePoint: '断电状态与上/中/下分区清洁或警示痕迹',
          feedbackSummary: '先关机拔电再轻擦，重压与带电喷液给警示并可撤销',
        },
        {
          step: 4,
          actionObject: 'CPU / 内存 / 显卡示意件与主板槽位',
          stateChangePoint: '三槽占用状态与右侧参数展示',
          feedbackSummary: '防错槽/重放，支持取下、撤销与重置',
        },
      ],
      resettable: true,
      touchPrimaryPath: true,
      keyboardPath: true,
      minTapTargetPx: 44,
      orientationSafeArea: true,
      strongInteractionCompliant: true,
    },
  },
  {
    id: 'hw-pro',
    version: '1.0.0',
    title: '3渲2 装机工坊与开机自检',
    summary: '多机箱兼容校验、硅脂风道调节、点按机箱翻至背面插线面与 5 阶段 POST 排障。',
    level: 'advanced',
    kind: 'pro-studio-3d',
    entry: 'modules/hw-pro/index',
    icon: '🛠️',
    accessibility: {
      instructions: '点按配件卡完成搭配，轻点 3渲2 机箱翻转查看背面 5 个接线热点并运行 POST 开机诊断。',
      textAlternative: '提供纯原生 SVG 卡通矢量视图切换及完整文字兼容/诊断面板。',
      supportedInputs: ['touch', 'keyboard'],
    },
    interaction: {
      steps: [
        {
          step: 1,
          actionObject: '8 大类 26 项硬件配件与机箱规格',
          stateChangePoint: '兼容性冲突列表、整机功耗与 FPS 评分变化',
          feedbackSummary: '允许故意错选并精准报出插槽/尺寸/供电冲突',
        },
        {
          step: 2,
          actionObject: '硅脂用量滑杆、涂抹方式与散热/电源朝向',
          stateChangePoint: '覆盖率、温度惩罚与热降频阈值',
          feedbackSummary: '拆除 CPU 或散热器自动使硅脂失效',
        },
        {
          step: 3,
          actionObject: '3渲2 机箱正面与背面 5 大接线热点',
          stateChangePoint: '机箱 Y 轴 180° 翻转与电源开关/显示器端口接线状态',
          feedbackSummary: '误插核显口或未开电源触发对应 POST 错误阶段并可修复',
        },
      ],
      resettable: true,
      touchPrimaryPath: true,
      keyboardPath: true,
      minTapTargetPx: 44,
      orientationSafeArea: true,
      strongInteractionCompliant: true,
    },
  },
  {
    id: 'sw-repair',
    version: '1.0.0',
    title: '软件课程与系统修复模拟',
    summary: '涵盖快捷方式与卸载、启动修复、文档保存、多系统对比、黑白模式对比度及正版防盗版识别六大案例。',
    level: 'basic',
    kind: 'software-repair',
    entry: 'modules/sw-repair/index',
    icon: '💻',
    accessibility: {
      instructions: '点选虚拟桌面图标、回收站、电源键、U 盘、多系统切换、主题对比与正版下载渠道完成操作，不碰真实系统。',
      textAlternative: '所有虚拟窗口、故障屏幕、U 盘接口、系统轨道与下载渠道均附带清晰状态图标与中文文字。',
      supportedInputs: ['touch', 'keyboard'],
    },
    interaction: {
      steps: [
        {
          step: 1,
          actionObject: '桌面「示例文档」图标、回收站与应用列表',
          stateChangePoint: '桌面入口移除、回收站还原、模拟卸载与失效入口标记',
          feedbackSummary: '理解复核问答不计入通关，必须真实卸载才达标',
        },
        {
          step: 2,
          actionObject: '虚拟电源键、高级选项、启动修复与虚拟 U 盘',
          stateChangePoint: '故障 -> 已开机 -> 修复失败(预设) -> 外设已移除 -> 模拟恢复',
          feedbackSummary: '未拔 U 盘重启给出原因拦截；随时可点「寻求帮助」安全退出',
        },
        {
          step: 3,
          actionObject: '虚拟文档编辑器与「示例文件夹」保存弹框',
          stateChangePoint: '未保存 -> 模拟已保存（入内存列表）-> 再修改重亮未保存标记',
          feedbackSummary: '拒绝空内容或空文件名保存，绝不写盘',
        },
        {
          step: 4,
          actionObject: '多系统轨道、黑白对比度样本与下载渠道识别',
          stateChangePoint: '多系统实操记录、主题切换与正版渠道验证状态',
          feedbackSummary: '拒绝捆绑下载器与破解包，不读写真实系统',
        },
      ],
      resettable: true,
      touchPrimaryPath: true,
      keyboardPath: true,
      minTapTargetPx: 44,
      orientationSafeArea: true,
      strongInteractionCompliant: true,
    },
  },
  {
    id: 'pseudo-lab',
    version: '1.0.0',
    title: '伪代码运行工具（试点语法）',
    summary: '纯手写词法/AST 解释器与虚拟文件工作区，支持双语错误定位、符号条、停止循环与限额保护。',
    level: 'advanced',
    kind: 'pseudocode-lab',
    entry: 'modules/pseudo-lab/index',
    icon: '⌨️',
    accessibility: {
      instructions: '选择或新建虚拟文件，在编辑器输入伪代码或点符号条插入符号，点击运行/停止观察假控制台与行列定位。',
      textAlternative: '代码区使用等宽高对比字体与行号，错误同时列出错误码、行列与中/英文消息。',
      supportedInputs: ['touch', 'keyboard'],
    },
    interaction: {
      steps: [
        {
          step: 1,
          actionObject: '虚拟文件标签、代码编辑区与屏幕符号条',
          stateChangePoint: '编辑器文本、行号、未保存状态变化',
          feedbackSummary: '仅插入符号不自动生成整行或一键填入答案',
        },
        {
          step: 2,
          actionObject: '运行 / 停止按钮与中文 / EN 语言切换',
          stateChangePoint: '假控制台逐行输出、running/cancelled/error/success 状态',
          feedbackSummary: '切换语言仅改界面与错误消息，程序输出保持原样',
        },
        {
          step: 3,
          actionObject: '改写代码重跑、清空控制台与重置工作区',
          stateChangePoint: '必须改写默认示例且运行成功才点亮通关标记',
          feedbackSummary: '内置步数/嵌套/输出/字符串/时间上限与白名单安全拒绝',
        },
      ],
      resettable: true,
      touchPrimaryPath: true,
      keyboardPath: true,
      minTapTargetPx: 44,
      orientationSafeArea: true,
      strongInteractionCompliant: true,
    },
  },
];

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isSafeRelativeEntry(entry: string): boolean {
  const trimmed = entry.trim();
  if (!trimmed) return false;
  if (trimmed.includes('..') || trimmed.includes('\\')) return false;
  if (trimmed.startsWith('/')) return false;
  if (/^(https?:|javascript:|data:|file:)/i.test(trimmed)) return false;
  if (/<script/i.test(trimmed)) return false;
  return /^[A-Za-z0-9_./-]+$/.test(trimmed);
}

export function validateModuleDescriptor(
  raw: unknown
):
  | { ok: true; descriptor: PlatformModuleDescriptor }
  | { ok: false; code: ManifestErrorCode; message: string; moduleId?: string } {
  if (!raw || typeof raw !== 'object') {
    return {
      ok: false,
      code: 'INVALID_MANIFEST',
      message: '模块描述必须是有效对象。',
    };
  }
  const d = raw as Partial<PlatformModuleDescriptor>;
  const moduleId = typeof d.id === 'string' ? d.id : undefined;

  if (
    !isNonEmptyString(d.id) ||
    !isNonEmptyString(d.version) ||
    !isNonEmptyString(d.title) ||
    !isNonEmptyString(d.summary) ||
    !isNonEmptyString(d.kind) ||
    !isNonEmptyString(d.entry)
  ) {
    return {
      ok: false,
      code: 'MISSING_FIELD',
      message: '模块描述缺少必填字段（id/version/title/summary/kind/entry）。',
      moduleId,
    };
  }

  if (d.level !== 'basic' && d.level !== 'advanced') {
    return {
      ok: false,
      code: 'INVALID_LEVEL',
      message: `模块 ${d.id} 的 level 非法，仅允许 basic 或 advanced。`,
      moduleId: d.id,
    };
  }

  if (!isSafeRelativeEntry(d.entry)) {
    return {
      ok: false,
      code: 'UNSAFE_ENTRY',
      message: `模块 ${d.id} 的入口路径 ${d.entry} 不安全，禁止路径穿越或远程脚本地址。`,
      moduleId: d.id,
    };
  }

  if (
    !d.accessibility ||
    !isNonEmptyString(d.accessibility.instructions) ||
    !isNonEmptyString(d.accessibility.textAlternative) ||
    !Array.isArray(d.accessibility.supportedInputs) ||
    d.accessibility.supportedInputs.length === 0
  ) {
    return {
      ok: false,
      code: 'MISSING_ACCESSIBILITY',
      message: `模块 ${d.id} 缺少无障碍与输入能力说明，禁止静默宣称可达。`,
      moduleId: d.id,
    };
  }

  const inter = d.interaction;
  if (!inter || typeof inter !== 'object') {
    return {
      ok: false,
      code: 'WEAK_INTERACTION',
      message: `模块 ${d.id} 缺少 interaction 交互能力声明，不满足强交互要求。`,
      moduleId: d.id,
    };
  }

  if (inter.displayOnly === true || inter.strongInteractionCompliant === false) {
    return {
      ok: false,
      code: 'WEAK_INTERACTION',
      message: `模块 ${d.id} 属于纯展示/弱交互占位，不满足强交互要求。`,
      moduleId: d.id,
    };
  }

  if (!Array.isArray(inter.steps) || inter.steps.length < 2) {
    return {
      ok: false,
      code: 'WEAK_INTERACTION',
      message: `模块 ${d.id} 有效模拟动作步骤不足（至少需 2 个独立状态变化步骤），不满足强交互要求。`,
      moduleId: d.id,
    };
  }

  if (!inter.touchPrimaryPath || inter.minTapTargetPx < 44 || !inter.resettable) {
    return {
      ok: false,
      code: 'WEAK_INTERACTION',
      message: `模块 ${d.id} 未声明 44pt 触屏主路径或可重置能力，不满足强交互要求。`,
      moduleId: d.id,
    };
  }

  return { ok: true, descriptor: d as PlatformModuleDescriptor };
}

export function validateModuleManifest(
  rawList: unknown
):
  | { ok: true; modules: PlatformModuleDescriptor[] }
  | { ok: false; code: ManifestErrorCode; message: string; moduleId?: string } {
  if (!Array.isArray(rawList)) {
    return {
      ok: false,
      code: 'INVALID_MANIFEST',
      message: '模块清单必须为数组。',
    };
  }
  const seen = new Set<string>();
  const modules: PlatformModuleDescriptor[] = [];
  for (const item of rawList) {
    const res = validateModuleDescriptor(item);
    if (!res.ok) {
      return res;
    }
    if (seen.has(res.descriptor.id)) {
      return {
        ok: false,
        code: 'DUPLICATE_ID',
        message: `检测到重复模块 ID：${res.descriptor.id}。`,
        moduleId: res.descriptor.id,
      };
    }
    seen.add(res.descriptor.id);
    modules.push(res.descriptor);
  }
  return { ok: true, modules };
}

export function filterPlatformModules(
  modules: ReadonlyArray<PlatformModuleDescriptor>,
  levelFilter: 'all' | PlatformLevel
): PlatformModuleDescriptor[] {
  if (levelFilter === 'all') {
    return [...modules];
  }
  return modules.filter((m) => m.level === levelFilter);
}

export function createPlatformSession(): PlatformSessionState {
  return {
    contractVersion: PLATFORM_CONTRACT_VERSION,
    levelFilter: 'all',
    activeModuleId: null,
    lifecycle: 'idle',
    reducedMotion: false,
    themeMode: 'light',
    soundEnabled: true,
    lastError: null,
    progressByModule: {
      'hw-basic': { completedSteps: 0, totalSteps: 4, completed: false, label: '0/4 环节' },
      'hw-pro': { completedSteps: 0, totalSteps: 3, completed: false, label: '待装配自检' },
      'sw-repair': { completedSteps: 0, totalSteps: 6, completed: false, label: '0/6 案例' },
      'pseudo-lab': { completedSteps: 0, totalSteps: 1, completed: false, label: '待改写并运行' },
    },
    eventLog: [
      {
        type: 'ready',
        message: `统一学习平台 v${PLATFORM_CONTRACT_VERSION} 就绪（4 个强交互模块已加载）`,
      },
    ],
    disclaimer: PLATFORM_SAFETY_DISCLAIMER,
  };
}

function appendEvent(
  events: ReadonlyArray<PlatformEventItem>,
  item: PlatformEventItem
): ReadonlyArray<PlatformEventItem> {
  const next = [...events, item];
  return next.length > 20 ? next.slice(next.length - 20) : next;
}

export function applyPlatformAction(
  state: PlatformSessionState,
  action: PlatformAction
): PlatformSessionState {
  if (!action || typeof action !== 'object') {
    return state;
  }

  switch (action.type) {
    case 'filter-level': {
      if (action.level !== 'all' && action.level !== 'basic' && action.level !== 'advanced') {
        return state;
      }
      return {
        ...state,
        levelFilter: action.level,
        eventLog: appendEvent(state.eventLog, {
          type: 'action',
          message: `切换分层筛选：${action.level}`,
        }),
      };
    }

    case 'enter-module': {
      const target = PLATFORM_MODULES.find((m) => m.id === action.moduleId);
      if (!target) {
        return {
          ...state,
          lifecycle: 'error',
          lastError: { code: 'UNKNOWN_MODULE', message: '未找到指定模块。' },
        };
      }
      return {
        ...state,
        activeModuleId: action.moduleId,
        lifecycle: 'loading',
        lastError: null,
        eventLog: appendEvent(state.eventLog, {
          type: 'action',
          moduleId: action.moduleId,
          message: `正在装载模块「${target.title}」`,
        }),
      };
    }

    case 'mark-ready': {
      if (state.activeModuleId !== action.moduleId) {
        return state;
      }
      const modDone = state.progressByModule[action.moduleId]?.completed ?? false;
      return {
        ...state,
        lifecycle: modDone ? 'completed' : 'ready',
        lastError: null,
        eventLog: appendEvent(state.eventLog, {
          type: 'ready',
          moduleId: action.moduleId,
          message: `模块 ${action.moduleId} 进入可交互状态`,
        }),
      };
    }

    case 'record-module-progress': {
      const prevSummary = state.progressByModule[action.moduleId];
      if (!prevSummary) {
        return state;
      }
      const nextProgress = {
        ...state.progressByModule,
        [action.moduleId]: action.summary,
      };
      const isActive = state.activeModuleId === action.moduleId;
      const nextLifecycle: PlatformLifecycleState = isActive
        ? action.summary.completed
          ? 'completed'
          : 'active'
        : state.lifecycle;
      const becameComplete = !prevSummary.completed && action.summary.completed;
      return {
        ...state,
        lifecycle: nextLifecycle,
        progressByModule: nextProgress,
        eventLog: becameComplete
          ? appendEvent(state.eventLog, {
              type: 'complete',
              moduleId: action.moduleId,
              message: `模块 ${action.moduleId} 达成真实模拟通关：${action.summary.label}`,
            })
          : state.eventLog,
      };
    }

    case 'simulate-error': {
      return {
        ...state,
        lifecycle: 'error',
        lastError: { code: action.code, message: action.message },
        eventLog: appendEvent(state.eventLog, {
          type: 'error',
          moduleId: state.activeModuleId ?? undefined,
          message: `${action.code}: ${action.message}`,
        }),
      };
    }

    case 'retry-module': {
      if (!state.activeModuleId) {
        return {
          ...state,
          lifecycle: 'idle',
          lastError: null,
        };
      }
      const modDone = state.progressByModule[state.activeModuleId]?.completed ?? false;
      return {
        ...state,
        lifecycle: modDone ? 'completed' : 'ready',
        lastError: null,
        eventLog: appendEvent(state.eventLog, {
          type: 'action',
          moduleId: state.activeModuleId,
          message: `重试加载模块 ${state.activeModuleId}`,
        }),
      };
    }

    case 'exit-module': {
      const exited = state.activeModuleId;
      return {
        ...state,
        activeModuleId: null,
        lifecycle: 'idle',
        lastError: null,
        eventLog: appendEvent(state.eventLog, {
          type: 'exit',
          moduleId: exited ?? undefined,
          message: exited ? `已安全退出模块 ${exited} 并清理本次会话错误` : '返回学习中心',
        }),
      };
    }

    case 'toggle-reduced-motion': {
      const nextReduced = !state.reducedMotion;
      return {
        ...state,
        reducedMotion: nextReduced,
        eventLog: appendEvent(state.eventLog, {
          type: 'feedback',
          message: nextReduced
            ? '已开启护眼降动效模式（保留完整图标与文字状态反馈）'
            : '已恢复卡通标准动效与触觉反馈',
        }),
      };
    }

    case 'toggle-theme-mode': {
      const nextTheme: 'light' | 'dark' = state.themeMode === 'light' ? 'dark' : 'light';
      return {
        ...state,
        themeMode: nextTheme,
        eventLog: appendEvent(state.eventLog, {
          type: 'feedback',
          message:
            nextTheme === 'dark'
              ? '已切换至深色黑白模式（夜间高对比护眼配色）'
              : '已切换至浅色纸感模式（默认暖白高对比配色）',
        }),
      };
    }

    case 'toggle-sound': {
      const nextSound = !state.soundEnabled;
      return {
        ...state,
        soundEnabled: nextSound,
        eventLog: appendEvent(state.eventLog, {
          type: 'feedback',
          message: nextSound
            ? '已开启模拟提示音效（保留完整视觉与文字状态提示）'
            : '已静音模拟提示音效（所有警告与错误仍保留红框及文字提示）',
        }),
      };
    }

    default:
      return state;
  }
}

export const PLATFORM_MODULE_ADAPTERS: {
  'hw-basic': LearningModuleAdapter<CourseState, CourseAction>;
  'hw-pro': LearningModuleAdapter<ProStudioState, ProStudioAction>;
  'sw-repair': LearningModuleAdapter<SoftwareCourseState, SoftwareAction>;
  'pseudo-lab': LearningModuleAdapter<PseudoWorkspaceState, PseudoWorkspaceAction>;
} = {
  'hw-basic': {
    id: 'hw-basic',
    mount: () => createCourseState(),
    dispatch: (state, action) => applyCourseAction(state, action).state,
    reset: (state) => applyCourseAction(state, { type: 'reset', lesson: 'all' }).state,
    dispose: () => undefined,
    getProgress: (state) => {
      const completion = getCourseCompletion(state);
      const doneSteps =
        (completion.intro ? 1 : 0) +
        (completion.connect ? 1 : 0) +
        (completion.care ? 1 : 0) +
        (completion.build ? 1 : 0);
      return {
        completedSteps: doneSteps,
        totalSteps: 4,
        completed: completion.all,
        label: `${doneSteps}/4 环节`,
      };
    },
  },
  'hw-pro': {
    id: 'hw-pro',
    mount: () => createProStudioState(),
    dispatch: (state, action) => applyProStudioAction(state, action).state,
    reset: (state) => applyProStudioAction(state, { type: 'reset-studio' }).state,
    dispose: () => undefined,
    getProgress: (state) => {
      const buildComplete = isBuildComplete(state.parts);
      const errorIssues = checkCompatibility(state.parts).filter((i) => i.level === 'error');
      const compatReady = buildComplete && errorIssues.length === 0;
      const pasteEval = state.paste ? evaluatePaste(state.paste) : null;
      const pasteReady = Boolean(pasteEval && pasteEval.coverage >= 0.7 && !pasteEval.spill);
      const postReady = Boolean(state.lastPost?.booted);
      const doneSteps = (compatReady ? 1 : 0) + (pasteReady ? 1 : 0) + (postReady ? 1 : 0);
      return {
        completedSteps: doneSteps,
        totalSteps: 3,
        completed: compatReady && postReady,
        label: postReady ? '装配 + POST 点亮完成' : `${doneSteps}/3 阶段`,
      };
    },
  },
  'sw-repair': {
    id: 'sw-repair',
    mount: () => createInitialSoftwareCourseState(),
    dispatch: (state, action) => applySoftwareAction(state, action),
    reset: (state) => applySoftwareAction(state, { type: 'reset-all' }),
    dispose: () => undefined,
    getProgress: (state) => {
      const completion = getSoftwareCourseCompletion(state);
      return {
        completedSteps: completion.completedCount,
        totalSteps: completion.totalCases,
        completed: completion.allComplete,
        label: `${completion.completedCount}/${completion.totalCases} 案例`,
      };
    },
  },
  'pseudo-lab': {
    id: 'pseudo-lab',
    mount: () => createInitialPseudoWorkspace(),
    dispatch: (state, action) => applyPseudoWorkspaceAction(state, action),
    reset: (state) => applyPseudoWorkspaceAction(state, { type: 'reset-workspace' }),
    dispose: () => undefined,
    getProgress: (state) => ({
      completedSteps: state.mastered ? 1 : 0,
      totalSteps: 1,
      completed: state.mastered,
      label: state.mastered ? '已改写并运行成功' : '待改写并运行',
    }),
  },
};

export const PLATFORM_MOCK_PROBES: ReadonlyArray<unknown> = [
  {
    id: 'mock-probe-valid',
    version: '0.2.0',
    title: '【测试数据】接口验证占位模块',
    summary: '仅用于验证平台 v0.2 契约接入能力的本地测试占位模块，不计入真实课程通关进度。',
    level: 'basic',
    kind: 'mock-probe',
    entry: 'modules/mock-probe/index',
    icon: '🧪',
    isMock: true,
    accessibility: {
      instructions: '用于演示合规强交互模块接入清单的检查流程。',
      textAlternative: '提供完整中文测试标签与触控/键盘双通道说明。',
      supportedInputs: ['touch', 'keyboard'],
    },
    interaction: {
      steps: [
        {
          step: 1,
          actionObject: '测试触发控件 A',
          stateChangePoint: '本地验证状态 A -> B',
          feedbackSummary: '用于验证多步交互状态变更声明',
        },
        {
          step: 2,
          actionObject: '测试复位控件 B',
          stateChangePoint: '本地验证状态 B -> 初始',
          feedbackSummary: '用于验证可重置与 44pt 触控声明',
        },
      ],
      resettable: true,
      touchPrimaryPath: true,
      keyboardPath: true,
      minTapTargetPx: 44,
      orientationSafeArea: true,
      strongInteractionCompliant: true,
    },
  },
  {
    id: 'mock-bad-display-only',
    version: '0.2.0',
    title: '【测试数据-负例】纯展示占位模块（应被拒绝）',
    summary: '声明 displayOnly: true，用于验证平台拒绝纯展示/弱交互模块接入。',
    level: 'basic',
    kind: 'mock-negative-display-only',
    entry: 'modules/mock-bad-display/index',
    icon: '🚫',
    isMock: true,
    accessibility: {
      instructions: '负例测试数据。',
      textAlternative: '负例测试数据。',
      supportedInputs: ['touch'],
    },
    interaction: {
      steps: [
        {
          step: 1,
          actionObject: '下一页幻灯片',
          stateChangePoint: '翻页',
          feedbackSummary: '仅浏览不操作',
        },
        {
          step: 2,
          actionObject: '完成阅读',
          stateChangePoint: '标记阅读',
          feedbackSummary: '弱交互负例',
        },
      ],
      resettable: true,
      touchPrimaryPath: true,
      keyboardPath: true,
      minTapTargetPx: 44,
      orientationSafeArea: true,
      strongInteractionCompliant: false,
      displayOnly: true,
    },
  },
  {
    id: 'mock-bad-unsafe-entry',
    version: '0.2.0',
    title: '【测试数据-负例】不安全远程入口（应被拒绝）',
    summary: '使用远程 https:// 脚本入口，用于验证平台拦截 UNSAFE_ENTRY。',
    level: 'advanced',
    kind: 'mock-negative-unsafe-entry',
    entry: 'https://untrusted.example/remote-module.js',
    icon: '⚠️',
    isMock: true,
    accessibility: {
      instructions: '负例测试数据。',
      textAlternative: '负例测试数据。',
      supportedInputs: ['touch', 'keyboard'],
    },
    interaction: {
      steps: [
        {
          step: 1,
          actionObject: '动作 1',
          stateChangePoint: '状态 1',
          feedbackSummary: '说明 1',
        },
        {
          step: 2,
          actionObject: '动作 2',
          stateChangePoint: '状态 2',
          feedbackSummary: '说明 2',
        },
      ],
      resettable: true,
      touchPrimaryPath: true,
      keyboardPath: true,
      minTapTargetPx: 44,
      orientationSafeArea: true,
      strongInteractionCompliant: true,
    },
  },
  {
    id: 'mock-bad-missing-field',
    version: '0.2.0',
    title: '【测试数据-负例】缺少必填字段（应被拒绝）',
    summary: '缺少 entry 与 kind 字段，用于验证平台拦截 MISSING_FIELD。',
    level: 'basic',
    isMock: true,
  },
];
