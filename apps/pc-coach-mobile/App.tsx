import { StatusBar } from 'expo-status-bar';
import { useCallback, useMemo, useState } from 'react';
import {
  Pressable,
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
import { PreCourseScreen } from './src/screens/PreCourseScreen.tsx';
import { ProStudioScreen } from './src/screens/ProStudioScreen.tsx';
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

type AppMode = 'pre' | 'pro';

export interface CoachOpenPayload {
  stageLabel?: string;
  contextSummary?: string;
  latestErrorCode?: string;
  latestErrorText?: string;
  initialPrompt?: string;
}

export default function App() {
  const { width } = useWindowDimensions();
  const isCompact = width < 768;

  const coach = useMemo(() => createDeepSeekCoach(), []);
  const [mode, setMode] = useState<AppMode>('pre');
  const [coachVisible, setCoachVisible] = useState<boolean>(false);
  const [coachContext, setCoachContext] = useState<CoachOpenPayload>({
    stageLabel: 'Pre 基础四课 · 认识电脑',
    contextSummary: '当前处于新手入门四步教学：认识电脑、虚拟连线、保养判断、虚拟装机。',
  });
  const [coachStats, setCoachStats] = useState<CoachStats>(() => coach.getStats());

  const handleContextChange = useCallback((ctx: CoachOpenPayload) => {
    setCoachContext(ctx);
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

  function handleSwitchMode(nextMode: AppMode) {
    setMode(nextMode);
    if (nextMode === 'pre') {
      setCoachContext({
        stageLabel: 'Pre 基础四课',
        contextSummary: '正在学习基础四课（认识电脑、虚拟连线、保养判断、虚拟装机）。',
      });
    } else {
      setCoachContext({
        stageLabel: 'Pro 装机工坊',
        contextSummary: '正在使用 Pro 装机工坊（多机箱兼容、硅脂风道、性能估分与背面插线开机自检）。',
      });
    }
  }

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
                <Text style={styles.brandSub}>3渲2 交互式装机教练（iPad 离线可用）</Text>
              </View>
            </View>
          </View>

          <View style={styles.headerControls}>
            {/* Mode Switcher Tabs */}
            <View style={styles.tabGroup} accessibilityRole="tablist">
              <Pressable
                onPress={() => handleSwitchMode('pre')}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === 'pre' }}
                accessibilityLabel="切换到 Pre 基础四课"
                style={({ pressed }) => [
                  styles.tabBtn,
                  mode === 'pre' ? styles.tabBtnActive : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.tabText, mode === 'pre' ? styles.tabTextActive : null]}>
                  🎒 Pre 基础四课
                </Text>
              </Pressable>

              <Pressable
                onPress={() => handleSwitchMode('pro')}
                accessibilityRole="tab"
                accessibilityState={{ selected: mode === 'pro' }}
                accessibilityLabel="切换到 Pro 装机工坊"
                style={({ pressed }) => [
                  styles.tabBtn,
                  mode === 'pro' ? styles.tabBtnActivePro : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.tabText, mode === 'pro' ? styles.tabTextActive : null]}>
                  🛠️ Pro 装机工坊
                </Text>
              </Pressable>
            </View>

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

        {/* Active Screen */}
        <View style={styles.body}>
          {mode === 'pre' ? (
            <PreCourseScreen
              coach={coach}
              onOpenCoach={handleOpenCoach}
              onContextChange={handleContextChange}
            />
          ) : (
            <ProStudioScreen
              coach={coach}
              onOpenCoach={handleOpenCoach}
              onContextChange={handleContextChange}
            />
          )}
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
    paddingHorizontal: 14,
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
    fontSize: 14,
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
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
