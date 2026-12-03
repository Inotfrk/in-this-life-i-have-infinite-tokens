/**
 * Software Course & System Repair Simulation Engine (02).
 *
 * 100% pure in-memory, deterministic state machine with zero host OS,
 * filesystem, registry, or network side effects.
 * Implements Case A (Shortcut != Uninstall), Case B (Startup Repair + Unplug USB),
 * and Case C (Virtual Document Save / Dirty State Tracking).
 */

export const SOFTWARE_SAFETY_DISCLAIMER =
  '模拟环境，不会修改真实电脑、文件或注册表；真实故障有重要数据时请先停止操作并咨询专业人员。' as const;

export type SoftwareFeedbackKind = 'ok' | 'error' | 'info';

export type SoftwareCaseId = 'case-a' | 'case-b' | 'case-c';

export type ShortcutStatus = 'desktop' | 'picked' | 'recycle-bin' | 'restored';
export type AppInstallStatus = 'installed' | 'uninstalled';
export type BinEntryStatus = 'none' | 'active' | 'invalidated' | 'cleaned';

export interface CaseAState {
  shortcutStatus: ShortcutStatus;
  appStatus: AppInstallStatus;
  binEntryStatus: BinEntryStatus;
  uninstallConfirmOpen: boolean;
  quizAnswer: 'still-installed' | 'uninstalled' | null;
  quizFeedback: string;
  logs: ReadonlyArray<string>;
}

export type CaseBScreen =
  | 'off'
  | 'boot-error'
  | 'advanced-options'
  | 'startup-repair-failed'
  | 'boot-menu'
  | 'recovered';

export interface CaseBSnapshot {
  powerOn: boolean;
  screen: CaseBScreen;
  usbInserted: boolean;
  repairAttempted: boolean;
}

export interface CaseBState {
  powerOn: boolean;
  screen: CaseBScreen;
  usbInserted: boolean;
  errorCardExpanded: boolean;
  helpVisible: boolean;
  repairAttempted: boolean;
  history: ReadonlyArray<CaseBSnapshot>;
  logs: ReadonlyArray<string>;
}

export interface VirtualDocFile {
  id: string;
  folder: string;
  name: string;
  content: string;
}

export interface CaseCState {
  content: string;
  savedContent: string | null;
  dirty: boolean;
  saveDialogOpen: boolean;
  selectedFolder: string;
  fileNameInput: string;
  virtualFiles: ReadonlyArray<VirtualDocFile>;
  hasSavedOnce: boolean;
  hasEditedAfterSave: boolean;
}

export interface SoftwareCourseState {
  activeCase: SoftwareCaseId;
  caseA: CaseAState;
  caseB: CaseBState;
  caseC: CaseCState;
  feedback: { kind: SoftwareFeedbackKind; text: string };
}

export interface SoftwareCourseCompletion {
  caseAComplete: boolean;
  caseBComplete: boolean;
  caseCComplete: boolean;
  completedCount: number;
  allComplete: boolean;
}

export type SoftwareAction =
  | { type: 'select-case'; caseId: SoftwareCaseId }
  // Case A
  | { type: 'pick-shortcut' }
  | { type: 'cancel-pick' }
  | { type: 'move-shortcut-to-bin' }
  | { type: 'restore-shortcut' }
  | { type: 'wrong-remove-app-icon' }
  | { type: 'request-uninstall' }
  | { type: 'confirm-uninstall' }
  | { type: 'cancel-uninstall' }
  | { type: 'clean-invalid-entry' }
  | { type: 'answer-quiz'; answer: 'still-installed' | 'uninstalled' }
  | { type: 'reset-case-a' }
  // Case B
  | { type: 'press-power' }
  | { type: 'toggle-error-card' }
  | { type: 'open-advanced-options' }
  | { type: 'run-startup-repair' }
  | { type: 'unplug-usb' }
  | { type: 'restart-pc' }
  | { type: 'select-normal-boot' }
  | { type: 'toggle-help' }
  | { type: 'step-back-case-b' }
  | { type: 'reset-case-b' }
  // Case C
  | { type: 'edit-doc'; content: string }
  | { type: 'open-save-dialog' }
  | { type: 'close-save-dialog' }
  | { type: 'select-folder'; folder: string }
  | { type: 'set-filename'; fileName: string }
  | { type: 'confirm-save' }
  | { type: 'reset-case-c' }
  // Global
  | { type: 'reset-all' };

export const SOFTWARE_FOLDERS: ReadonlyArray<string> = ['示例文件夹', '学习笔记'];
export const INITIAL_DOC_CONTENT = '我的第一份电脑学习笔记（模拟文档）';
export const INITIAL_DOC_FILENAME = '学习笔记.txt';

function createInitialCaseA(): CaseAState {
  return {
    shortcutStatus: 'desktop',
    appStatus: 'installed',
    binEntryStatus: 'none',
    uninstallConfirmOpen: false,
    quizAnswer: null,
    quizFeedback: '',
    logs: ['初始状态：桌面有「示例文档」快捷方式，虚拟应用列表已安装「示例文档」。'],
  };
}

function createInitialCaseB(): CaseBState {
  return {
    powerOn: false,
    screen: 'off',
    usbInserted: true,
    errorCardExpanded: false,
    helpVisible: false,
    repairAttempted: false,
    history: [],
    logs: ['初始状态：模拟电脑未开机，机箱外插着一只模拟 U 盘（预设故障场景）。'],
  };
}

function createInitialCaseC(): CaseCState {
  return {
    content: INITIAL_DOC_CONTENT,
    savedContent: null,
    dirty: true,
    saveDialogOpen: false,
    selectedFolder: '示例文件夹',
    fileNameInput: INITIAL_DOC_FILENAME,
    virtualFiles: [],
    hasSavedOnce: false,
    hasEditedAfterSave: false,
  };
}

export function createInitialSoftwareCourseState(): SoftwareCourseState {
  return {
    activeCase: 'case-a',
    caseA: createInitialCaseA(),
    caseB: createInitialCaseB(),
    caseC: createInitialCaseC(),
    feedback: {
      kind: 'info',
      text: '欢迎来到软件与系统修复模拟台！每一步都请亲自点按模拟对象完成操作。',
    },
  };
}

function appendLog(logs: ReadonlyArray<string>, entry: string): ReadonlyArray<string> {
  const next = [...logs, entry];
  return next.length > 8 ? next.slice(next.length - 8) : next;
}

function snapshotB(b: CaseBState): CaseBSnapshot {
  return {
    powerOn: b.powerOn,
    screen: b.screen,
    usbInserted: b.usbInserted,
    repairAttempted: b.repairAttempted,
  };
}

export function getSoftwareCourseCompletion(
  state: SoftwareCourseState
): SoftwareCourseCompletion {
  const caseAComplete =
    state.caseA.shortcutStatus === 'recycle-bin' &&
    state.caseA.appStatus === 'uninstalled';
  const caseBComplete =
    state.caseB.screen === 'recovered' &&
    !state.caseB.usbInserted &&
    state.caseB.repairAttempted;
  const caseCComplete =
    state.caseC.hasSavedOnce &&
    state.caseC.hasEditedAfterSave &&
    state.caseC.dirty;
  const completedCount =
    (caseAComplete ? 1 : 0) + (caseBComplete ? 1 : 0) + (caseCComplete ? 1 : 0);
  return {
    caseAComplete,
    caseBComplete,
    caseCComplete,
    completedCount,
    allComplete: completedCount === 3,
  };
}

export function applySoftwareAction(
  state: SoftwareCourseState,
  action: SoftwareAction
): SoftwareCourseState {
  if (!action || typeof action !== 'object') {
    return state;
  }

  switch (action.type) {
    case 'select-case': {
      if (
        action.caseId !== 'case-a' &&
        action.caseId !== 'case-b' &&
        action.caseId !== 'case-c'
      ) {
        return state;
      }
      return {
        ...state,
        activeCase: action.caseId,
        feedback: {
          kind: 'info',
          text:
            action.caseId === 'case-a'
              ? '案例 A：点选桌面快捷方式放到回收站，再到应用列表模拟卸载。'
              : action.caseId === 'case-b'
                ? '案例 B：先按电源键开机，再排查高级选项并拔除干扰外设。'
                : '案例 C：编辑模拟文档并保存到虚拟文件夹，再改写一个词观察未保存标记。',
        },
      };
    }

    // ---- Case A ----
    case 'pick-shortcut': {
      const a = state.caseA;
      if (a.shortcutStatus === 'recycle-bin') {
        return {
          ...state,
          feedback: {
            kind: 'error',
            text: '桌面图标已经在模拟回收站里了；想体验取回可点回收站里的「还原」。',
          },
        };
      }
      if (a.shortcutStatus === 'picked') {
        return {
          ...state,
          feedback: {
            kind: 'info',
            text: '「示例文档」图标已拿起，请点「放到回收站」完成移除入口。',
          },
        };
      }
      return {
        ...state,
        caseA: {
          ...a,
          shortcutStatus: 'picked',
          logs: appendLog(a.logs, '已拿起桌面上的「示例文档」快捷方式图标。'),
        },
        feedback: {
          kind: 'ok',
          text: '图标已浮起！现在请点击「虚拟回收站」把快捷方式放进去。',
        },
      };
    }

    case 'cancel-pick': {
      if (state.caseA.shortcutStatus !== 'picked') {
        return state;
      }
      return {
        ...state,
        caseA: {
          ...state.caseA,
          shortcutStatus: 'desktop',
        },
        feedback: { kind: 'info', text: '已取消拿起，图标回到桌面。' },
      };
    }

    case 'move-shortcut-to-bin': {
      const a = state.caseA;
      if (a.shortcutStatus !== 'picked') {
        return {
          ...state,
          feedback: {
            kind: 'error',
            text:
              a.shortcutStatus === 'recycle-bin'
                ? '「示例文档」图标已经在回收站了，无需重复放入。'
                : '请先点击桌面上的「示例文档」快捷方式图标把它拿起。',
          },
        };
      }
      const nextBinStatus: BinEntryStatus =
        a.appStatus === 'uninstalled' ? 'invalidated' : 'active';
      return {
        ...state,
        caseA: {
          ...a,
          shortcutStatus: 'recycle-bin',
          binEntryStatus: nextBinStatus,
          logs: appendLog(
            a.logs,
            a.appStatus === 'uninstalled'
              ? '快捷方式进入回收站（应用已卸载，标为已失效的模拟入口）。'
              : '快捷方式已放入回收站：桌面空出，但应用列表里「示例文档」仍在！'
          ),
        },
        feedback: {
          kind: 'ok',
          text:
            a.appStatus === 'uninstalled'
              ? '桌面快捷方式已移除，且应用也已模拟卸载，案例 A 达成！'
              : '移除快捷方式只清除了桌面入口，应用本体仍在列表中！请到应用列表继续「模拟卸载」。',
        },
      };
    }

    case 'restore-shortcut': {
      const a = state.caseA;
      if (a.shortcutStatus !== 'recycle-bin') {
        return {
          ...state,
          feedback: {
            kind: 'error',
            text: '图标当前不在回收站中，无法执行还原。',
          },
        };
      }
      if (a.appStatus === 'uninstalled') {
        return {
          ...state,
          feedback: {
            kind: 'error',
            text: '对应应用已在模拟列表中卸载，回收站里只是「已失效的模拟入口」；可点「清理」或重置案例。',
          },
        };
      }
      return {
        ...state,
        caseA: {
          ...a,
          shortcutStatus: 'restored',
          binEntryStatus: 'none',
          logs: appendLog(a.logs, '纠错练习：已从回收站还原快捷方式到桌面。'),
        },
        feedback: {
          kind: 'info',
          text: '已还原图标到桌面！请再次拿起并放进回收站，再配合模拟卸载完成案例 A。',
        },
      };
    }

    case 'wrong-remove-app-icon': {
      return {
        ...state,
        caseA: {
          ...state.caseA,
          logs: appendLog(state.caseA.logs, '误操作拦截：试图对应用列表条目点「移除图标」。'),
        },
        feedback: {
          kind: 'error',
          text: '这里是模拟应用列表（程序本体），不是桌面快捷方式入口！请使用「模拟卸载」。',
        },
      };
    }

    case 'request-uninstall': {
      const a = state.caseA;
      if (a.appStatus === 'uninstalled') {
        return {
          ...state,
          feedback: { kind: 'info', text: '「示例文档」在模拟应用列表中已经卸载。' },
        };
      }
      return {
        ...state,
        caseA: { ...a, uninstallConfirmOpen: true },
        feedback: { kind: 'info', text: '请在模拟确认面板中点击「确认模拟卸载」。' },
      };
    }

    case 'cancel-uninstall': {
      return {
        ...state,
        caseA: { ...state.caseA, uninstallConfirmOpen: false },
        feedback: { kind: 'info', text: '已取消本次模拟卸载操作。' },
      };
    }

    case 'confirm-uninstall': {
      const a = state.caseA;
      if (!a.uninstallConfirmOpen) {
        return {
          ...state,
          feedback: { kind: 'error', text: '请先在应用列表点击「模拟卸载」打开确认面板。' },
        };
      }
      const nextBinStatus: BinEntryStatus =
        a.binEntryStatus === 'active' ? 'invalidated' : a.binEntryStatus;
      return {
        ...state,
        caseA: {
          ...a,
          appStatus: 'uninstalled',
          uninstallConfirmOpen: false,
          binEntryStatus: nextBinStatus,
          logs: appendLog(
            a.logs,
            nextBinStatus === 'invalidated'
              ? '已完成模拟卸载！回收站里的原快捷方式标为「已失效的模拟入口」。'
              : '已完成模拟卸载（仅更新内存模拟列表，未触碰真实磁盘）。'
          ),
        },
        feedback: {
          kind: 'ok',
          text:
            a.shortcutStatus === 'recycle-bin'
              ? '太棒了！桌面快捷方式已移除且应用已模拟卸载（仅模拟状态），案例 A 完成！'
              : '应用已从模拟列表卸载！别忘了把桌面上的快捷方式图标也放入回收站。',
        },
      };
    }

    case 'clean-invalid-entry': {
      const a = state.caseA;
      if (a.binEntryStatus !== 'invalidated') {
        return {
          ...state,
          feedback: { kind: 'info', text: '当前没有已失效的模拟入口需要清理。' },
        };
      }
      return {
        ...state,
        caseA: {
          ...a,
          binEntryStatus: 'cleaned',
          logs: appendLog(a.logs, '已清理回收站内「已失效的模拟入口」（纯内存操作）。'),
        },
        feedback: { kind: 'ok', text: '已清理回收站内失效的模拟入口（未操作真实文件系统）。' },
      };
    }

    case 'answer-quiz': {
      const correct = action.answer === 'still-installed';
      return {
        ...state,
        caseA: {
          ...state.caseA,
          quizAnswer: action.answer,
          quizFeedback: correct
            ? '复核回答正确！移除快捷方式后应用本体仍在（注意：答题仅作理解复核，仍需亲手完成移除与模拟卸载）。'
            : '再想想：快捷方式只是桌面上的“门牌入口”，放进回收站不会卸载程序本体，请重试。',
        },
        feedback: {
          kind: correct ? 'ok' : 'error',
          text: correct
            ? '理解复核正确（不替代动手操作）：请确保快捷方式进回收站且应用完成模拟卸载。'
            : '快捷方式只是入口，移除入口不等于卸载应用，请重选或动手试试！',
        },
      };
    }

    case 'reset-case-a': {
      return {
        ...state,
        caseA: createInitialCaseA(),
        feedback: { kind: 'info', text: '已重置案例 A 至初始虚拟桌面状态。' },
      };
    }

    // ---- Case B ----
    case 'press-power': {
      const b = state.caseB;
      if (b.powerOn) {
        return {
          ...state,
          feedback: { kind: 'info', text: '模拟电脑已在运行中，请根据屏幕提示操作。' },
        };
      }
      return {
        ...state,
        caseB: {
          ...b,
          powerOn: true,
          screen: 'boot-error',
          history: [...b.history, snapshotB(b)],
          logs: appendLog(b.logs, '已按虚拟电源键开机，屏幕显示「模拟启动异常」。'),
        },
        feedback: {
          kind: 'ok',
          text: '电源灯亮起！屏幕出现「模拟启动异常」，请点击「高级选项」继续排查。',
        },
      };
    }

    case 'toggle-error-card': {
      return {
        ...state,
        caseB: {
          ...state.caseB,
          errorCardExpanded: !state.caseB.errorCardExpanded,
        },
        feedback: {
          kind: 'info',
          text: state.caseB.errorCardExpanded
            ? '已收起错误提示说明卡片（仅说明，不推进步骤）。'
            : '已展开错误提示说明卡片（说明卡片仅作参考，请亲手操作高级选项）。',
        },
      };
    }

    case 'open-advanced-options': {
      const b = state.caseB;
      if (!b.powerOn) {
        return {
          ...state,
          feedback: { kind: 'error', text: '模拟电脑尚未开机，请先点击机箱上的「虚拟电源键」。' },
        };
      }
      if (b.screen === 'recovered') {
        return {
          ...state,
          feedback: { kind: 'info', text: '当前已完成模拟恢复；如需重练可点击重置。' },
        };
      }
      return {
        ...state,
        caseB: {
          ...b,
          screen: 'advanced-options',
          history: [...b.history, snapshotB(b)],
          logs: appendLog(b.logs, '进入模拟「高级选项」界面。'),
        },
        feedback: {
          kind: 'ok',
          text: '已进入「高级选项」，接下来请点击「启动修复」试试。',
        },
      };
    }

    case 'run-startup-repair': {
      const b = state.caseB;
      if (!b.powerOn) {
        return {
          ...state,
          feedback: { kind: 'error', text: '请先按虚拟电源键开机，再查找高级选项。' },
        };
      }
      if (b.screen !== 'advanced-options') {
        return {
          ...state,
          feedback: {
            kind: 'error',
            text: '未进入「高级选项」前找不到启动修复，请先点击「高级选项」。',
          },
        };
      }
      return {
        ...state,
        caseB: {
          ...b,
          screen: 'startup-repair-failed',
          repairAttempted: true,
          history: [...b.history, snapshotB(b)],
          logs: appendLog(
            b.logs,
            '启动修复执行完毕：结果「修复失败（预设）」，提示检查外接设备。'
          ),
        },
        feedback: {
          kind: 'info',
          text: '预设案例「启动修复失败」！注意看机箱外插着的虚拟 U 盘，试着点它拔出吧。',
        },
      };
    }

    case 'unplug-usb': {
      const b = state.caseB;
      if (!b.usbInserted) {
        return {
          ...state,
          feedback: { kind: 'error', text: '这里没有可拔出的外设（虚拟 U 盘已经拔除）。' },
        };
      }
      return {
        ...state,
        caseB: {
          ...b,
          usbInserted: false,
          history: [...b.history, snapshotB(b)],
          logs: appendLog(b.logs, '已拔除机箱外的模拟 U 盘，接口已空出。'),
        },
        feedback: {
          kind: 'ok',
          text: '外设已移除，USB 接口空出！如果已执行启动修复，现在可以点击「重新启动」。',
        },
      };
    }

    case 'restart-pc': {
      const b = state.caseB;
      if (!b.powerOn) {
        return {
          ...state,
          feedback: { kind: 'error', text: '尚未开机，请先点击虚拟电源键。' },
        };
      }
      if (b.usbInserted) {
        return {
          ...state,
          caseB: {
            ...b,
            logs: appendLog(b.logs, '重启拦截：未拔除模拟 U 盘，仍无法正常进入系统。'),
          },
          feedback: {
            kind: 'error',
            text: '重启失败！请先点击拔掉机箱外插着的「干扰外设（虚拟 U 盘）」，再重试重启。',
          },
        };
      }
      if (!b.repairAttempted) {
        return {
          ...state,
          feedback: {
            kind: 'error',
            text: '请先进入「高级选项」尝试「启动修复」，观察预设诊断流程后再重启。',
          },
        };
      }
      return {
        ...state,
        caseB: {
          ...b,
          screen: 'boot-menu',
          history: [...b.history, snapshotB(b)],
          logs: appendLog(b.logs, '已移除 U 盘并重启，进入模拟启动菜单。'),
        },
        feedback: {
          kind: 'ok',
          text: '干扰外设已清除，请点击「正常启动」完成模拟恢复！',
        },
      };
    }

    case 'select-normal-boot': {
      const b = state.caseB;
      if (!b.powerOn || b.screen !== 'boot-menu' || b.usbInserted || !b.repairAttempted) {
        return {
          ...state,
          feedback: {
            kind: 'error',
            text: '请先完成「开机 -> 高级选项 -> 启动修复 -> 拔出 U 盘 -> 重新启动」后再选择正常启动。',
          },
        };
      }
      return {
        ...state,
        caseB: {
          ...b,
          screen: 'recovered',
          history: [...b.history, snapshotB(b)],
          logs: appendLog(b.logs, '进入「模拟恢复」桌面（仅假设案例，非真实维修保证）。'),
        },
        feedback: {
          kind: 'ok',
          text: '模拟恢复成功！记住：这只是简化教学案例，真实故障有重要数据务必先停止并求助专业人士。',
        },
      };
    }

    case 'toggle-help': {
      return {
        ...state,
        caseB: {
          ...state.caseB,
          helpVisible: !state.caseB.helpVisible,
        },
        feedback: {
          kind: 'info',
          text: state.caseB.helpVisible
            ? '已收起安全求助指引，你可以继续当前模拟操作。'
            : '已打开「停止操作 / 寻求帮助」安全建议，模拟状态保持不变。',
        },
      };
    }

    case 'step-back-case-b': {
      const b = state.caseB;
      if (b.history.length === 0) {
        return {
          ...state,
          feedback: { kind: 'info', text: '已经退回到案例 B 初始故障状态。' },
        };
      }
      const prev = b.history[b.history.length - 1];
      return {
        ...state,
        caseB: {
          ...b,
          powerOn: prev.powerOn,
          screen: prev.screen,
          usbInserted: prev.usbInserted,
          repairAttempted: prev.repairAttempted,
          history: b.history.slice(0, -1),
          logs: appendLog(b.logs, '已退回上一步模拟状态。'),
        },
        feedback: { kind: 'info', text: '已退回上一步操作，可重新选择排查路径。' },
      };
    }

    case 'reset-case-b': {
      return {
        ...state,
        caseB: createInitialCaseB(),
        feedback: { kind: 'info', text: '已重置案例 B 回到初始故障状态。' },
      };
    }

    // ---- Case C ----
    case 'edit-doc': {
      const c = state.caseC;
      const changedSinceSave = c.savedContent === null ? true : action.content !== c.savedContent;
      return {
        ...state,
        caseC: {
          ...c,
          content: action.content,
          dirty: changedSinceSave,
          hasEditedAfterSave: c.hasSavedOnce && changedSinceSave ? true : c.hasEditedAfterSave,
        },
      };
    }

    case 'open-save-dialog': {
      return {
        ...state,
        caseC: { ...state.caseC, saveDialogOpen: true },
        feedback: {
          kind: 'info',
          text: '请选择虚拟保存文件夹并确认文件名（仅保存在内存，不写入真实磁盘）。',
        },
      };
    }

    case 'close-save-dialog': {
      return {
        ...state,
        caseC: { ...state.caseC, saveDialogOpen: false },
      };
    }

    case 'select-folder': {
      if (!SOFTWARE_FOLDERS.includes(action.folder)) {
        return state;
      }
      return {
        ...state,
        caseC: { ...state.caseC, selectedFolder: action.folder },
      };
    }

    case 'set-filename': {
      return {
        ...state,
        caseC: { ...state.caseC, fileNameInput: action.fileName },
      };
    }

    case 'confirm-save': {
      const c = state.caseC;
      if (!c.content.trim()) {
        return {
          ...state,
          feedback: {
            kind: 'error',
            text: '文档内容不能为空！已拒绝保存并保持「未保存」状态（未写盘）。',
          },
        };
      }
      const trimmedName = c.fileNameInput.trim();
      if (!trimmedName) {
        return {
          ...state,
          feedback: {
            kind: 'error',
            text: '文件名不能为空！请输入文件名后再点确认保存（未写盘）。',
          },
        };
      }
      if (c.hasSavedOnce && c.savedContent === c.content) {
        return {
          ...state,
          caseC: { ...c, saveDialogOpen: false, dirty: false },
          feedback: {
            kind: 'info',
            text: '文档内容没有变化，模拟文件已是最新状态。试着回编辑区删改一个词看看！',
          },
        };
      }

      const fileId = `${c.selectedFolder}/${trimmedName}`;
      const existingIdx = c.virtualFiles.findIndex((f) => f.id === fileId);
      const nextFile: VirtualDocFile = {
        id: fileId,
        folder: c.selectedFolder,
        name: trimmedName,
        content: c.content,
      };
      const nextFiles =
        existingIdx >= 0
          ? c.virtualFiles.map((f, idx) => (idx === existingIdx ? nextFile : f))
          : [...c.virtualFiles, nextFile];

      return {
        ...state,
        caseC: {
          ...c,
          savedContent: c.content,
          dirty: false,
          saveDialogOpen: false,
          virtualFiles: nextFiles,
          hasSavedOnce: true,
        },
        feedback: {
          kind: 'ok',
          text: `已模拟保存到内存目录「${c.selectedFolder}/${trimmedName}」! 现在回到编辑区删改一个词，观察「未保存」提示如何重新亮起。`,
        },
      };
    }

    case 'reset-case-c': {
      return {
        ...state,
        caseC: createInitialCaseC(),
        feedback: { kind: 'info', text: '已重置案例 C 虚拟文档与内存文件列表。' },
      };
    }

    case 'reset-all': {
      return createInitialSoftwareCourseState();
    }

    default:
      return state;
  }
}
