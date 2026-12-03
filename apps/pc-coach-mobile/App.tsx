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
  createDeepSeekCoach,
  type CoachStats,
} from './src/ai/deepseekCoach.ts';
import { CoachModal } from './src/components/CoachModal.tsx';
import {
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
} from './src/theme/cartoonTokens.ts';

type AppTab = 'hub' | 'pre' | 'pro' | 'software' | 'pseudocode';

export interface CoachOpenPayload {
  stageLabel?: string;
  contextSummary?: string;
  latestErrorCode?: string;
  latestErrorText?: string;
  initialPrompt?: string;
}

const TAB_TO_MODULE: Record<Exclude<AppTab, 'hub'>, PlatformModuleId> = {
  pre: 'hw-basic',
  pro: 'hw-pro',
  software: 'sw-repair',
  pseudocode: 'pseudo-lab',
};

const MODULE_TO_TAB: Record<PlatformModuleId, Exclude<AppTab, 'hub'>> = {
  'hw-basic': 'pre',
  'hw-pro': 'pro',
  'sw-repair': 'software',
  'pseudo-lab': 'pseudocode',
};

export default function App() {
  const { width } = useWindowDimensions();
  const isCompact = width < 768;

  const coach = useMemo(() => createDeepSeekCoach(), []);
  const [activeTab, setActiveTab] = useState<AppTab>('hub');
  const [platformSession, setPlatformSession] = useState<PlatformSessionState>(() =>
    createPlatformSession()
  );
  const [softwareState, setSoftwareState] = useState<SoftwareCourseState>(() =>
    createInitialSoftwareCourseState()
  );
  const [pseudoState, setPseudoState] = useState<PseudoWorkspaceState>(() =>
    createInitialPseudoWorkspace()
  );

  const [coachVisible, setCoachVisible] = useState<boolean>(false);
  const [coachContext, setCoachContext] = useState<CoachOpenPayload>({
    stageLabel: '统一学习中心',
    contextSummary: '整合硬件基础四课、3渲2 装机工坊、软件修复模拟与伪代码运行工具的一体化 iPad 应用。',
  });
  const [coachStats, setCoachStats] = useState<CoachStats>(() => coach.getStats());

  const handleContextChange = useCallback((ctx: CoachOpenPayload) => {
    setCoachContext(ctx);
  }, []);

  const dispatchPlatform = useCallback((action: PlatformAction) => {
    setPlatformSession((prev) => applyPlatformAction(prev, action));
  }, []);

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
        totalSteps: 3,
        completed: swCompletion.allComplete,
        label: `${swCompletion.completedCount}/3 案例`,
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

  function handleOpenCoach(payload?: CoachOpenPayload) {
    setCoachContext((prev) => ({
      ...prev,
      ...(payload ?? {}),
      initialPrompt: payload?.initialPrompt,
    }));
    setCoachStats(coach.getStats());
    setCoachVisible(true);
  }

  function handleSelectTab(nextTab: AppTab) {
    setActiveTab(nextTab);
    if (nextTab === 'hub') {
      dispatchPlatform({ type: 'exit-module' });
      setCoachContext({
        stageLabel: '统一学习中心',
        contextSummary: '整合硬件基础四课、3渲2 装机工坊、软件修复模拟与伪代码运行工具的一体化 iPad 应用。',
      });
      return;
    }

    const moduleId = TAB_TO_MODULE[nextTab];
    dispatchPlatform({ type: 'enter-module', moduleId });
    dispatchPlatform({ type: 'mark-ready', moduleId });
  }

  function handleOpenModuleFromHub(moduleId: PlatformModuleId) {
    setActiveTab(MODULE_TO_TAB[moduleId]);
  }

  const navItems: ReadonlyArray<{ id: AppTab; label: string; activeStyle: 'primary' | 'pro' }> = [
    { id: 'hub', label: '🏠 学习中心', activeStyle: 'primary' },
    { id: 'pre', label: '🎒 硬件基础', activeStyle: 'primary' },
    { id: 'pro', label: '🛠️ 3渲2装机', activeStyle: 'pro' },
    { id: 'software', label: '💻 软件修复', activeStyle: 'primary' },
    { id: 'pseudocode', label: '⌨️ 伪代码', activeStyle: 'pro' },
  ];

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safeRoot} edges={['top', 'left', 'right', 'bottom']}>
        <StatusBar style="dark" backgroundColor={CARTOON_PALETTE.paperBg} />

        {/* Top Cartoon Header */}
        <View style={[styles.header, isCompact ? styles.headerCompact : null]}>
          <View style={styles.brandRow}>
            <View style={styles.mascotBadge}>
              <Text style={styles.mascotBadgeIcon}>🖥️</Text>
              <View>
                <Text style={styles.brandTitle}>装机小机灵 · AIY 27 Pro</Text>
                <Text style={styles.brandSub}>一体化电脑科普学习平台（硬件 · 软件 · 伪代码 · 3渲2）</Text>
              </View>
            </View>
          </View>

          <View style={styles.headerControls}>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.tabGroup}
              accessibilityRole="tablist"
            >
              {navItems.map((item) => {
                const selected = activeTab === item.id;
                return (
                  <Pressable
                    key={item.id}
                    onPress={() => handleSelectTab(item.id)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected }}
                    accessibilityLabel={`切换到${item.label}`}
                    style={({ pressed }) => [
                      styles.tabBtn,
                      selected
                        ? item.activeStyle === 'pro'
                          ? styles.tabBtnActivePro
                          : styles.tabBtnActive
                        : null,
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.tabText, selected ? styles.tabTextActive : null]}>
                      {item.label}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>

            {/* AI Coach Trigger */}
            <Pressable
              onPress={() => handleOpenCoach()}
              accessibilityRole="button"
              accessibilityLabel="打开 AI 小助教"
              style={({ pressed }) => [
                styles.coachTrigger,
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={styles.coachTriggerText}>🤖 AI 小助教</Text>
            </Pressable>
          </View>
        </View>

        {/* Active Views (keep mounted so switching tabs never drops simulation or 3D state) */}
        <View style={styles.body}>
          <View style={[styles.pane, activeTab === 'hub' ? null : styles.hiddenPane]}>
            <PlatformHubScreen
              session={platformSession}
              onDispatch={dispatchPlatform}
              onOpenModule={handleOpenModuleFromHub}
              onOpenCoach={handleOpenCoach}
            />
          </View>

          <View style={[styles.pane, activeTab === 'pre' ? null : styles.hiddenPane]}>
            <PreCourseScreen
              coach={coach}
              onOpenCoach={handleOpenCoach}
              onContextChange={activeTab === 'pre' ? handleContextChange : undefined}
              onProgressChange={handleHardwarePreProgress}
              reducedMotion={platformSession.reducedMotion}
            />
          </View>

          <View style={[styles.pane, activeTab === 'pro' ? null : styles.hiddenPane]}>
            <ProStudioScreen
              coach={coach}
              onOpenCoach={handleOpenCoach}
              onContextChange={activeTab === 'pro' ? handleContextChange : undefined}
              onProgressChange={handleHardwareProProgress}
              reducedMotion={platformSession.reducedMotion}
            />
          </View>

          <View style={[styles.pane, activeTab === 'software' ? null : styles.hiddenPane]}>
            <SoftwareCourseScreen
              state={softwareState}
              onDispatch={handleSoftwareDispatch}
              reducedMotion={platformSession.reducedMotion}
              onOpenCoach={handleOpenCoach}
              onContextChange={activeTab === 'software' ? handleContextChange : undefined}
            />
          </View>

          <View style={[styles.pane, activeTab === 'pseudocode' ? null : styles.hiddenPane]}>
            <PseudocodeLabScreen
              state={pseudoState}
              onDispatch={handlePseudoDispatch}
              reducedMotion={platformSession.reducedMotion}
              onOpenCoach={handleOpenCoach}
              onContextChange={activeTab === 'pseudocode' ? handleContextChange : undefined}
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
          coach={coach}
          onAsk={async (req) => {
            const res = await coach.ask(req);
            setCoachStats(coach.getStats());
            return res;
          }}
          stats={coachStats}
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
