import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import {
  COACH_PROVIDER_LABELS,
  createCoach,
  type CoachProviderId,
  type CoachStats,
} from './src/ai/coach.ts';
import { CoachModal } from './src/components/CoachModal.tsx';
import { InventorDrawer } from './src/components/InventorDrawer.tsx';
import { type InventorTopicId } from './src/domain/inventors.ts';
import {
  PLATFORM_MODULES,
  applyPlatformAction,
  createPlatformSession,
  type ModuleProgressSummary,
  type PlatformAction,
  type PlatformModuleId,
  type PlatformSessionState,
} from './src/domain/platformRegistry.ts';
import {
  applyPseudoWorkspaceAction,
  createInitialPseudoWorkspace,
  type PseudoWorkspaceAction,
  type PseudoWorkspaceState,
} from './src/domain/pseudocodeEngine.ts';
import {
  applySoftwareAction,
  createInitialSoftwareCourseState,
  getSoftwareCourseCompletion,
  type SoftwareAction,
  type SoftwareCourseState,
} from './src/domain/softwareCourse.ts';
import { useKeyboardNav } from './src/hooks/useKeyboardNav.ts';
import { PlatformHubScreen } from './src/screens/PlatformHubScreen.tsx';
import { PreCourseScreen } from './src/screens/PreCourseScreen.tsx';
import { ProStudioScreen } from './src/screens/ProStudioScreen.tsx';
import { PseudocodeLabScreen } from './src/screens/PseudocodeLabScreen.tsx';
import { SoftwareCourseScreen } from './src/screens/SoftwareCourseScreen.tsx';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW,
  CARTOON_HARD_SHADOW_SM,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
  MIN_TAP_TARGET,
  getCartoonPalette,
} from './src/theme/cartoonTokens.ts';

type AppTab = 'hub' | 'hardware' | 'software' | 'pseudocode';
type HardwareSubMode = 'basic' | 'pro';

export interface CoachOpenPayload {
  stageLabel?: string;
  contextSummary?: string;
  latestErrorCode?: string;
  latestErrorText?: string;
  initialPrompt?: string;
}

interface StepInfo {
  sectionLabel: string;
  stepBadge: string;
}

const DEFAULT_STEP_BY_MODULE: Record<PlatformModuleId, StepInfo> = {
  'hw-basic': { sectionLabel: '基础四课', stepBadge: '0/4' },
  'hw-pro': { sectionLabel: '3渲2 装机工坊', stepBadge: '0/3' },
  'sw-repair': { sectionLabel: '案例 A · 快捷方式不等于卸载', stepBadge: '0/6' },
  'pseudo-lab': { sectionLabel: '伪代码实验室', stepBadge: '0/1' },
};

const HUB_COACH_CONTEXT: CoachOpenPayload = {
  stageLabel: '统一学习中心',
  contextSummary:
    '整合硬件基础四课、3渲2 装机工坊、软件修复模拟与伪代码运行工具的一体化 iPad 应用。',
};

export default function App() {
  const { width } = useWindowDimensions();
  const isCompact = width < 768;

  const coach = useMemo(() => createCoach(), []);
  const [activeTab, setActiveTab] = useState<AppTab>('hub');
  const [hardwareSubMode, setHardwareSubMode] = useState<HardwareSubMode>('basic');
  const [platformSession, setPlatformSession] = useState<PlatformSessionState>(() =>
    createPlatformSession()
  );
  const [softwareState, setSoftwareState] = useState<SoftwareCourseState>(() =>
    createInitialSoftwareCourseState()
  );
  const [pseudoState, setPseudoState] = useState<PseudoWorkspaceState>(() =>
    createInitialPseudoWorkspace()
  );

  const [stepByModule, setStepByModule] = useState<Record<PlatformModuleId, StepInfo>>(
    DEFAULT_STEP_BY_MODULE
  );

  const [coachVisible, setCoachVisible] = useState<boolean>(false);
  const [coachContext, setCoachContext] = useState<CoachOpenPayload>(HUB_COACH_CONTEXT);
  const [coachStats, setCoachStats] = useState<CoachStats>(() => coach.getStats());
  const [coachProvider, setCoachProvider] = useState<CoachProviderId>(() => coach.getProvider());
  const coachProviders = useMemo(() => coach.listProviders(), [coach, coachProvider]);

  const [inventorVisible, setInventorVisible] = useState<boolean>(false);
  const [inventorTopic, setInventorTopic] = useState<InventorTopicId>('cpu');

  const anyModalOpen = coachVisible || inventorVisible;
  const themeMode = platformSession.themeMode;
  const palette = getCartoonPalette(themeMode);

  const handleContextChange = useCallback((ctx: CoachOpenPayload) => {
    setCoachContext(ctx);
  }, []);

  const handleSelectCoachProvider = useCallback(
    (nextProvider: CoachProviderId) => {
      coach.setProvider(nextProvider);
      setCoachProvider(nextProvider);
      setCoachStats(coach.getStats());
    },
    [coach]
  );

  const dispatchPlatform = useCallback((action: PlatformAction) => {
    setPlatformSession((prev) => applyPlatformAction(prev, action));
  }, []);

  const handleToggleThemeMode = useCallback(() => {
    dispatchPlatform({ type: 'toggle-theme-mode' });
  }, [dispatchPlatform]);

  const handleToggleSound = useCallback(() => {
    dispatchPlatform({ type: 'toggle-sound' });
  }, [dispatchPlatform]);

  const handleToggleReducedMotion = useCallback(() => {
    dispatchPlatform({ type: 'toggle-reduced-motion' });
  }, [dispatchPlatform]);

  const handleHardwarePreProgress = useCallback(
    (summary: ModuleProgressSummary) => {
      dispatchPlatform({
        type: 'record-module-progress',
        moduleId: 'hw-basic',
        summary,
      });
    },
    [dispatchPlatform]
  );

  const handleHardwareProProgress = useCallback(
    (summary: ModuleProgressSummary) => {
      dispatchPlatform({
        type: 'record-module-progress',
        moduleId: 'hw-pro',
        summary,
      });
    },
    [dispatchPlatform]
  );

  const updateModuleStep = useCallback((moduleId: PlatformModuleId, info: StepInfo) => {
    setStepByModule((prev) => {
      const current = prev[moduleId];
      if (
        current.sectionLabel === info.sectionLabel &&
        current.stepBadge === info.stepBadge
      ) {
        return prev;
      }
      return { ...prev, [moduleId]: info };
    });
  }, []);

  const handlePreStepChange = useCallback(
    (info: StepInfo) => updateModuleStep('hw-basic', info),
    [updateModuleStep]
  );
  const handleProStepChange = useCallback(
    (info: StepInfo) => updateModuleStep('hw-pro', info),
    [updateModuleStep]
  );
  const handleSoftwareStepChange = useCallback(
    (info: StepInfo) => updateModuleStep('sw-repair', info),
    [updateModuleStep]
  );
  const handlePseudoStepChange = useCallback(
    (info: StepInfo) => updateModuleStep('pseudo-lab', info),
    [updateModuleStep]
  );

  const swCompletion = useMemo(
    () => getSoftwareCourseCompletion(softwareState),
    [softwareState]
  );

  useEffect(() => {
    dispatchPlatform({
      type: 'record-module-progress',
      moduleId: 'sw-repair',
      summary: {
        completedSteps: swCompletion.completedCount,
        totalSteps: swCompletion.totalCases,
        completed: swCompletion.allComplete,
        label: `${swCompletion.completedCount}/${swCompletion.totalCases} 案例`,
      },
    });
  }, [swCompletion, dispatchPlatform]);

  useEffect(() => {
    dispatchPlatform({
      type: 'record-module-progress',
      moduleId: 'pseudo-lab',
      summary: {
        completedSteps: pseudoState.mastered ? 1 : 0,
        totalSteps: 1,
        completed: pseudoState.mastered,
        label: pseudoState.mastered ? '已改写并运行成功' : '待改写并运行',
      },
    });
  }, [pseudoState.mastered, dispatchPlatform]);

  const handleSoftwareDispatch = useCallback((action: SoftwareAction) => {
    setSoftwareState((prev) => applySoftwareAction(prev, action));
  }, []);

  const handlePseudoDispatch = useCallback((action: PseudoWorkspaceAction) => {
    setPseudoState((prev) => applyPseudoWorkspaceAction(prev, action));
  }, []);

  const handleOpenCoach = useCallback(
    (payload?: CoachOpenPayload) => {
      setCoachContext((prev) => ({
        ...prev,
        ...(payload ?? {}),
        initialPrompt: payload?.initialPrompt,
      }));
      setCoachStats(coach.getStats());
      setCoachVisible(true);
    },
    [coach]
  );

  const handleOpenInventor = useCallback((topic: InventorTopicId) => {
    setInventorTopic(topic);
    setInventorVisible(true);
  }, []);

  const activateModule = useCallback(
    (moduleId: PlatformModuleId) => {
      if (moduleId === 'hw-basic') {
        setActiveTab('hardware');
        setHardwareSubMode('basic');
      } else if (moduleId === 'hw-pro') {
        setActiveTab('hardware');
        setHardwareSubMode('pro');
      } else if (moduleId === 'sw-repair') {
        setActiveTab('software');
      } else {
        setActiveTab('pseudocode');
      }
      dispatchPlatform({ type: 'enter-module', moduleId });
      dispatchPlatform({ type: 'mark-ready', moduleId });
    },
    [dispatchPlatform]
  );

  const handleSelectTab = useCallback(
    (nextTab: AppTab) => {
      if (nextTab === 'hub') {
        setActiveTab('hub');
        dispatchPlatform({ type: 'exit-module' });
        setCoachContext(HUB_COACH_CONTEXT);
        return;
      }
      if (nextTab === 'hardware') {
        activateModule(hardwareSubMode === 'pro' ? 'hw-pro' : 'hw-basic');
        return;
      }
      if (nextTab === 'software') {
        activateModule('sw-repair');
        return;
      }
      activateModule('pseudo-lab');
    },
    [activateModule, dispatchPlatform, hardwareSubMode]
  );

  const handleOpenModuleFromHub = useCallback(
    (moduleId: PlatformModuleId) => {
      activateModule(moduleId);
    },
    [activateModule]
  );

  const handleSwitchHardwareSubMode = useCallback(
    (subMode: HardwareSubMode) => {
      activateModule(subMode === 'pro' ? 'hw-pro' : 'hw-basic');
    },
    [activateModule]
  );

  const keyboardShortcuts = useMemo(
    () => [
      { key: '1', handler: () => handleSelectTab('hub') },
      { key: '2', handler: () => handleSelectTab('hardware') },
      { key: '3', handler: () => handleSelectTab('software') },
      { key: '4', handler: () => handleSelectTab('pseudocode') },
      {
        key: 'Escape',
        handler: () => {
          if (coachVisible) {
            setCoachVisible(false);
            return;
          }
          if (inventorVisible) {
            setInventorVisible(false);
            return;
          }
          if (activeTab !== 'hub') {
            handleSelectTab('hub');
          }
        },
      },
    ],
    [activeTab, coachVisible, handleSelectTab, inventorVisible]
  );

  const { getFocusProps, getFocusStyle } = useKeyboardNav({
    enabled: true,
    shortcuts: keyboardShortcuts,
  });

  const navItems: ReadonlyArray<{
    id: AppTab;
    label: string;
    shortcut: string;
    activeStyle: 'primary' | 'pro';
  }> = [
    { id: 'hub', label: '🏠 学习中心', shortcut: '1', activeStyle: 'primary' },
    { id: 'hardware', label: '🖥️ 硬 · 硬件', shortcut: '2', activeStyle: 'primary' },
    { id: 'software', label: '💻 软 · 软件', shortcut: '3', activeStyle: 'primary' },
    { id: 'pseudocode', label: '⌨️ 编 · 伪代码', shortcut: '4', activeStyle: 'pro' },
  ];

  const completedModulesCount = PLATFORM_MODULES.filter(
    (m) => platformSession.progressByModule[m.id as PlatformModuleId]?.completed
  ).length;

  const activeModuleId: PlatformModuleId | null =
    activeTab === 'hub'
      ? null
      : activeTab === 'hardware'
        ? hardwareSubMode === 'pro'
          ? 'hw-pro'
          : 'hw-basic'
        : activeTab === 'software'
          ? 'sw-repair'
          : 'pseudo-lab';

  const activeStepInfo: StepInfo = activeModuleId
    ? stepByModule[activeModuleId]
    : {
        sectionLabel: '总览目录',
        stepBadge: `${completedModulesCount}/${PLATFORM_MODULES.length}`,
      };

  const breadcrumbText =
    activeTab === 'hub'
      ? '学习中心 › 总览目录'
      : activeTab === 'hardware'
        ? `学习中心 › 硬 · 硬件 › ${hardwareSubMode === 'basic' ? '🎒 基础四课' : '🛠️ 3渲2 装机工坊'} › ${activeStepInfo.sectionLabel}`
        : activeTab === 'software'
          ? `学习中心 › 💻 软 · 软件 › ${activeStepInfo.sectionLabel}`
          : `学习中心 › ⌨️ 编 · 伪代码 › ${activeStepInfo.sectionLabel}`;

  return (
    <SafeAreaProvider>
      <SafeAreaView
        style={[styles.safeRoot, { backgroundColor: palette.paperBg }]}
        edges={['top', 'left', 'right', 'bottom']}
      >
        <StatusBar
          style={themeMode === 'dark' ? 'light' : 'dark'}
          backgroundColor={palette.paperBg}
        />

        {/* Top Cartoon Header (Unified 4-Tab Shell) */}
        <View
          style={[
            styles.header,
            { backgroundColor: palette.cardBg, borderBottomColor: palette.ink },
            isCompact ? styles.headerCompact : null,
          ]}
        >
          <View style={styles.brandRow}>
            <View
              style={[
                styles.mascotBadge,
                {
                  backgroundColor: palette.sunSoft,
                  borderColor: palette.ink,
                  shadowColor: palette.ink,
                },
              ]}
            >
              <Text style={styles.mascotBadgeIcon}>🖥️</Text>
              <View>
                <Text style={[styles.brandTitle, { color: palette.ink }]}>
                  装机小机灵 · AIY 27 Pro
                </Text>
                <Text style={[styles.brandSub, { color: palette.mutedInk }]}>
                  一体化电脑科普学习平台（硬 · 软 · 编 · 3渲2）
                </Text>
              </View>
            </View>
          </View>

          <View style={styles.headerControls}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={[
                styles.tabGroup,
                { backgroundColor: palette.trayBg, borderColor: palette.ink },
              ]}
              accessibilityRole="tablist"
            >
              {navItems.map((item) => {
                const selected = activeTab === item.id;
                const focusId = `shell-tab-${item.id}`;
                return (
                  <Pressable
                    key={item.id}
                    {...getFocusProps(focusId)}
                    onPress={() => handleSelectTab(item.id)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`切换到${item.label}（快捷键 ${item.shortcut}）`}
                    style={({ pressed }) => [
                      styles.tabBtn,
                      selected
                        ? item.activeStyle === 'pro'
                          ? [
                              styles.tabBtnActivePro,
                              {
                                backgroundColor: palette.sky,
                                borderColor: palette.ink,
                                shadowColor: palette.ink,
                              },
                            ]
                          : [
                              styles.tabBtnActive,
                              {
                                backgroundColor: palette.primary,
                                borderColor: palette.ink,
                                shadowColor: palette.ink,
                              },
                            ]
                        : null,
                      getFocusStyle(focusId),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.tabText,
                        { color: selected ? palette.white : palette.ink },
                        selected ? styles.tabTextActive : null,
                      ]}
                    >
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* AI Coach Trigger */}
            <Pressable
              {...getFocusProps('shell-ai-coach')}
              onPress={() => handleOpenCoach()}
              accessibilityRole="button"
              accessibilityLabel={`打开 AI 小助教（当前内核 ${COACH_PROVIDER_LABELS[coachProvider]}）`}
              style={({ pressed }) => [
                styles.coachTrigger,
                {
                  backgroundColor: palette.accent,
                  borderColor: palette.ink,
                  shadowColor: palette.ink,
                },
                getFocusStyle('shell-ai-coach'),
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.coachTriggerText, { color: palette.white }]}>
                🤖 AI 小助教 · {COACH_PROVIDER_LABELS[coachProvider]}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Finder-Style Breadcrumb Bar + Global Accessibility/Theme Toggles */}
        <View
          style={[
            styles.breadcrumbBar,
            { backgroundColor: palette.trayBg, borderBottomColor: palette.ink },
          ]}
        >
          <View style={styles.breadcrumbLeft}>
            {activeTab !== 'hub' ? (
              <Pressable
                {...getFocusProps('shell-back-hub')}
                onPress={() => handleSelectTab('hub')}
                accessibilityRole="button"
                accessibilityLabel="返回学习中心"
                style={({ pressed }) => [
                  styles.backBtn,
                  {
                    backgroundColor: palette.cardBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('shell-back-hub'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.backBtnText, { color: palette.ink }]}>⬅ Back</Text>
              </Pressable>
            ) : null}

            <View
              style={[
                styles.stepCircle,
                {
                  backgroundColor: palette.sunSoft,
                  borderColor: palette.ink,
                },
              ]}
              accessibilityLabel={`当前进度 ${activeStepInfo.stepBadge}`}
            >
              <Text style={[styles.stepCircleText, { color: palette.ink }]}>
                {activeStepInfo.stepBadge}
              </Text>
            </View>

            <Text
              style={[styles.breadcrumbPath, { color: palette.ink }]}
              numberOfLines={1}
              ellipsizeMode="middle"
            >
              {breadcrumbText}
            </Text>

            {activeTab === 'hardware' ? (
              <View
                style={[
                  styles.subModeGroup,
                  { backgroundColor: palette.cardBg, borderColor: palette.ink },
                ]}
              >
                <Pressable
                  {...getFocusProps('shell-hw-basic')}
                  onPress={() => handleSwitchHardwareSubMode('basic')}
                  accessibilityRole="button"
                  accessibilityState={{ selected: hardwareSubMode === 'basic' }}
                  accessibilityLabel="切换到基础四课"
                  style={({ pressed }) => [
                    styles.subModeBtn,
                    hardwareSubMode === 'basic'
                      ? { backgroundColor: palette.primary }
                      : null,
                    getFocusStyle('shell-hw-basic'),
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.subModeText,
                      {
                        color:
                          hardwareSubMode === 'basic' ? palette.white : palette.ink,
                      },
                    ]}
                  >
                    🎒 基础四课
                  </Text>
                </Pressable>
                <Pressable
                  {...getFocusProps('shell-hw-pro')}
                  onPress={() => handleSwitchHardwareSubMode('pro')}
                  accessibilityRole="button"
                  accessibilityState={{ selected: hardwareSubMode === 'pro' }}
                  accessibilityLabel="切换到 3渲2 装机工坊"
                  style={({ pressed }) => [
                    styles.subModeBtn,
                    hardwareSubMode === 'pro' ? { backgroundColor: palette.sky } : null,
                    getFocusStyle('shell-hw-pro'),
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text
                    style={[
                      styles.subModeText,
                      {
                        color: hardwareSubMode === 'pro' ? palette.white : palette.ink,
                      },
                    ]}
                  >
                    🛠️ 3渲2工坊
                  </Text>
                </Pressable>
              </View>
            ) : null}
          </View>

          <View style={styles.globalControlsRow}>
            <Pressable
              {...getFocusProps('shell-toggle-theme')}
              onPress={handleToggleThemeMode}
              accessibilityRole="switch"
              accessibilityState={{ checked: themeMode === 'dark' }}
              accessibilityLabel="切换黑白模式"
              style={({ pressed }) => [
                styles.globalToggleBtn,
                {
                  backgroundColor:
                    themeMode === 'dark' ? palette.primarySoft : palette.cardBg,
                  borderColor: palette.ink,
                  shadowColor: palette.ink,
                },
                getFocusStyle('shell-toggle-theme'),
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.globalToggleText, { color: palette.ink }]}>
                {themeMode === 'dark' ? '🌙 黑白模式：深' : '☀️ 黑白模式：浅'}
              </Text>
            </Pressable>

            <Pressable
              {...getFocusProps('shell-toggle-sound')}
              onPress={handleToggleSound}
              accessibilityRole="switch"
              accessibilityState={{ checked: platformSession.soundEnabled }}
              accessibilityLabel="切换提示音效开关"
              style={({ pressed }) => [
                styles.globalToggleBtn,
                {
                  backgroundColor: platformSession.soundEnabled
                    ? palette.skySoft
                    : palette.cardBg,
                  borderColor: palette.ink,
                  shadowColor: palette.ink,
                },
                getFocusStyle('shell-toggle-sound'),
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.globalToggleText, { color: palette.ink }]}>
                {platformSession.soundEnabled ? '🔊 音效开' : '🔇 音效关'}
              </Text>
            </Pressable>

            <Pressable
              {...getFocusProps('shell-toggle-motion')}
              onPress={handleToggleReducedMotion}
              accessibilityRole="switch"
              accessibilityState={{ checked: platformSession.reducedMotion }}
              accessibilityLabel="切换护眼降动效"
              style={({ pressed }) => [
                styles.globalToggleBtn,
                {
                  backgroundColor: platformSession.reducedMotion
                    ? palette.primarySoft
                    : palette.cardBg,
                  borderColor: palette.ink,
                  shadowColor: palette.ink,
                },
                getFocusStyle('shell-toggle-motion'),
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.globalToggleText, { color: palette.ink }]}>
                {platformSession.reducedMotion ? '🌿 降动效' : '✨ 动效开'}
              </Text>
            </Pressable>
          </View>
        </View>

        {/* Lifecycle Error / Retry Overlay Banner */}
        {platformSession.lifecycle === 'error' && platformSession.lastError ? (
          <View
            style={[
              styles.errorOverlay,
              {
                backgroundColor: palette.dangerSoft,
                borderColor: palette.danger,
                shadowColor: palette.ink,
              },
            ]}
            accessibilityRole="alert"
          >
            <View style={styles.errorTextCol}>
              <Text style={[styles.errorTitle, { color: palette.danger }]}>
                🚨 模块生命周期异常（{platformSession.lastError.code}）
              </Text>
              <Text style={[styles.errorMessage, { color: palette.ink }]}>
                {platformSession.lastError.message}
              </Text>
            </View>
            <View style={styles.errorActions}>
              <Pressable
                {...getFocusProps('shell-error-retry')}
                onPress={() => dispatchPlatform({ type: 'retry-module' })}
                accessibilityRole="button"
                accessibilityLabel="重试加载当前模块"
                style={({ pressed }) => [
                  styles.errorRetryBtn,
                  {
                    backgroundColor: palette.primary,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('shell-error-retry'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.errorBtnText, { color: palette.white }]}>
                  🔄 重试加载
                </Text>
              </Pressable>
              <Pressable
                {...getFocusProps('shell-error-exit')}
                onPress={() => handleSelectTab('hub')}
                accessibilityRole="button"
                accessibilityLabel="返回学习中心并清理异常"
                style={({ pressed }) => [
                  styles.errorExitBtn,
                  {
                    backgroundColor: palette.cardBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('shell-error-exit'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.errorExitText, { color: palette.ink }]}>
                  🏠 返回学习中心
                </Text>
              </Pressable>
            </View>
          </View>
        ) : null}

        {/* Active Views (keep mounted so switching tabs or sub-modes never drops WebGL/simulation state) */}
        <View style={styles.body}>
          <View style={[styles.pane, activeTab === 'hub' ? null : styles.hiddenPane]}>
            <PlatformHubScreen
              session={platformSession}
              onDispatch={dispatchPlatform}
              onOpenModule={handleOpenModuleFromHub}
              onOpenCoach={handleOpenCoach}
              keyboardEnabled={activeTab === 'hub' && !anyModalOpen}
            />
          </View>

          <View
            style={[styles.pane, activeTab === 'hardware' ? null : styles.hiddenPane]}
          >
            <View
              style={[
                styles.pane,
                hardwareSubMode === 'basic' ? null : styles.hiddenPane,
              ]}
            >
              <PreCourseScreen
                coach={coach}
                onOpenCoach={handleOpenCoach}
                onContextChange={
                  activeTab === 'hardware' && hardwareSubMode === 'basic'
                    ? handleContextChange
                    : undefined
                }
                onProgressChange={handleHardwarePreProgress}
                reducedMotion={platformSession.reducedMotion}
                themeMode={themeMode}
                soundEnabled={platformSession.soundEnabled}
                keyboardEnabled={
                  activeTab === 'hardware' &&
                  hardwareSubMode === 'basic' &&
                  !anyModalOpen
                }
                onOpenInventor={handleOpenInventor}
                onSwitchHardwareSubMode={handleSwitchHardwareSubMode}
                onStepChange={handlePreStepChange}
              />
            </View>

            <View
              style={[
                styles.pane,
                hardwareSubMode === 'pro' ? null : styles.hiddenPane,
              ]}
            >
              <ProStudioScreen
                coach={coach}
                onOpenCoach={handleOpenCoach}
                onContextChange={
                  activeTab === 'hardware' && hardwareSubMode === 'pro'
                    ? handleContextChange
                    : undefined
                }
                onProgressChange={handleHardwareProProgress}
                reducedMotion={platformSession.reducedMotion}
                themeMode={themeMode}
                soundEnabled={platformSession.soundEnabled}
                keyboardEnabled={
                  activeTab === 'hardware' &&
                  hardwareSubMode === 'pro' &&
                  !anyModalOpen
                }
                onOpenInventor={handleOpenInventor}
                onSwitchHardwareSubMode={handleSwitchHardwareSubMode}
                onStepChange={handleProStepChange}
              />
            </View>
          </View>

          <View
            style={[styles.pane, activeTab === 'software' ? null : styles.hiddenPane]}
          >
            <SoftwareCourseScreen
              state={softwareState}
              onDispatch={handleSoftwareDispatch}
              reducedMotion={platformSession.reducedMotion}
              themeMode={themeMode}
              soundEnabled={platformSession.soundEnabled}
              keyboardEnabled={activeTab === 'software' && !anyModalOpen}
              onToggleThemeMode={handleToggleThemeMode}
              onOpenCoach={handleOpenCoach}
              onContextChange={
                activeTab === 'software' ? handleContextChange : undefined
              }
              onStepChange={handleSoftwareStepChange}
            />
          </View>

          <View
            style={[styles.pane, activeTab === 'pseudocode' ? null : styles.hiddenPane]}
          >
            <PseudocodeLabScreen
              state={pseudoState}
              onDispatch={handlePseudoDispatch}
              reducedMotion={platformSession.reducedMotion}
              themeMode={themeMode}
              soundEnabled={platformSession.soundEnabled}
              keyboardEnabled={activeTab === 'pseudocode' && !anyModalOpen}
              onOpenCoach={handleOpenCoach}
              onContextChange={
                activeTab === 'pseudocode' ? handleContextChange : undefined
              }
              onStepChange={handlePseudoStepChange}
            />
          </View>
        </View>

        {/* Shared DeepSeek Coach Modal */}
        <CoachModal
          visible={coachVisible}
          onClose={() => {
            setCoachVisible(false);
            setCoachStats(coach.getStats());
          }}
          stageLabel={coachContext.stageLabel}
          contextSummary={coachContext.contextSummary}
          latestErrorCode={coachContext.latestErrorCode}
          latestErrorText={coachContext.latestErrorText}
          initialPrompt={coachContext.initialPrompt}
          themeMode={themeMode}
          coach={coach}
          modelName={coach.getActiveModel()}
          providerId={coachProvider}
          providers={coachProviders}
          onSelectProvider={handleSelectCoachProvider}
          onAsk={async (req) => {
            const res = await coach.ask(req);
            setCoachStats(coach.getStats());
            return res;
          }}
          stats={coachStats}
        />

        {/* Shared 2D Inventor Persona Drawer */}
        <InventorDrawer
          visible={inventorVisible}
          topic={inventorTopic}
          themeMode={themeMode}
          modelName={coach.getActiveModel()}
          coach={coach}
          onSelectTopic={(nextTopic) => setInventorTopic(nextTopic)}
          onClose={() => setInventorVisible(false)}
        />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safeRoot: {
    flex: 1,
    backgroundColor: CARTOON_PALETTE.paperBg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.sm,
    paddingHorizontal: CARTOON_SPACING.md,
    paddingVertical: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderBottomWidth: CARTOON_BORDER_WIDTH,
    borderBottomColor: CARTOON_PALETTE.ink,
  },
  headerCompact: {
    alignItems: 'stretch',
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  mascotBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: CARTOON_PALETTE.sunSoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 6,
    ...CARTOON_HARD_SHADOW_SM,
  },
  mascotBadgeIcon: {
    fontSize: 22,
  },
  brandTitle: {
    fontSize: CARTOON_TYPOGRAPHY.titleMd,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  brandSub: {
    fontSize: CARTOON_TYPOGRAPHY.badge,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
  },
  headerControls: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.sm,
  },
  tabGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: CARTOON_PALETTE.trayBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: 4,
    gap: 6,
  },
  tabBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.sm,
    borderWidth: 2,
    borderColor: 'transparent',
    justifyContent: 'center',
    alignItems: 'center',
  },
  tabBtnActive: {
    backgroundColor: CARTOON_PALETTE.primary,
    borderColor: CARTOON_PALETTE.ink,
    ...CARTOON_HARD_SHADOW_SM,
  },
  tabBtnActivePro: {
    backgroundColor: CARTOON_PALETTE.sky,
    borderColor: CARTOON_PALETTE.ink,
    ...CARTOON_HARD_SHADOW_SM,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  tabTextActive: {
    color: CARTOON_PALETTE.white,
  },
  coachTrigger: {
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
    ...CARTOON_HARD_SHADOW,
  },
  coachTriggerText: {
    fontSize: 14,
    fontWeight: '900',
    color: CARTOON_PALETTE.white,
  },
  breadcrumbBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.xs,
    paddingHorizontal: CARTOON_SPACING.md,
    paddingVertical: CARTOON_SPACING.xs,
    borderBottomWidth: 2,
    borderBottomColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.trayBg,
  },
  breadcrumbLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
    flexShrink: 1,
  },
  backBtn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.sm,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.cardBg,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  backBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  stepCircle: {
    minWidth: 44,
    height: 34,
    paddingHorizontal: 8,
    borderRadius: CARTOON_RADIUS.pill,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.sunSoft,
    justifyContent: 'center',
    alignItems: 'center',
  },
  stepCircleText: {
    fontSize: 12,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  breadcrumbPath: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
    flexShrink: 1,
  },
  subModeGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    padding: 2,
    gap: 4,
  },
  subModeBtn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: CARTOON_RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
  },
  subModeText: {
    fontSize: 12,
    fontWeight: '800',
  },
  globalControlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  globalToggleBtn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.pill,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.cardBg,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  globalToggleText: {
    fontSize: 12,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  errorOverlay: {
    margin: CARTOON_SPACING.sm,
    padding: CARTOON_SPACING.md,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderRadius: CARTOON_RADIUS.md,
    borderColor: CARTOON_PALETTE.danger,
    backgroundColor: CARTOON_PALETTE.dangerSoft,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.sm,
    ...CARTOON_HARD_SHADOW,
  },
  errorTextCol: {
    flex: 1,
    minWidth: 220,
    gap: 4,
  },
  errorTitle: {
    fontSize: CARTOON_TYPOGRAPHY.titleMd,
    fontWeight: '900',
    color: CARTOON_PALETTE.danger,
  },
  errorMessage: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
  },
  errorActions: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  errorRetryBtn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.primary,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  errorExitBtn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.cardBg,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  errorBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.white,
  },
  errorExitText: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  body: {
    flex: 1,
  },
  pane: {
    flex: 1,
  },
  hiddenPane: {
    display: 'none',
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
