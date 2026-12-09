import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useState } from 'react';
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
  OS_TRACK_DESCRIPTORS,
  SOFTWARE_DOWNLOAD_CHANNELS,
  SOFTWARE_FOLDERS,
  SOFTWARE_SAFETY_DISCLAIMER,
  countCompletedOsTracks,
  getSoftwareCourseCompletion,
  type OsTrackId,
  type SoftwareAction,
  type SoftwareCaseId,
  type SoftwareCourseState,
} from '../domain/softwareCourse.ts';
import { useKeyboardNav } from '../hooks/useKeyboardNav.ts';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW_SM,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
  MIN_TAP_TARGET,
  getCartoonPalette,
  type ThemeMode,
} from '../theme/cartoonTokens.ts';

export interface SoftwareCourseScreenProps {
  state: SoftwareCourseState;
  onDispatch: (action: SoftwareAction) => void;
  reducedMotion?: boolean;
  themeMode?: ThemeMode;
  soundEnabled?: boolean;
  keyboardEnabled?: boolean;
  onToggleThemeMode?: () => void;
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
  onStepChange?: (info: { sectionLabel: string; stepBadge: string }) => void;
}

const CASE_LABEL_MAP: Record<SoftwareCaseId, string> = {
  'case-a': '案例 A · 快捷方式不等于卸载',
  'case-b': '案例 B · 启动异常与安全修复',
  'case-c': '案例 C · 常用软件保存与未保存',
  'case-d': '案例 D · 多系统安装卸载与快捷键',
  'case-e': '案例 E · 黑白模式切换与对比度',
  'case-f': '案例 F · 正版查找与防盗版辨识',
};

const WPS_QUICK_CHIPS: ReadonlyArray<{ label: string; snippet: string }> = [
  { label: '+ 第一段：装机先断电', snippet: '\n第一段：装机先断电' },
  { label: '+ 第二段：核对接口', snippet: '\n第二段：核对接口' },
  { label: '+ 第三段：不碰真实系统', snippet: '\n第三段：仅在模拟目录保存' },
];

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
  themeMode = 'light',
  soundEnabled = true,
  keyboardEnabled = true,
  onToggleThemeMode,
  onOpenCoach,
  onContextChange,
  onStepChange,
}: SoftwareCourseScreenProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const palette = getCartoonPalette(themeMode);
  const completion = getSoftwareCourseCompletion(state);
  const [caseDrawerOpen, setCaseDrawerOpen] = useState<boolean>(true);

  const dispatchAction = useCallback(
    (action: SoftwareAction, hapticKind: 'ok' | 'error' | 'info' = 'info') => {
      onDispatch(action);
      triggerHaptic(hapticKind, reducedMotion);
    },
    [onDispatch, reducedMotion]
  );

  const keyboardShortcuts = useMemo(
    () =>
      state.activeCase === 'case-d' && state.caseD.osTrack === 'windows'
        ? [
            {
              key: 'z',
              ctrlOrMeta: true,
              handler: () =>
                dispatchAction({ type: 'practice-os-shortcut', track: 'windows' }, 'ok'),
            },
          ]
        : [],
    [state.activeCase, state.caseD.osTrack, dispatchAction]
  );

  const { getFocusProps, getFocusStyle } = useKeyboardNav({
    enabled: keyboardEnabled,
    shortcuts: keyboardShortcuts,
  });

  useEffect(() => {
    const caseName = CASE_LABEL_MAP[state.activeCase];
    const progressLabel = `${completion.completedCount}/${completion.totalCases}`;
    onContextChange?.({
      stageLabel: `软件修复模拟 · ${caseName}`,
      contextSummary: `完成进度 ${progressLabel}。当前提示：${state.feedback.text}`,
      latestErrorCode: state.feedback.kind === 'error' ? state.activeCase.toUpperCase() : undefined,
      latestErrorText: state.feedback.kind === 'error' ? state.feedback.text : undefined,
    });
    onStepChange?.({
      sectionLabel: caseName,
      stepBadge: progressLabel,
    });
  }, [
    state.activeCase,
    state.feedback,
    completion.completedCount,
    completion.totalCases,
    onContextChange,
    onStepChange,
  ]);

  const caseTabs: ReadonlyArray<{
    id: SoftwareCaseId;
    title: string;
    done: boolean;
  }> = [
    { id: 'case-a', title: '🗂️ A 快捷方式与卸载', done: completion.caseAComplete },
    { id: 'case-b', title: '🔌 B 启动故障修复', done: completion.caseBComplete },
    { id: 'case-c', title: '📝 C 文档保存练习', done: completion.caseCComplete },
    { id: 'case-d', title: '📱 D 多系统对比', done: completion.caseDComplete },
    { id: 'case-e', title: '🌗 E 黑白模式', done: completion.caseEComplete },
    { id: 'case-f', title: '🛡️ F 正版辨识', done: completion.caseFComplete },
  ];

  const simPreviewPalette = getCartoonPalette(state.caseE.simTheme);
  const completedOsCount = countCompletedOsTracks(state.caseD);
  const activeOsDesc = OS_TRACK_DESCRIPTORS[state.caseD.osTrack];
  const activeOsPractice = state.caseD.practicedOsTracks[state.caseD.osTrack];

  return (
    <KeyboardAvoidingView
      style={styles.flexOne}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={[styles.root, { backgroundColor: palette.paperBg }]}
        contentContainerStyle={styles.scrollContent}
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        {/* Persistent Safety Red-Line Banner */}
        <CartoonCard
          tone="danger"
          icon="🔒"
          title="纯内存模拟沙盒声明"
          badge={`完成 ${completion.completedCount}/${completion.totalCases}`}
          themeMode={themeMode}
          headerRight={
            <Pressable
              {...getFocusProps('sw-drawer-toggle')}
              onPress={() => setCaseDrawerOpen((prev) => !prev)}
              accessibilityRole="button"
              accessibilityLabel={caseDrawerOpen ? '收起案例列表' : '展开案例列表'}
              style={({ pressed }) => [
                styles.smallResetBtn,
                { backgroundColor: palette.cardBg, borderColor: palette.ink },
                getFocusStyle('sw-drawer-toggle'),
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.smallResetText, { color: palette.ink }]}>
                {caseDrawerOpen ? '📂 收起案例列表' : '📂 展开案例列表'}
              </Text>
            </Pressable>
          }
        >
          <Text style={[styles.disclaimerText, { color: palette.danger }]}>
            {SOFTWARE_SAFETY_DISCLAIMER}
          </Text>
          <Text style={[styles.metaHint, { color: palette.mutedInk }]}>
            主题：{themeMode === 'dark' ? '深色模式' : '浅色纸感'} ｜ 提示音：
            {soundEnabled ? '开启' : '静音'} ｜ 当前进度：{completion.completedCount}/
            {completion.totalCases} 案例
          </Text>
        </CartoonCard>

        {/* Collapsible Case List Drawer */}
        {caseDrawerOpen ? (
          <CartoonCard
            tone="tray"
            icon="📋"
            title={`案例列表 (${completion.completedCount}/${completion.totalCases})`}
            badge={CASE_LABEL_MAP[state.activeCase]}
            themeMode={themeMode}
          >
            <View style={styles.caseTabRow} accessibilityRole="tablist">
              {caseTabs.map((tab) => {
                const active = state.activeCase === tab.id;
                const focusId = `sw-tab-${tab.id}`;
                return (
                  <Pressable
                    key={tab.id}
                    {...getFocusProps(focusId)}
                    onPress={() => dispatchAction({ type: 'select-case', caseId: tab.id })}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: active }}
                    accessibilityLabel={tab.title}
                    style={({ pressed }) => [
                      styles.caseTabBtn,
                      {
                        backgroundColor: active ? palette.primary : palette.cardBg,
                        borderColor: palette.ink,
                        shadowColor: palette.ink,
                      },
                      getFocusStyle(focusId),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.caseTabText,
                        { color: active ? palette.white : palette.ink },
                      ]}
                    >
                      {tab.done ? '✅ ' : '⏳ '}
                      {tab.title}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </CartoonCard>
        ) : null}

        <MascotBanner
          feedback={state.feedback}
          celebrate={completion.allComplete}
          themeMode={themeMode}
          subtitle={`软件课程完成度：${completion.completedCount}/${completion.totalCases}（仅由亲手模拟操作判定，无跳过）`}
          onAskCoach={() =>
            onOpenCoach({
              stageLabel: '软件课程与系统修复模拟',
              contextSummary: `正在练习 ${state.activeCase}，当前进度 ${completion.completedCount}/${completion.totalCases}。`,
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
                themeMode={themeMode}
              >
                {/* Visual Cartoon Desktop Canvas */}
                <View
                  style={[
                    styles.cartoonCanvas,
                    { backgroundColor: palette.skySoft, borderColor: palette.ink },
                  ]}
                >
                  <View style={styles.desktopRow}>
                    <Pressable
                      {...getFocusProps('case-a-pick')}
                      onPress={() => dispatchAction({ type: 'pick-shortcut' }, 'ok')}
                      accessibilityRole="button"
                      accessibilityLabel="点选桌面示例文档图标"
                      style={({ pressed }) => [
                        styles.desktopTile,
                        {
                          backgroundColor:
                            state.caseA.shortcutStatus === 'picked'
                              ? palette.sun
                              : state.caseA.shortcutStatus === 'recycle-bin'
                                ? palette.trayBg
                                : palette.cardBg,
                          borderColor: palette.ink,
                          shadowColor: palette.ink,
                        },
                        getFocusStyle('case-a-pick'),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={styles.tileEmoji}>
                        {state.caseA.shortcutStatus === 'recycle-bin' ? '👻' : '📄'}
                      </Text>
                      <Text
                        style={[
                          styles.tileTitle,
                          {
                            color:
                              state.caseA.shortcutStatus === 'picked'
                                ? CARTOON_PALETTE.ink
                                : palette.ink,
                          },
                        ]}
                      >
                        {state.caseA.shortcutStatus === 'picked'
                          ? '✋ 已拿起快捷方式'
                          : state.caseA.shortcutStatus === 'recycle-bin'
                            ? '桌面已无图标'
                            : '↗️ 示例文档.lnk'}
                      </Text>
                    </Pressable>

                    <Pressable
                      {...getFocusProps('case-a-bin')}
                      onPress={() => dispatchAction({ type: 'move-shortcut-to-bin' }, 'ok')}
                      accessibilityRole="button"
                      accessibilityLabel="放入模拟回收站"
                      style={({ pressed }) => [
                        styles.desktopTile,
                        {
                          backgroundColor:
                            state.caseA.shortcutStatus === 'picked'
                              ? palette.primarySoft
                              : state.caseA.binEntryStatus === 'invalidated'
                                ? palette.dangerSoft
                                : palette.cardBg,
                          borderColor: palette.ink,
                          shadowColor: palette.ink,
                        },
                        getFocusStyle('case-a-bin'),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={styles.tileEmoji}>🗑️</Text>
                      <Text style={[styles.tileTitle, { color: palette.ink }]}>
                        模拟回收站
                      </Text>
                      <Text style={[styles.tileSub, { color: palette.mutedInk }]}>
                        {state.caseA.shortcutStatus === 'picked'
                          ? '👇 点此放入'
                          : state.caseA.binEntryStatus === 'active'
                            ? '内含快捷方式'
                            : state.caseA.binEntryStatus === 'invalidated'
                              ? '⚠️ 入口已失效'
                              : state.caseA.binEntryStatus === 'cleaned'
                                ? '🧹 已清理'
                                : '空回收站'}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View
                  style={[
                    styles.stateBox,
                    { backgroundColor: palette.cardBg, borderColor: palette.ink },
                  ]}
                >
                  <Text style={[styles.stateLabel, { color: palette.ink }]}>
                    桌面「示例文档」图标状态：
                    {state.caseA.shortcutStatus === 'desktop'
                      ? '📍 在桌面上'
                      : state.caseA.shortcutStatus === 'picked'
                        ? '✋ 已浮起（等待放进回收站）'
                        : state.caseA.shortcutStatus === 'recycle-bin'
                          ? '🗑️ 已在回收站'
                          : '↩️ 已从回收站还原到桌面'}
                  </Text>
                  <Text style={[styles.stateLabel, { color: palette.ink }]}>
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
                  {state.caseA.shortcutStatus === 'picked' ? (
                    <Pressable
                      {...getFocusProps('case-a-cancel-pick')}
                      onPress={() => dispatchAction({ type: 'cancel-pick' })}
                      accessibilityRole="button"
                      accessibilityLabel="放回桌面取消拿起"
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        { backgroundColor: palette.cardBg, borderColor: palette.ink },
                        getFocusStyle('case-a-cancel-pick'),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                        ↩️ 放回桌面
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    {...getFocusProps('case-a-restore')}
                    onPress={() => dispatchAction({ type: 'restore-shortcut' })}
                    accessibilityRole="button"
                    accessibilityLabel="从回收站还原快捷方式（纠错练习）"
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                      getFocusStyle('case-a-restore'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                      ♻️ 从回收站还原（纠错练习）
                    </Text>
                  </Pressable>

                  {state.caseA.binEntryStatus === 'invalidated' ? (
                    <Pressable
                      {...getFocusProps('case-a-clean')}
                      onPress={() => dispatchAction({ type: 'clean-invalid-entry' }, 'ok')}
                      accessibilityRole="button"
                      accessibilityLabel="清理已失效的模拟入口"
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        { backgroundColor: palette.cardBg, borderColor: palette.ink },
                        getFocusStyle('case-a-clean'),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                        🧹 清理已失效入口
                      </Text>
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
                themeMode={themeMode}
                headerRight={
                  <Pressable
                    {...getFocusProps('case-a-reset')}
                    onPress={() => dispatchAction({ type: 'reset-case-a' })}
                    accessibilityRole="button"
                    accessibilityLabel="重置案例 A"
                    style={({ pressed }) => [
                      styles.smallResetBtn,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                      getFocusStyle('case-a-reset'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.smallResetText, { color: palette.ink }]}>🔄 重置</Text>
                  </Pressable>
                }
              >
                <View
                  style={[
                    styles.stateBox,
                    { backgroundColor: palette.cardBg, borderColor: palette.ink },
                  ]}
                >
                  <Text style={[styles.stateLabel, { color: palette.ink }]}>
                    虚拟应用「示例文档」：
                    {state.caseA.appStatus === 'installed'
                      ? '🟢 已安装（即使桌面图标移走，本体依然在此）'
                      : '⚪ 已在模拟环境中卸载'}
                  </Text>
                </View>

                <View style={styles.btnWrapRow}>
                  <Pressable
                    {...getFocusProps('case-a-wrong-remove')}
                    onPress={() => dispatchAction({ type: 'wrong-remove-app-icon' }, 'error')}
                    accessibilityRole="button"
                    accessibilityLabel="误操作：在应用列表点移除图标"
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                      getFocusStyle('case-a-wrong-remove'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                      ❌ 在列表点「移除图标」
                    </Text>
                  </Pressable>

                  <Pressable
                    {...getFocusProps('case-a-uninstall')}
                    onPress={() => dispatchAction({ type: 'request-uninstall' })}
                    accessibilityRole="button"
                    accessibilityLabel="模拟卸载示例文档"
                    style={({ pressed }) => [
                      styles.dangerBtn,
                      { backgroundColor: palette.danger, borderColor: palette.ink },
                      getFocusStyle('case-a-uninstall'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.white }]}>
                      🧹 模拟卸载
                    </Text>
                  </Pressable>
                </View>

                {state.caseA.uninstallConfirmOpen ? (
                  <View
                    style={[
                      styles.confirmBox,
                      { backgroundColor: palette.accentSoft, borderColor: palette.ink },
                    ]}
                  >
                    <Text style={[styles.confirmTitle, { color: palette.ink }]}>
                      模拟确认：仅移除虚拟列表里的「示例文档」，绝不触碰真实系统。
                    </Text>
                    <View style={styles.btnWrapRow}>
                      <Pressable
                        {...getFocusProps('case-a-confirm-uninstall')}
                        onPress={() => dispatchAction({ type: 'confirm-uninstall' }, 'ok')}
                        accessibilityRole="button"
                        accessibilityLabel="确认模拟卸载"
                        style={({ pressed }) => [
                          styles.primaryBtn,
                          { backgroundColor: palette.primary, borderColor: palette.ink },
                          getFocusStyle('case-a-confirm-uninstall'),
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={[styles.primaryBtnText, { color: palette.white }]}>
                          ✅ 确认模拟卸载
                        </Text>
                      </Pressable>
                      <Pressable
                        {...getFocusProps('case-a-cancel-uninstall')}
                        onPress={() => dispatchAction({ type: 'cancel-uninstall' })}
                        accessibilityRole="button"
                        accessibilityLabel="取消卸载"
                        style={({ pressed }) => [
                          styles.secondaryBtn,
                          { backgroundColor: palette.cardBg, borderColor: palette.ink },
                          getFocusStyle('case-a-cancel-uninstall'),
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>取消</Text>
                      </Pressable>
                    </View>
                  </View>
                ) : null}

                {/* Comprehension Check (Non-gating) */}
                <View
                  style={[
                    styles.quizBox,
                    { backgroundColor: palette.paperBg, borderColor: palette.ink },
                  ]}
                >
                  <Text style={[styles.quizTitle, { color: palette.ink }]}>
                    💡 补充复核问答（仅助理解，不替代操作也不计入通关）：移除桌面快捷方式后，应用本身还在吗？
                  </Text>
                  <View style={styles.btnWrapRow}>
                    <Pressable
                      {...getFocusProps('case-a-quiz-yes')}
                      onPress={() =>
                        dispatchAction({ type: 'answer-quiz', answer: 'still-installed' }, 'ok')
                      }
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        {
                          backgroundColor:
                            state.caseA.quizAnswer === 'still-installed'
                              ? palette.sun
                              : palette.cardBg,
                          borderColor: palette.ink,
                        },
                        getFocusStyle('case-a-quiz-yes'),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text
                        style={[
                          styles.secondaryBtnText,
                          {
                            color:
                              state.caseA.quizAnswer === 'still-installed'
                                ? CARTOON_PALETTE.ink
                                : palette.ink,
                          },
                        ]}
                      >
                        仍在（需要去应用列表卸载）
                      </Text>
                    </Pressable>
                    <Pressable
                      {...getFocusProps('case-a-quiz-no')}
                      onPress={() =>
                        dispatchAction({ type: 'answer-quiz', answer: 'uninstalled' }, 'error')
                      }
                      accessibilityRole="button"
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        {
                          backgroundColor:
                            state.caseA.quizAnswer === 'uninstalled'
                              ? palette.dangerSoft
                              : palette.cardBg,
                          borderColor: palette.ink,
                        },
                        getFocusStyle('case-a-quiz-no'),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                        已经自动卸载了
                      </Text>
                    </Pressable>
                  </View>
                  {state.caseA.quizFeedback ? (
                    <Text style={[styles.quizFeedback, { color: palette.primary }]}>
                      {state.caseA.quizFeedback}
                    </Text>
                  ) : null}
                </View>

                <View style={[styles.logBox, { backgroundColor: palette.trayBg }]}>
                  {state.caseA.logs.slice(-3).map((line, i) => (
                    <Text key={i} style={[styles.logLine, { color: palette.mutedInk }]}>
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
                themeMode={themeMode}
                headerRight={
                  <Pressable
                    {...getFocusProps('case-b-reset')}
                    onPress={() => dispatchAction({ type: 'reset-case-b' })}
                    accessibilityRole="button"
                    accessibilityLabel="重置案例 B"
                    style={({ pressed }) => [
                      styles.smallResetBtn,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                      getFocusStyle('case-b-reset'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.smallResetText, { color: palette.ink }]}>🔄 重置</Text>
                  </Pressable>
                }
              >
                {/* Visual Cartoon PC Host + Glowing Power Button + Plugged USB Stick */}
                <View
                  style={[
                    styles.cartoonCanvas,
                    { backgroundColor: palette.trayBg, borderColor: palette.ink },
                  ]}
                >
                  <View style={styles.chassisRow}>
                    <View
                      style={[
                        styles.chassisBox,
                        { backgroundColor: palette.cardBg, borderColor: palette.ink },
                      ]}
                    >
                      <Text style={[styles.tileTitle, { color: palette.ink }]}>🖥️ 模拟主机箱</Text>
                      <Pressable
                        {...getFocusProps('case-b-power')}
                        onPress={() => dispatchAction({ type: 'press-power' }, 'ok')}
                        accessibilityRole="button"
                        accessibilityLabel="按虚拟电源键开机"
                        style={({ pressed }) => [
                          styles.powerGlowBtn,
                          {
                            backgroundColor: state.caseB.powerOn
                              ? palette.primary
                              : palette.sunSoft,
                            borderColor: palette.ink,
                            shadowColor: palette.ink,
                          },
                          getFocusStyle('case-b-power'),
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text
                          style={[
                            styles.powerGlowText,
                            { color: state.caseB.powerOn ? palette.white : palette.ink },
                          ]}
                        >
                          {state.caseB.powerOn ? '⏻ 电源灯亮' : '⏻ 电源键（点此开机）'}
                        </Text>
                      </Pressable>
                    </View>

                    <Pressable
                      {...getFocusProps('case-b-usb')}
                      onPress={() =>
                        dispatchAction(
                          { type: 'unplug-usb' },
                          state.caseB.usbInserted ? 'ok' : 'error'
                        )
                      }
                      accessibilityRole="button"
                      accessibilityLabel="点击机箱外插着的虚拟 U 盘把它拔掉"
                      style={({ pressed }) => [
                        styles.usbStickBtn,
                        {
                          backgroundColor: state.caseB.usbInserted
                            ? palette.accent
                            : palette.cardBg,
                          borderColor: palette.ink,
                          shadowColor: palette.ink,
                        },
                        getFocusStyle('case-b-usb'),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={styles.tileEmoji}>
                        {state.caseB.usbInserted ? '🔌' : '⭕'}
                      </Text>
                      <Text
                        style={[
                          styles.tileTitle,
                          { color: state.caseB.usbInserted ? palette.white : palette.ink },
                        ]}
                      >
                        {state.caseB.usbInserted ? 'U盘（点此拔出）' : 'USB 接口已空'}
                      </Text>
                    </Pressable>
                  </View>
                </View>

                <View
                  style={[
                    styles.stateBox,
                    { backgroundColor: palette.cardBg, borderColor: palette.ink },
                  ]}
                >
                  <Text style={[styles.stateLabel, { color: palette.ink }]}>
                    电源键：{state.caseB.powerOn ? '🟢 电源灯亮起' : '⚪ 电源熄灭'}
                  </Text>
                  <Text style={[styles.stateLabel, { color: palette.ink }]}>
                    外接 USB 接口：
                    {state.caseB.usbInserted
                      ? '💾 插着「干扰启动的模拟 U 盘」'
                      : '⭕ 接口已空出（外设已移除）'}
                  </Text>
                </View>

                <View style={styles.btnWrapRow}>
                  <Pressable
                    {...getFocusProps('case-b-back')}
                    onPress={() => dispatchAction({ type: 'step-back-case-b' })}
                    accessibilityRole="button"
                    accessibilityLabel="退回上一步"
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                      getFocusStyle('case-b-back'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                      ↩️ 退回上一步
                    </Text>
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
                themeMode={themeMode}
              >
                <View
                  style={[
                    styles.virtualMonitor,
                    {
                      backgroundColor:
                        state.caseB.screen === 'boot-error' ||
                        state.caseB.screen === 'startup-repair-failed'
                          ? '#194A8A'
                          : state.caseB.screen === 'recovered'
                            ? '#1E3A2D'
                            : '#1B1D24',
                      borderColor: palette.ink,
                    },
                  ]}
                >
                  <Text style={[styles.monitorScreenText, { color: palette.white }]}>
                    {state.caseB.screen === 'off'
                      ? '⬛ 屏幕未点亮（请点击左侧机箱上的「⏻ 电源键」开机）'
                      : state.caseB.screen === 'boot-error'
                        ? '🟦 【模拟 Windows 恢复蓝屏】自动修复未能启动你的电脑，请点「高级选项」'
                        : state.caseB.screen === 'advanced-options'
                          ? '⚙️ 【高级选项】请选择排查工具（例如：启动修复）'
                          : state.caseB.screen === 'startup-repair-failed'
                            ? '⚠️ 【启动修复失败（预设）】请拔除机箱外接 U 盘后点「重新启动」'
                            : state.caseB.screen === 'boot-menu'
                              ? '🟩 【模拟启动菜单】外设干扰已消除，可点击「正常启动」'
                              : '🎉 【模拟恢复完成】已进入安全教学桌面（仅假设案例，非真实维修保证）'}
                  </Text>
                </View>

                <View style={styles.btnWrapRow}>
                  <Pressable
                    {...getFocusProps('case-b-card')}
                    onPress={() => dispatchAction({ type: 'toggle-error-card' })}
                    accessibilityRole="button"
                    accessibilityLabel="查看错误提示说明卡片"
                    style={({ pressed }) => [
                      styles.secondaryBtn,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                      getFocusStyle('case-b-card'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                      {state.caseB.errorCardExpanded
                        ? '📖 收起说明卡片'
                        : '📖 看错误提示卡片（可选）'}
                    </Text>
                  </Pressable>

                  <Pressable
                    {...getFocusProps('case-b-adv')}
                    onPress={() => dispatchAction({ type: 'open-advanced-options' }, 'ok')}
                    accessibilityRole="button"
                    accessibilityLabel="进入高级选项"
                    style={({ pressed }) => [
                      styles.actionBtn,
                      { backgroundColor: palette.sunSoft, borderColor: palette.ink },
                      getFocusStyle('case-b-adv'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.actionBtnText, { color: palette.ink }]}>
                      ⚙️ 高级选项
                    </Text>
                  </Pressable>

                  <Pressable
                    {...getFocusProps('case-b-repair')}
                    onPress={() => dispatchAction({ type: 'run-startup-repair' })}
                    accessibilityRole="button"
                    accessibilityLabel="执行启动修复"
                    style={({ pressed }) => [
                      styles.actionBtn,
                      { backgroundColor: palette.sunSoft, borderColor: palette.ink },
                      getFocusStyle('case-b-repair'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.actionBtnText, { color: palette.ink }]}>
                      🔧 启动修复
                    </Text>
                  </Pressable>

                  <Pressable
                    {...getFocusProps('case-b-restart')}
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
                      { backgroundColor: palette.primary, borderColor: palette.ink },
                      getFocusStyle('case-b-restart'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.white }]}>
                      🔁 重新启动
                    </Text>
                  </Pressable>

                  {state.caseB.screen === 'boot-menu' ? (
                    <Pressable
                      {...getFocusProps('case-b-normal-boot')}
                      onPress={() => dispatchAction({ type: 'select-normal-boot' }, 'ok')}
                      accessibilityRole="button"
                      accessibilityLabel="选择正常启动"
                      style={({ pressed }) => [
                        styles.primaryBtn,
                        { backgroundColor: palette.primary, borderColor: palette.ink },
                        getFocusStyle('case-b-normal-boot'),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={[styles.primaryBtnText, { color: palette.white }]}>
                        ✨ 正常启动
                      </Text>
                    </Pressable>
                  ) : null}

                  <Pressable
                    {...getFocusProps('case-b-help')}
                    onPress={() => dispatchAction({ type: 'toggle-help' })}
                    accessibilityRole="button"
                    accessibilityLabel="停止操作并寻求专业帮助"
                    style={({ pressed }) => [
                      styles.dangerBtn,
                      { backgroundColor: palette.danger, borderColor: palette.ink },
                      getFocusStyle('case-b-help'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.white }]}>
                      🆘 不要继续 / 寻求帮助
                    </Text>
                  </Pressable>
                </View>

                {state.caseB.errorCardExpanded ? (
                  <View
                    style={[
                      styles.quizBox,
                      { backgroundColor: palette.paperBg, borderColor: palette.ink },
                    ]}
                  >
                    <Text style={[styles.quizTitle, { color: palette.ink }]}>
                      💡 说明卡片：开机时如果插着未引导成功的 U 盘，电脑可能优先尝试从 U 盘启动导致报错。阅读说明不会自动通关，请亲自操作。
                    </Text>
                  </View>
                ) : null}

                {state.caseB.helpVisible ? (
                  <View
                    style={[
                      styles.confirmBox,
                      { backgroundColor: palette.accentSoft, borderColor: palette.ink },
                    ]}
                  >
                    <Text style={[styles.confirmTitle, { color: palette.ink }]}>
                      🆘 安全求助建议：若真实电脑存有重要个人数据、多次启动异常、出现异响或发热异常，请立即停止自助排查，保留现场并咨询可信专业技术人员。
                    </Text>
                  </View>
                ) : null}

                <View style={[styles.logBox, { backgroundColor: palette.trayBg }]}>
                  {state.caseB.logs.slice(-3).map((line, i) => (
                    <Text key={i} style={[styles.logLine, { color: palette.mutedInk }]}>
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
                title="1. WPS 卡通文档编辑器（不写真实磁盘）"
                badge={state.caseC.dirty ? '● 未保存' : '✅ 已保存'}
                themeMode={themeMode}
                headerRight={
                  <Pressable
                    {...getFocusProps('case-c-reset')}
                    onPress={() => dispatchAction({ type: 'reset-case-c' })}
                    accessibilityRole="button"
                    accessibilityLabel="重置案例 C"
                    style={({ pressed }) => [
                      styles.smallResetBtn,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                      getFocusStyle('case-c-reset'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.smallResetText, { color: palette.ink }]}>🔄 重置</Text>
                  </Pressable>
                }
              >
                {/* WPS-style Cartoon Toolbar */}
                <View
                  style={[
                    styles.wpsToolbar,
                    { backgroundColor: palette.trayBg, borderColor: palette.ink },
                  ]}
                >
                  <Pressable
                    {...getFocusProps('case-c-toolbar-save')}
                    onPress={() => dispatchAction({ type: 'open-save-dialog' })}
                    accessibilityRole="button"
                    accessibilityLabel="工具栏保存图标"
                    style={({ pressed }) => [
                      styles.wpsToolBtn,
                      { backgroundColor: palette.primary, borderColor: palette.ink },
                      getFocusStyle('case-c-toolbar-save'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.white }]}>💾 保存</Text>
                  </Pressable>
                  <View
                    style={[
                      styles.wpsStatusPill,
                      {
                        backgroundColor: state.caseC.dirty
                          ? palette.dangerSoft
                          : palette.primarySoft,
                        borderColor: palette.ink,
                      },
                    ]}
                  >
                    <Text
                      style={[
                        styles.wpsStatusText,
                        { color: state.caseC.dirty ? palette.danger : palette.primary },
                      ]}
                    >
                      {state.caseC.dirty ? '● 未保存' : '✅ 已保存'}
                    </Text>
                  </View>
                  <Text style={[styles.metaHint, { color: palette.mutedInk }]}>
                    WPS 模拟栏 · 仅写内存
                  </Text>
                </View>

                <Text style={[styles.helperText, { color: palette.mutedInk }]}>
                  操作闭环：① 编辑或点快捷词条 → ② 点「💾 保存」存进虚拟文件夹 → ③ 再改写一个词，观察红点「● 未保存」重新亮起。
                </Text>

                {/* Touch Soft-Keyboard Quick-Insert Chips */}
                <View style={styles.btnWrapRow}>
                  {WPS_QUICK_CHIPS.map((chip, idx) => {
                    const focusId = `case-c-chip-${idx}`;
                    return (
                      <Pressable
                        key={chip.label}
                        {...getFocusProps(focusId)}
                        onPress={() =>
                          dispatchAction(
                            {
                              type: 'edit-doc',
                              content: `${state.caseC.content}${chip.snippet}`,
                            },
                            'info'
                          )
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`插入快捷词条 ${chip.label}`}
                        style={({ pressed }) => [
                          styles.secondaryBtn,
                          { backgroundColor: palette.skySoft, borderColor: palette.ink },
                          getFocusStyle(focusId),
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                          {chip.label}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <TextInput
                  value={state.caseC.content}
                  onChangeText={(text) => onDispatch({ type: 'edit-doc', content: text })}
                  multiline
                  accessibilityLabel="模拟文档正文输入框"
                  placeholder="请输入示例笔记内容..."
                  placeholderTextColor={palette.mutedInk}
                  style={[
                    styles.docInput,
                    {
                      backgroundColor: palette.cardBg,
                      borderColor: palette.ink,
                      color: palette.ink,
                    },
                  ]}
                />

                {state.caseC.saveDialogOpen ? (
                  <View
                    style={[
                      styles.confirmBox,
                      { backgroundColor: palette.accentSoft, borderColor: palette.ink },
                    ]}
                  >
                    <Text style={[styles.confirmTitle, { color: palette.ink }]}>
                      📁 选择虚拟保存文件夹并确认文件名
                    </Text>
                    <View style={styles.btnWrapRow}>
                      {SOFTWARE_FOLDERS.map((folder) => {
                        const selected = state.caseC.selectedFolder === folder;
                        const focusId = `case-c-folder-${folder}`;
                        return (
                          <Pressable
                            key={folder}
                            {...getFocusProps(focusId)}
                            onPress={() => dispatchAction({ type: 'select-folder', folder })}
                            accessibilityRole="button"
                            accessibilityState={{ selected }}
                            style={({ pressed }) => [
                              styles.secondaryBtn,
                              {
                                backgroundColor: selected ? palette.sun : palette.cardBg,
                                borderColor: palette.ink,
                              },
                              getFocusStyle(focusId),
                              pressed ? styles.btnPressed : null,
                            ]}
                          >
                            <Text
                              style={[
                                styles.secondaryBtnText,
                                { color: selected ? CARTOON_PALETTE.ink : palette.ink },
                              ]}
                            >
                              📂 {folder}
                            </Text>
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
                      placeholderTextColor={palette.mutedInk}
                      style={[
                        styles.nameInput,
                        {
                          backgroundColor: palette.cardBg,
                          borderColor: palette.ink,
                          color: palette.ink,
                        },
                      ]}
                    />
                    <View style={styles.btnWrapRow}>
                      <Pressable
                        {...getFocusProps('case-c-confirm-save')}
                        onPress={() => dispatchAction({ type: 'confirm-save' }, 'ok')}
                        accessibilityRole="button"
                        accessibilityLabel="确认模拟保存"
                        style={({ pressed }) => [
                          styles.primaryBtn,
                          { backgroundColor: palette.primary, borderColor: palette.ink },
                          getFocusStyle('case-c-confirm-save'),
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={[styles.primaryBtnText, { color: palette.white }]}>
                          ✅ 确认保存
                        </Text>
                      </Pressable>
                      <Pressable
                        {...getFocusProps('case-c-cancel-save')}
                        onPress={() => dispatchAction({ type: 'close-save-dialog' })}
                        accessibilityRole="button"
                        accessibilityLabel="关闭保存面板"
                        style={({ pressed }) => [
                          styles.secondaryBtn,
                          { backgroundColor: palette.cardBg, borderColor: palette.ink },
                          getFocusStyle('case-c-cancel-save'),
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>取消</Text>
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
                themeMode={themeMode}
              >
                {state.caseC.virtualFiles.length === 0 ? (
                  <Text style={[styles.helperText, { color: palette.mutedInk }]}>
                    当前还没有保存过虚拟文件。点击左侧工具栏「💾 保存」试试（完全不写入真实磁盘）。
                  </Text>
                ) : (
                  state.caseC.virtualFiles.map((vf) => (
                    <View
                      key={vf.id}
                      style={[
                        styles.fileCard,
                        { backgroundColor: palette.primarySoft, borderColor: palette.ink },
                      ]}
                    >
                      <Text style={[styles.fileTitle, { color: palette.ink }]}>
                        📄 {vf.folder}/{vf.name}
                      </Text>
                      <Text
                        style={[styles.fileSnippet, { color: palette.mutedInk }]}
                        numberOfLines={2}
                      >
                        {vf.content}
                      </Text>
                    </View>
                  ))
                )}

                <View
                  style={[
                    styles.quizBox,
                    { backgroundColor: palette.paperBg, borderColor: palette.ink },
                  ]}
                >
                  <Text style={[styles.quizTitle, { color: palette.ink }]}>
                    通关校验状态：
                    {completion.caseCComplete
                      ? '✅ 已达成（保存一次并再次修改触发未保存）'
                      : '⏳ 请先保存一次，再修改一个词'}
                  </Text>
                </View>
              </CartoonCard>
            </View>
          </View>
        ) : null}

        {/* CASE D: Multi-OS Install/Uninstall & Shortcuts */}
        {state.activeCase === 'case-d' ? (
          <View style={[styles.twoCol, isWide ? styles.twoColWide : null]}>
            <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
              <CartoonCard
                tone="sky"
                icon="📱"
                title="1. 多系统轨道选择（Windows / Android / iOS）"
                badge={`已练成 ${completedOsCount}/2 个系统`}
                themeMode={themeMode}
                headerRight={
                  <Pressable
                    {...getFocusProps('case-d-reset')}
                    onPress={() => dispatchAction({ type: 'reset-case-d' })}
                    accessibilityRole="button"
                    accessibilityLabel="重置案例 D"
                    style={({ pressed }) => [
                      styles.smallResetBtn,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                      getFocusStyle('case-d-reset'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.smallResetText, { color: palette.ink }]}>🔄 重置</Text>
                  </Pressable>
                }
              >
                <View style={styles.btnWrapRow}>
                  {(['windows', 'android', 'ios'] as ReadonlyArray<OsTrackId>).map((trackId) => {
                    const desc = OS_TRACK_DESCRIPTORS[trackId];
                    const p = state.caseD.practicedOsTracks[trackId];
                    const done = p.shortcut && p.uninstall;
                    const active = state.caseD.osTrack === trackId;
                    const focusId = `case-d-track-${trackId}`;
                    return (
                      <Pressable
                        key={trackId}
                        {...getFocusProps(focusId)}
                        onPress={() => dispatchAction({ type: 'select-os-track', track: trackId })}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        style={({ pressed }) => [
                          styles.caseTabBtn,
                          {
                            backgroundColor: active ? palette.primary : palette.cardBg,
                            borderColor: palette.ink,
                          },
                          getFocusStyle(focusId),
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text
                          style={[
                            styles.caseTabText,
                            { color: active ? palette.white : palette.ink },
                          ]}
                        >
                          {done ? '✅ ' : '⏳ '}
                          {desc.title}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>

                <View
                  style={[
                    styles.stateBox,
                    { backgroundColor: palette.cardBg, borderColor: palette.ink, marginTop: 10 },
                  ]}
                >
                  <Text style={[styles.stateLabel, { color: palette.ink }]}>
                    当前轨道：{activeOsDesc.title}
                  </Text>
                  <Text style={[styles.metaHint, { color: palette.mutedInk }]}>
                    快捷键差异：{activeOsDesc.shortcutTip}
                  </Text>
                  <Text style={[styles.metaHint, { color: palette.mutedInk }]}>
                    卸载差异：{activeOsDesc.uninstallTip}
                  </Text>
                  <Text style={[styles.metaHint, { color: palette.primary }]}>
                    {activeOsDesc.systemNote}
                  </Text>
                </View>
              </CartoonCard>
            </View>

            <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
              <CartoonCard
                tone="sun"
                icon="⌨️"
                title={`2. 实操演练：${activeOsDesc.title}`}
                badge={
                  activeOsPractice.shortcut && activeOsPractice.uninstall
                    ? '✅ 本系统已达标'
                    : '⏳ 待演练'
                }
                themeMode={themeMode}
              >
                <Text style={[styles.helperText, { color: palette.mutedInk }]}>
                  {state.caseD.osTrack === 'windows'
                    ? '在 Windows 轨道中，既可点击下方按钮，也可按 Web 外接键盘 Ctrl+Z / Cmd+Z 触发快捷键演练！'
                    : '请分别点按下方两项演练，对比不同系统的手势与卸载流程。'}
                </Text>

                <View style={styles.btnWrapRow}>
                  <Pressable
                    {...getFocusProps('case-d-shortcut')}
                    onPress={() => dispatchAction({ type: 'practice-os-shortcut' }, 'ok')}
                    accessibilityRole="button"
                    accessibilityLabel={`演练 ${activeOsDesc.shortcutLabel}`}
                    style={({ pressed }) => [
                      styles.actionBtn,
                      {
                        backgroundColor: activeOsPractice.shortcut
                          ? palette.primarySoft
                          : palette.sunSoft,
                        borderColor: palette.ink,
                      },
                      getFocusStyle('case-d-shortcut'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.actionBtnText, { color: palette.ink }]}>
                      {activeOsPractice.shortcut ? '✅ ' : '⌨️ '}
                      演练：{activeOsDesc.shortcutLabel}
                    </Text>
                  </Pressable>

                  <Pressable
                    {...getFocusProps('case-d-uninstall')}
                    onPress={() => dispatchAction({ type: 'practice-os-uninstall' }, 'ok')}
                    accessibilityRole="button"
                    accessibilityLabel={`演练 ${activeOsDesc.uninstallLabel}`}
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      {
                        backgroundColor: activeOsPractice.uninstall
                          ? palette.primary
                          : palette.accent,
                        borderColor: palette.ink,
                      },
                      getFocusStyle('case-d-uninstall'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.white }]}>
                      {activeOsPractice.uninstall ? '✅ ' : '🧹 '}
                      演练：{activeOsDesc.uninstallLabel}
                    </Text>
                  </Pressable>
                </View>

                <View style={[styles.logBox, { backgroundColor: palette.trayBg }]}>
                  {state.caseD.logs.slice(-3).map((line, i) => (
                    <Text key={i} style={[styles.logLine, { color: palette.mutedInk }]}>
                      • {line}
                    </Text>
                  ))}
                </View>
              </CartoonCard>
            </View>
          </View>
        ) : null}

        {/* CASE E: Dark / Light Mode & Contrast */}
        {state.activeCase === 'case-e' ? (
          <View style={[styles.twoCol, isWide ? styles.twoColWide : null]}>
            <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
              <CartoonCard
                tone="default"
                icon="🌗"
                title="1. 黑白模式（深浅色主题）体验台"
                badge={state.caseE.hasToggledTheme ? '✅ 已亲手切换' : '⏳ 待切换体验'}
                themeMode={themeMode}
                headerRight={
                  <Pressable
                    {...getFocusProps('case-e-reset')}
                    onPress={() => dispatchAction({ type: 'reset-case-e' })}
                    accessibilityRole="button"
                    accessibilityLabel="重置案例 E"
                    style={({ pressed }) => [
                      styles.smallResetBtn,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                      getFocusStyle('case-e-reset'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.smallResetText, { color: palette.ink }]}>🔄 重置</Text>
                  </Pressable>
                }
              >
                <View
                  style={[
                    styles.simPreviewCard,
                    {
                      backgroundColor: simPreviewPalette.paperBg,
                      borderColor: simPreviewPalette.ink,
                    },
                  ]}
                >
                  <Text style={[styles.tileTitle, { color: simPreviewPalette.ink }]}>
                    {state.caseE.simTheme === 'dark'
                      ? '🌙 模拟深色模式预览（暗底浅字，夜间更柔和）'
                      : '☀️ 模拟浅色纸感预览（亮底深字，日间更通透）'}
                  </Text>
                  <Text style={[styles.metaHint, { color: simPreviewPalette.mutedInk }]}>
                    不管是浅色还是深色模式，关键是文字与背景保持足够高的对比度。
                  </Text>
                </View>

                <View style={styles.btnWrapRow}>
                  <Pressable
                    {...getFocusProps('case-e-toggle-sim')}
                    onPress={() => dispatchAction({ type: 'toggle-sim-theme' }, 'ok')}
                    accessibilityRole="button"
                    accessibilityLabel="切换模拟黑白模式"
                    style={({ pressed }) => [
                      styles.primaryBtn,
                      { backgroundColor: palette.primary, borderColor: palette.ink },
                      getFocusStyle('case-e-toggle-sim'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.primaryBtnText, { color: palette.white }]}>
                      🌓 切换模拟黑白模式
                    </Text>
                  </Pressable>

                  {onToggleThemeMode ? (
                    <Pressable
                      {...getFocusProps('case-e-sync-global')}
                      onPress={onToggleThemeMode}
                      accessibilityRole="button"
                      accessibilityLabel="同步全局黑白模式"
                      style={({ pressed }) => [
                        styles.secondaryBtn,
                        { backgroundColor: palette.cardBg, borderColor: palette.ink },
                        getFocusStyle('case-e-sync-global'),
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                        🔄 同步全局黑白模式
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </CartoonCard>
            </View>

            <View style={[styles.colPane, isWide ? styles.colHalf : null]}>
              <CartoonCard
                tone="sun"
                icon="👁️"
                title="2. 对比度可读性辨识"
                badge={state.caseE.contrastVerified ? '✅ 已识别高对比' : '⏳ 请选清晰样式'}
                themeMode={themeMode}
              >
                <Text style={[styles.helperText, { color: palette.mutedInk }]}>
                  请点选下面两张卡片中文字最清晰、护眼且不易看花的那一张：
                </Text>

                <View style={styles.btnWrapRow}>
                  <Pressable
                    {...getFocusProps('case-e-high')}
                    onPress={() =>
                      dispatchAction(
                        { type: 'verify-contrast-readability', choice: 'high-contrast' },
                        'ok'
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel="选择高对比度清晰样本"
                    style={({ pressed }) => [
                      styles.contrastCard,
                      { backgroundColor: '#FAF5E8', borderColor: palette.ink },
                      getFocusStyle('case-e-high'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.tileTitle, { color: '#1F1C17' }]}>
                      ✅ 样本 A：深墨黑字 + 暖纸白底
                    </Text>
                    <Text style={[styles.metaHint, { color: '#3B352C' }]}>
                      高对比度：轮廓分明，长时间阅读也不累眼
                    </Text>
                  </Pressable>

                  <Pressable
                    {...getFocusProps('case-e-low')}
                    onPress={() =>
                      dispatchAction(
                        { type: 'verify-contrast-readability', choice: 'low-contrast' },
                        'error'
                      )
                    }
                    accessibilityRole="button"
                    accessibilityLabel="选择低对比度模糊样本"
                    style={({ pressed }) => [
                      styles.contrastCard,
                      { backgroundColor: '#D8D8D8', borderColor: palette.ink },
                      getFocusStyle('case-e-low'),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.tileTitle, { color: '#B4B4B4' }]}>
                      样本 B：浅灰字 + 浅灰底
                    </Text>
                    <Text style={[styles.metaHint, { color: '#AEAEAE' }]}>
                      低对比度：文字发虚，容易疲劳且看不清
                    </Text>
                  </Pressable>
                </View>

                <View style={[styles.logBox, { backgroundColor: palette.trayBg }]}>
                  {state.caseE.logs.slice(-3).map((line, i) => (
                    <Text key={i} style={[styles.logLine, { color: palette.mutedInk }]}>
                      • {line}
                    </Text>
                  ))}
                </View>
              </CartoonCard>
            </View>
          </View>
        ) : null}

        {/* CASE F: Official vs Pirated Download Check */}
        {state.activeCase === 'case-f' ? (
          <CartoonCard
            tone="primary"
            icon="🛡️"
            title="正版软件查找与防盗版陷阱辨识"
            badge={state.caseF.verifiedOfficial ? '✅ 已选正版官方源' : '⏳ 待辨识渠道'}
            themeMode={themeMode}
            headerRight={
              <Pressable
                {...getFocusProps('case-f-reset')}
                onPress={() => dispatchAction({ type: 'reset-case-f' })}
                accessibilityRole="button"
                accessibilityLabel="重置案例 F"
                style={({ pressed }) => [
                  styles.smallResetBtn,
                  { backgroundColor: palette.cardBg, borderColor: palette.ink },
                  getFocusStyle('case-f-reset'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.smallResetText, { color: palette.ink }]}>🔄 重置</Text>
              </Pressable>
            }
          >
            <Text style={[styles.helperText, { color: palette.mutedInk }]}>
              搜索软件时常见 4 类结果：请先点「🔍 检查详情」看域名与特征，再点「选择此渠道」验证哪个才是可信正版源！
            </Text>

            <View style={styles.channelList}>
              {SOFTWARE_DOWNLOAD_CHANNELS.map((ch) => {
                const inspected = state.caseF.inspectedIds.includes(ch.id);
                const selected = state.caseF.selectedChannelId === ch.id;
                const inspectFocusId = `case-f-inspect-${ch.id}`;
                const selectFocusId = `case-f-select-${ch.id}`;
                return (
                  <View
                    key={ch.id}
                    style={[
                      styles.channelCard,
                      {
                        backgroundColor:
                          selected && ch.isOfficial
                            ? palette.primarySoft
                            : selected && !ch.isOfficial
                              ? palette.dangerSoft
                              : palette.cardBg,
                        borderColor: palette.ink,
                      },
                    ]}
                  >
                    <Text style={[styles.tileTitle, { color: palette.ink }]}>{ch.title}</Text>
                    <Text style={[styles.metaHint, { color: palette.mutedInk }]}>
                      来源线索：{ch.sourceHint}
                    </Text>
                    {inspected ? (
                      <Text style={[styles.metaHint, { color: palette.ink }]}>
                        🔍 详情：{ch.summary}（{ch.riskWarning}）
                      </Text>
                    ) : null}
                    <View style={styles.btnWrapRow}>
                      <Pressable
                        {...getFocusProps(inspectFocusId)}
                        onPress={() =>
                          dispatchAction(
                            { type: 'inspect-download-channel', channelId: ch.id },
                            'info'
                          )
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`检查渠道 ${ch.title}`}
                        style={({ pressed }) => [
                          styles.secondaryBtn,
                          { backgroundColor: palette.trayBg, borderColor: palette.ink },
                          getFocusStyle(inspectFocusId),
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={[styles.secondaryBtnText, { color: palette.ink }]}>
                          🔍 {inspected ? '已检查' : '检查详情'}
                        </Text>
                      </Pressable>

                      <Pressable
                        {...getFocusProps(selectFocusId)}
                        onPress={() =>
                          dispatchAction(
                            { type: 'select-official-channel', channelId: ch.id },
                            ch.isOfficial ? 'ok' : 'error'
                          )
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`选择渠道 ${ch.title}`}
                        style={({ pressed }) => [
                          styles.primaryBtn,
                          {
                            backgroundColor: ch.isOfficial ? palette.primary : palette.accent,
                            borderColor: palette.ink,
                          },
                          getFocusStyle(selectFocusId),
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={[styles.primaryBtnText, { color: palette.white }]}>
                          ✅ 选择此渠道
                        </Text>
                      </Pressable>
                    </View>
                  </View>
                );
              })}
            </View>

            <View style={[styles.logBox, { backgroundColor: palette.trayBg }]}>
              {state.caseF.logs.slice(-3).map((line, i) => (
                <Text key={i} style={[styles.logLine, { color: palette.mutedInk }]}>
                  • {line}
                </Text>
              ))}
            </View>
          </CartoonCard>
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
  metaHint: {
    fontSize: 12,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
    lineHeight: 18,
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
  caseTabText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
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
  cartoonCanvas: {
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: CARTOON_SPACING.sm,
    marginBottom: CARTOON_SPACING.sm,
  },
  desktopRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.sm,
    justifyContent: 'space-between',
  },
  desktopTile: {
    flex: 1,
    minWidth: 130,
    minHeight: 88,
    padding: CARTOON_SPACING.sm,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderRadius: CARTOON_RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    ...CARTOON_HARD_SHADOW_SM,
  },
  tileEmoji: {
    fontSize: 26,
  },
  tileTitle: {
    fontSize: 13,
    fontWeight: '900',
    textAlign: 'center',
  },
  tileSub: {
    fontSize: 11,
    fontWeight: '700',
    textAlign: 'center',
  },
  chassisRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.sm,
    alignItems: 'stretch',
  },
  chassisBox: {
    flex: 1,
    minWidth: 160,
    padding: CARTOON_SPACING.sm,
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.md,
    gap: 8,
    alignItems: 'center',
  },
  powerGlowBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderRadius: CARTOON_RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  powerGlowText: {
    fontSize: 13,
    fontWeight: '900',
  },
  usbStickBtn: {
    minWidth: 120,
    minHeight: MIN_TAP_TARGET,
    padding: CARTOON_SPACING.sm,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 4,
    ...CARTOON_HARD_SHADOW_SM,
  },
  wpsToolbar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: CARTOON_SPACING.sm,
    padding: CARTOON_SPACING.xs,
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.md,
    marginBottom: CARTOON_SPACING.sm,
  },
  wpsToolBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  wpsStatusPill: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.pill,
  },
  wpsStatusText: {
    fontSize: 12,
    fontWeight: '900',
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
    marginTop: CARTOON_SPACING.sm,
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
  simPreviewCard: {
    padding: CARTOON_SPACING.md,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderRadius: CARTOON_RADIUS.md,
    gap: 6,
  },
  contrastCard: {
    flex: 1,
    minWidth: 160,
    minHeight: MIN_TAP_TARGET,
    padding: CARTOON_SPACING.sm,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderRadius: CARTOON_RADIUS.md,
    gap: 4,
    ...CARTOON_HARD_SHADOW_SM,
  },
  channelList: {
    gap: CARTOON_SPACING.sm,
  },
  channelCard: {
    padding: CARTOON_SPACING.sm,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderRadius: CARTOON_RADIUS.md,
    gap: 4,
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
