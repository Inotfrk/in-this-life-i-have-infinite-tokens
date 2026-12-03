import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { CartoonCard } from '../components/CartoonCard.tsx';
import { MascotBanner } from '../components/MascotBanner.tsx';
import {
  SOFTWARE_FOLDERS,
  SOFTWARE_SAFETY_DISCLAIMER,
  getSoftwareCourseCompletion,
  type SoftwareAction,
  type SoftwareCaseId,
  type SoftwareCourseState,
} from '../domain/softwareCourse.ts';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW_SM,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
  MIN_TAP_TARGET,
} from '../theme/cartoonTokens.ts';

export interface SoftwareCourseScreenProps {
  state: SoftwareCourseState;
  onDispatch: (action: SoftwareAction) => void;
  reducedMotion?: boolean;
  onOpenCoach: (opts?: {
    stageLabel?: string;
    contextSummary?: string;
    latestErrorCode?: string;
    latestErrorText?: string;
  }) => void;
  onContextChange?: (ctx: {
    stageLabel?: string;
    contextSummary?: string;
    latestErrorCode?: string;
    latestErrorText?: string;
  }) => void;
}

function triggerHaptic(kind: 'ok' | 'error' | 'info', reducedMotion?: boolean): void {
  if (reducedMotion) return;
  try {
    if (kind === 'ok') {
      void Promise.resolve(
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success)
      ).catch(() => undefined);
    } else if (kind === 'error') {
      void Promise.resolve(
        Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error)
      ).catch(() => undefined);
    } else {
      void Promise.resolve(Haptics.selectionAsync()).catch(() => undefined);
    }
  } catch {
    // Ignore when haptics are unavailable
  }
}

export function SoftwareCourseScreen({
  state,
  onDispatch,
  reducedMotion,
  onOpenCoach,
  onContextChange,
}: SoftwareCourseScreenProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const completion = getSoftwareCourseCompletion(state);

  useEffect(() => {
    const caseName =
      state.activeCase === 'case-a'
        ? '案例 A · 快捷方式不等于卸载'
        : state.activeCase === 'case-b'
          ? '案例 B · 启动异常与安全修复'
          : '案例 C · 常用软件保存与未保存';
    onContextChange?.({
      stageLabel: `软件修复模拟 · ${caseName}`,
      contextSummary: `完成进度 ${completion.completedCount}/3。当前提示：${state.feedback.text}`,
      latestErrorCode: state.feedback.kind === 'error' ? state.activeCase.toUpperCase() : undefined,
      latestErrorText: state.feedback.kind === 'error' ? state.feedback.text : undefined,
    });
  }, [state.activeCase, state.feedback, completion.completedCount, onContextChange]);

  function dispatchAction(action: SoftwareAction, hapticKind: 'ok' | 'error' | 'info' = 'info') {
    onDispatch(action);
    triggerHaptic(hapticKind, reducedMotion);
  }

  const caseTabs: ReadonlyArray<{
    id: SoftwareCaseId;
    title: string;
    done: boolean;
  }> = [
    { id: 'case-a', title: '🗂️ A 快捷方式与卸载', done: completion.caseAComplete },
    { id: 'case-b', title: '🔌 B 启动故障修复', done: completion.caseBComplete },
    { id: 'case-c', title: '📝 C 文档保存练习', done: completion.caseCComplete },
  ];

  return (
    <KeyboardAvoidingView
      style={styles.flexOne}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.root}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Persistent Safety Red-Line Banner */}
        <CartoonCard
          tone="danger"
          icon="🔒"
          title="纯内存模拟沙盒声明"
          badge={`完成 ${completion.completedCount}/3`}
        >
          <Text style={styles.disclaimerText}>{SOFTWARE_SAFETY_DISCLAIMER}</Text>
        </CartoonCard>

        {/* Case Switcher */}
        <View style={styles.caseTabRow} accessibilityRole="tablist">
          {caseTabs.map((tab) => {
            const active = state.activeCase === tab.id;
            return (
              <Pressable
                key={tab.id}
                onPress={() => dispatchAction({ type: 'select-case', caseId: tab.id })}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={tab.title}
                style={({ pressed }) => [
                  styles.caseTabBtn,
                  active ? styles.caseTabBtnActive : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.caseTabText, active ? styles.caseTabTextActive : null]}>
                  {tab.done ? '✅ ' : '⏳ '}
                  {tab.title}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <MascotBanner
          feedback={state.feedback}
          celebrate={completion.allComplete}
          subtitle={`软件课程完成度：${completion.completedCount}/3（仅由亲手模拟操作判定，无跳过）`}
          onAskCoach={() =>
            onOpenCoach({
              stageLabel: '软件课程与系统修复模拟',
              contextSummary: `正在练习 ${state.activeCase}，当前进度 ${completion.completedCount}/3。`,
              latestErrorText:
                state.feedback.kind === 'error' ? state.feedback.text : undefined,
            })
          }
          coachButtonLabel="问小助教"
        />

        {/* CASE A */}
        {state.activeCase === 'case-a' ? (
          <View style={[styles.twoCol, isWide ? styles.twoColWide : null]}>
            <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
              <CartoonCard
                tone="sun"
                icon="🖥️"
                title="1. 卡通模拟桌面 & 虚拟回收站"
                badge={
                  state.caseA.shortcutStatus === 'recycle-bin' ? '✅ 入口已移除' : '⏳ 桌面有图标'
                }
              >
                <View style={styles.stateBox}>
                  <Text style={styles.stateLabel}>
                    桌面「示例文档」图标状态：
                    {state.caseA.shortcutStatus === 'desktop'
                      ? '📍 在桌面上'
                      : state.caseA.shortcutStatus === 'picked'
                        ? '✋ 已浮起（等待放进回收站）'
                        : state.caseA.shortcutStatus === 'recycle-bin'
                          ? '🗑️ 已在回收站'
                          : '↩️ 已从回收站还原到桌面'}
                  </Text>
                  <Text style={styles.stateLabel}>
                    回收站条目状态：
                    {state.caseA.binEntryStatus === 'none'
                      ? '空'
                      : state.caseA.binEntryStatus === 'active'
                        ? '📄 有效模拟快捷方式'
                        : state.caseA.binEntryStatus === 'invalidated'
                          ? '⚠️ 已失效的模拟入口（应用已卸载）'
                          : '🧹 已清理'}
                  </Text>
                </View>

                <View style={styles.btnWrapRow}>
                  <Pressable
                    onPress={() => dispatchAction({ type: 'pick-shortcut' }, 'ok')}
                    accessibilityRole="button"
                    accessibilityLabel="点选桌面示例文档图标"
                    style={({ pressed }) => [
                      styles.actionBtn,
                      state.caseA.shortcutStatus === 'picked' ? styles.actionBtnHighlight : null,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.actionBtnText}>👆 拿起桌面「示例文档」</Text>
                  </Pressable>

                  {state.caseA.shortcutStatus === 'picked' ? (
                    <Pressable
                      onPress={() => dispatchAction({ type: 'cancel-pick' })}
                      accessibilityRole="button"
                      accessibilityLabel="放回桌面取消拿起"
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={styles.secondaryBtnText}>↩️ 放回桌面</Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() => dispatchAction({ type: 'move-shortcut-to-bin' }, 'ok')}
                    accessibilityRole="button"
                    accessibilityLabel="放入虚拟回收站"
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.primaryBtnText}>🗑️ 放入虚拟回收站</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => dispatchAction({ type: 'restore-shortcut' })}
                    accessibilityRole="button"
                    accessibilityLabel="从回收站还原快捷方式（纠错练习）"
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.secondaryBtnText}>♻️ 从回收站还原（纠错练习）</Text>
                  </Pressable>

                  {state.caseA.binEntryStatus === 'invalidated' ? (
                    <Pressable
                      onPress={() => dispatchAction({ type: 'clean-invalid-entry' }, 'ok')}
                      accessibilityRole="button"
                      accessibilityLabel="清理已失效的模拟入口"
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={styles.secondaryBtnText}>🧹 清理已失效入口</Text>
                    </Pressable>
                  ) : null}
                </View>
              </CartoonCard>
            </View>

            <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
              <CartoonCard
                tone="sky"
                icon="📦"
                title="2. 虚拟应用列表（程序本体）"
                badge={state.caseA.appStatus === 'uninstalled' ? '✅ 已模拟卸载' : '📦 仍在列表中'}
                headerRight={
                  <Pressable
                    onPress={() => dispatchAction({ type: 'reset-case-a' })}
                    accessibilityRole="button"
                    accessibilityLabel="重置案例 A"
                    style={({ pressed }) => [
                      styles.smallResetBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.smallResetText}>🔄 重置</Text>
                  </Pressable>
                }
              >
                <View style={styles.stateBox}>
                  <Text style={styles.stateLabel}>
                    虚拟应用「示例文档」：
                    {state.caseA.appStatus === 'installed'
                      ? '🟢 已安装（即使桌面图标移走，本体依然在此）'
                      : '⚪ 已在模拟环境中卸载'}
                  </Text>
                </View>

                <View style={styles.btnWrapRow}>
                  <Pressable
                    onPress={() => dispatchAction({ type: 'wrong-remove-app-icon' }, 'error')}
                    accessibilityRole="button"
                    accessibilityLabel="误操作：在应用列表点移除图标"
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.secondaryBtnText}>❌ 在列表点「移除图标」</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => dispatchAction({ type: 'request-uninstall' })}
                    accessibilityRole="button"
                    accessibilityLabel="模拟卸载示例文档"
                    style={({ pressed }) => [
                      styles.dangerBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.primaryBtnText}>🧹 模拟卸载</Text>
                  </Pressable>
                </View>

                {state.caseA.uninstallConfirmOpen ? (
                  <View style={styles.confirmBox}>
                    <Text style={styles.confirmTitle}>
                      模拟确认：仅移除虚拟列表里的「示例文档」，绝不触碰真实系统。
                    </Text>
                    <View style={styles.btnWrapRow}>
                      <Pressable
                        onPress={() => dispatchAction({ type: 'confirm-uninstall' }, 'ok')}
                        accessibilityRole="button"
                        accessibilityLabel="确认模拟卸载"
                        style={({ pressed }) => [
                          styles.primaryBtn,
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={styles.primaryBtnText}>✅ 确认模拟卸载</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => dispatchAction({ type: 'cancel-uninstall' })}
                        accessibilityRole="button"
                        accessibilityLabel="取消卸载"
                        style={({ pressed }) => [
                          styles.secondaryBtn,
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={styles.secondaryBtnText}>取消</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                {/* Comprehension Check (Non-gating) */}
                <View style={styles.quizBox}>
                  <Text style={styles.quizTitle}>
                    💡 补充复核问答（仅助理解，不替代操作也不计入通关）：移除桌面快捷方式后，应用本身还在吗？
                  </Text>
                  <View style={styles.btnWrapRow}>
                    <Pressable
                      onPress={() =>
                        dispatchAction({ type: 'answer-quiz', answer: 'still-installed' }, 'ok')
                      }
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        state.caseA.quizAnswer === 'still-installed'
                          ? styles.actionBtnHighlight
                          : null,
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={styles.secondaryBtnText}>仍在（需要去应用列表卸载）</Text>
                    </Pressable>
                    <Pressable
                      onPress={() =>
                        dispatchAction({ type: 'answer-quiz', answer: 'uninstalled' }, 'error')
                      }
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        state.caseA.quizAnswer === 'uninstalled' ? styles.dangerSoftBtn : null,
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={styles.secondaryBtnText}>已经自动卸载了</Text>
                    </Pressable>
                  </View>
                  {state.caseA.quizFeedback ? (
                    <Text style={styles.quizFeedback}>{state.caseA.quizFeedback}</Text>
                  ) : null}
                </View>

                <View style={styles.logBox}>
                  {state.caseA.logs.slice(-3).map((line, i) => (
                    <Text key={i} style={styles.logLine}>
                      • {line}
                    </Text>
                  ))}
                </View>
              </CartoonCard>
            </View>
          </View>
        ) : null}

        {/* CASE B */}
        {state.activeCase === 'case-b' ? (
          <View style={[styles.twoCol, isWide ? styles.twoColWide : null]}>
            <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
              <CartoonCard
                tone="default"
                icon="🖳"
                title="1. 卡通模拟机箱与外设"
                badge={state.caseB.powerOn ? '💡 已开机' : '⚫ 未开机'}
                headerRight={
                  <Pressable
                    onPress={() => dispatchAction({ type: 'reset-case-b' })}
                    accessibilityRole="button"
                    accessibilityLabel="重置案例 B"
                    style={({ pressed }) => [
                      styles.smallResetBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.smallResetText}>🔄 重置</Text>
                  </Pressable>
                }
              >
                <View style={styles.stateBox}>
                  <Text style={styles.stateLabel}>
                    电源键：{state.caseB.powerOn ? '🟢 电源灯亮起' : '⚪ 电源熄灭'}
                  </Text>
                  <Text style={styles.stateLabel}>
                    外接 USB 接口：
                    {state.caseB.usbInserted
                      ? '💾 插着「干扰启动的模拟 U 盘」'
                      : '⭕ 接口已空出（外设已移除）'}
                  </Text>
                </View>

                <View style={styles.btnWrapRow}>
                  <Pressable
                    onPress={() => dispatchAction({ type: 'press-power' }, 'ok')}
                    accessibilityRole="button"
                    accessibilityLabel="按虚拟电源键开机"
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.primaryBtnText}>⏻ 点虚拟电源键开机</Text>
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      dispatchAction(
                        { type: 'unplug-usb' },
                        state.caseB.usbInserted ? 'ok' : 'error'
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel="点击机箱外插着的虚拟 U 盘把它拔掉"
                    style={({ pressed }) => [
                      state.caseB.usbInserted ? styles.accentBtn : styles.secondaryBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text
                      style={
                        state.caseB.usbInserted ? styles.primaryBtnText : styles.secondaryBtnText
                      }
                    >
                      {state.caseB.usbInserted
                        ? '💾 拔掉机箱外的虚拟 U 盘'
                        : '⭕ U 盘接口已空出'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => dispatchAction({ type: 'step-back-case-b' })}
                    accessibilityRole="button"
                    accessibilityLabel="退回上一步"
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.secondaryBtnText}>↩️ 退回上一步</Text>
                  </Pressable>
                </View>
              </CartoonCard>
            </View>

            <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
              <CartoonCard
                tone={state.caseB.screen === 'recovered' ? 'primary' : 'sky'}
                icon="🖥️"
                title="2. 模拟启动屏幕与安全出口"
                badge={
                  state.caseB.screen === 'recovered'
                    ? '✅ 模拟恢复'
                    : `状态: ${state.caseB.screen}`
                }
              >
                <View style={styles.virtualMonitor}>
                  <Text style={styles.monitorScreenText}>
                    {state.caseB.screen === 'off'
                      ? '⬛ 屏幕未点亮（请点击左侧「虚拟电源键」开机）'
                      : state.caseB.screen === 'boot-error'
                        ? '🟦 【模拟启动异常】无法从当前引导顺序正常进入桌面'
                        : state.caseB.screen === 'advanced-options'
                          ? '⚙️ 【高级选项】请选择排查工具（例如：启动修复）'
                          : state.caseB.screen === 'startup-repair-failed'
                            ? '⚠️ 【启动修复失败（预设）】请检查是否有外接 U 盘干扰启动，再重新启动'
                            : state.caseB.screen === 'boot-menu'
                              ? '🟩 【模拟启动菜单】外设干扰已消除，可点击「正常启动」'
                              : '🎉 【模拟恢复完成】已进入安全教学桌面（仅假设案例，非真实维修保证）'}
                  </Text>
                </View>

                <View style={styles.btnWrapRow}>
                  <Pressable
                    onPress={() => dispatchAction({ type: 'toggle-error-card' })}
                    accessibilityRole="button"
                    accessibilityLabel="查看错误提示说明卡片"
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.secondaryBtnText}>
                      {state.caseB.errorCardExpanded ? '📖 收起说明卡片' : '📖 看错误提示卡片（可选）'}
                    </Text>
                  </Pressable>

                  <Pressable
                    onPress={() => dispatchAction({ type: 'open-advanced-options' }, 'ok')}
                    accessibilityRole="button"
                    accessibilityLabel="进入高级选项"
                    style={({ pressed }) => [
                      styles.actionBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.actionBtnText}>⚙️ 高级选项</Text>
                  </Pressable>

                  <Pressable
                    onPress={() => dispatchAction({ type: 'run-startup-repair' })}
                    accessibilityRole="button"
                    accessibilityLabel="执行启动修复"
                    style={({ pressed }) => [
                      styles.actionBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.actionBtnText}>🔧 启动修复</Text>
                  </Pressable>

                  <Pressable
                    onPress={() =>
                      dispatchAction(
                        { type: 'restart-pc' },
                        !state.caseB.usbInserted && state.caseB.repairAttempted ? 'ok' : 'error'
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel="重新启动模拟电脑"
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.primaryBtnText}>🔁 重新启动</Text>
                  </Pressable>

                  {state.caseB.screen === 'boot-menu' ? (
                    <Pressable
                      onPress={() => dispatchAction({ type: 'select-normal-boot' }, 'ok')}
                      accessibilityRole="button"
                      accessibilityLabel="选择正常启动"
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={styles.primaryBtnText}>✨ 正常启动</Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    onPress={() => dispatchAction({ type: 'toggle-help' })}
                    accessibilityRole="button"
                    accessibilityLabel="停止操作并寻求专业帮助"
                    style={({ pressed }) => [
                      styles.dangerBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.primaryBtnText}>🆘 不要继续 / 寻求帮助</Text>
                  </Pressable>
                </View>

                {state.caseB.errorCardExpanded ? (
                  <View style={styles.quizBox}>
                    <Text style={styles.quizTitle}>
                      💡 说明卡片：开机时如果插着未引导成功的 U 盘，电脑可能优先尝试从 U 盘启动导致报错。阅读说明不会自动通关，请亲自操作。
                    </Text>
                  </View>
                ) : null}

                {state.caseB.helpVisible ? (
                  <View style={styles.confirmBox}>
                    <Text style={styles.confirmTitle}>
                      🆘 安全求助建议：若真实电脑存有重要个人数据、多次启动异常、出现异响或发热异常，请立即停止自助排查，保留现场并咨询可信专业技术人员。
                    </Text>
                  </View>
                ) : null}

                <View style={styles.logBox}>
                  {state.caseB.logs.slice(-3).map((line, i) => (
                    <Text key={i} style={styles.logLine}>
                      • {line}
                    </Text>
                  ))}
                </View>
              </CartoonCard>
            </View>
          </View>
        ) : null}

        {/* CASE C */}
        {state.activeCase === 'case-c' ? (
          <View style={[styles.twoCol, isWide ? styles.twoColWide : null]}>
            <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
              <CartoonCard
                tone={state.caseC.dirty ? 'sun' : 'primary'}
                icon="📝"
                title="1. 模拟文档编辑器（不写真实磁盘）"
                badge={state.caseC.dirty ? '⚠️ 未保存' : '✅ 模拟已保存'}
                headerRight={
                  <Pressable
                    onPress={() => dispatchAction({ type: 'reset-case-c' })}
                    accessibilityRole="button"
                    accessibilityLabel="重置案例 C"
                    style={({ pressed }) => [
                      styles.smallResetBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.smallResetText}>🔄 重置</Text>
                  </Pressable>
                }
              >
                <Text style={styles.helperText}>
                  操作闭环：① 编辑下方文本 → ② 点「保存」存进虚拟文件夹 → ③ 回到正文删改任意一个词，观察「未保存」标记重新亮起。
                </Text>

                <TextInput
                  value={state.caseC.content}
                  onChangeText={(text) => onDispatch({ type: 'edit-doc', content: text })}
                  multiline
                  accessibilityLabel="模拟文档正文输入框"
                  placeholder="请输入示例笔记内容..."
                  placeholderTextColor={CARTOON_PALETTE.mutedInk}
                  style={styles.docInput}
                />

                <View style={styles.btnWrapRow}>
                  <Pressable
                    onPress={() => dispatchAction({ type: 'open-save-dialog' })}
                    accessibilityRole="button"
                    accessibilityLabel="打开模拟保存面板"
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.primaryBtnText}>💾 保存到虚拟文件夹</Text>
                  </Pressable>
                </View>

                {state.caseC.saveDialogOpen ? (
                  <View style={styles.confirmBox}>
                    <Text style={styles.confirmTitle}>📁 选择虚拟保存文件夹并确认文件名</Text>
                    <View style={styles.btnWrapRow}>
                      {SOFTWARE_FOLDERS.map((folder) => {
                        const selected = state.caseC.selectedFolder === folder;
                        return (
                          <Pressable
                            key={folder}
                            onPress={() => dispatchAction({ type: 'select-folder', folder })}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            style={({ pressed }) => [
                              styles.secondaryBtn,
                              selected ? styles.actionBtnHighlight : null,
                              pressed ? styles.btnPressed : null,
                            ]}
                          >
                            <Text style={styles.secondaryBtnText}>📂 {folder}</Text>
                          </Pressable>
                        );
                      })}
                    </View>
                    <TextInput
                      value={state.caseC.fileNameInput}
                      onChangeText={(fileName) =>
                        onDispatch({ type: 'set-filename', fileName })
                      }
                      accessibilityLabel="虚拟文件名输入框"
                      placeholder="例如：学习笔记.txt"
                      placeholderTextColor={CARTOON_PALETTE.mutedInk}
                      style={styles.nameInput}
                    />
                    <View style={styles.btnWrapRow}>
                      <Pressable
                        onPress={() => dispatchAction({ type: 'confirm-save' }, 'ok')}
                        accessibilityRole="button"
                        accessibilityLabel="确认模拟保存"
                        style={({ pressed }) => [
                          styles.primaryBtn,
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={styles.primaryBtnText}>✅ 确认保存</Text>
                      </Pressable>
                      <Pressable
                        onPress={() => dispatchAction({ type: 'close-save-dialog' })}
                        accessibilityRole="button"
                        accessibilityLabel="关闭保存面板"
                        style={({ pressed }) => [
                          styles.secondaryBtn,
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={styles.secondaryBtnText}>取消</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}
              </CartoonCard>
            </View>

            <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
              <CartoonCard
                tone="default"
                icon="🗂️"
                title="2. 内存虚拟文件列表"
                badge={`${state.caseC.virtualFiles.length} 份`}
              >
                {state.caseC.virtualFiles.length === 0 ? (
                  <Text style={styles.helperText}>
                    当前还没有保存过虚拟文件。点击左侧「保存到虚拟文件夹」试试（完全不写入真实磁盘）。
                  </Text>
                ) : (
                  state.caseC.virtualFiles.map((vf) => (
                    <View key={vf.id} style={styles.fileCard}>
                      <Text style={styles.fileTitle}>
                        📄 {vf.folder}/{vf.name}
                      </Text>
                      <Text style={styles.fileSnippet} numberOfLines={2}>
                        {vf.content}
                      </Text>
                    </View>
                  ))
                )}

                <View style={styles.quizBox}>
                  <Text style={styles.quizTitle}>
                    通关校验状态：{completion.caseCComplete ? '✅ 已达成（保存一次并再次修改触发未保存）' : '⏳ 请先保存一次，再修改一个词'}
                  </Text>
                </View>
              </CartoonCard>
            </View>
          </View>
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  root: {
    flex: 1,
    backgroundColor: CARTOON_PALETTE.paperBg,
  },
  scrollContent: {
    padding: CARTOON_SPACING.md,
    gap: CARTOON_SPACING.md,
    paddingBottom: CARTOON_SPACING.xl,
  },
  disclaimerText: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '800',
    color: CARTOON_PALETTE.danger,
    lineHeight: 20,
  },
  caseTabRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.sm,
  },
  caseTabBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  caseTabBtnActive: {
    backgroundColor: CARTOON_PALETTE.primary,
  },
  caseTabText: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  caseTabTextActive: {
    color: CARTOON_PALETTE.white,
  },
  twoCol: {
    gap: CARTOON_SPACING.md,
  },
  twoColWide: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  colPane: {
    width: '100%',
  },
  colHalf: {
    flex: 1,
  },
  stateBox: {
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: CARTOON_SPACING.sm,
    gap: 6,
  },
  stateLabel: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
    lineHeight: 20,
  },
  btnWrapRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.sm,
    marginTop: CARTOON_SPACING.sm,
  },
  actionBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.sunSoft,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  actionBtnHighlight: {
    backgroundColor: CARTOON_PALETTE.sun,
  },
  actionBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  primaryBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.primary,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  accentBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.accent,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  dangerBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.danger,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  primaryBtnText: {
    fontSize: 14,
    fontWeight: '900',
    color: CARTOON_PALETTE.white,
  },
  secondaryBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  dangerSoftBtn: {
    backgroundColor: CARTOON_PALETTE.dangerSoft,
  },
  secondaryBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  smallResetBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
  },
  smallResetText: {
    fontSize: 12,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  confirmBox: {
    marginTop: CARTOON_SPACING.sm,
    padding: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.accentSoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    gap: 8,
  },
  confirmTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
    lineHeight: 19,
  },
  quizBox: {
    marginTop: CARTOON_SPACING.sm,
    padding: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.paperBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    gap: 6,
  },
  quizTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
    lineHeight: 19,
  },
  quizFeedback: {
    marginTop: 4,
    fontSize: 12,
    fontWeight: '700',
    color: CARTOON_PALETTE.primary,
    lineHeight: 18,
  },
  logBox: {
    marginTop: CARTOON_SPACING.sm,
    padding: CARTOON_SPACING.xs,
    backgroundColor: CARTOON_PALETTE.trayBg,
    borderRadius: CARTOON_RADIUS.sm,
    gap: 3,
  },
  logLine: {
    fontSize: 11,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
  },
  virtualMonitor: {
    padding: CARTOON_SPACING.md,
    backgroundColor: CARTOON_PALETTE.ink,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
  },
  monitorScreenText: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    fontWeight: '800',
    color: CARTOON_PALETTE.white,
    lineHeight: 22,
  },
  helperText: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
    lineHeight: 20,
    marginBottom: CARTOON_SPACING.sm,
  },
  docInput: {
    minHeight: 120,
    padding: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    fontSize: CARTOON_TYPOGRAPHY.body,
    color: CARTOON_PALETTE.ink,
    textAlignVertical: 'top',
  },
  nameInput: {
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    fontSize: 14,
    color: CARTOON_PALETTE.ink,
  },
  fileCard: {
    marginTop: CARTOON_SPACING.xs,
    padding: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.primarySoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    gap: 4,
  },
  fileTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  fileSnippet: {
    fontSize: 12,
    color: CARTOON_PALETTE.mutedInk,
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
