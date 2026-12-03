import * as Haptics from 'expo-haptics';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { CartoonCard } from '../components/CartoonCard.tsx';
import { MascotBanner } from '../components/MascotBanner.tsx';
import {
  PLATFORM_MODULES,
  filterPlatformModules,
  type PlatformAction,
  type PlatformLevel,
  type PlatformModuleDescriptor,
  type PlatformModuleId,
  type PlatformSessionState,
} from '../domain/platformRegistry.ts';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW_SM,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
  MIN_TAP_TARGET,
} from '../theme/cartoonTokens.ts';

export interface PlatformHubScreenProps {
  session: PlatformSessionState;
  onDispatch: (action: PlatformAction) => void;
  onOpenModule: (moduleId: PlatformModuleId) => void;
  onOpenCoach: (opts?: { stageLabel?: string; contextSummary?: string }) => void;
}

function triggerTapHaptic(reducedMotion: boolean): void {
  if (reducedMotion) return;
  try {
    void Promise.resolve(Haptics.selectionAsync()).catch(() => undefined);
  } catch {
    // Ignore when haptics are unavailable
  }
}

export function PlatformHubScreen({
  session,
  onDispatch,
  onOpenModule,
  onOpenCoach,
}: PlatformHubScreenProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const visibleModules = filterPlatformModules(PLATFORM_MODULES, session.levelFilter);

  const completedModulesCount = PLATFORM_MODULES.filter(
    (m) => session.progressByModule[m.id as PlatformModuleId]?.completed
  ).length;

  function handleFilter(level: 'all' | PlatformLevel) {
    triggerTapHaptic(session.reducedMotion);
    onDispatch({ type: 'filter-level', level });
  }

  function handleEnter(mod: PlatformModuleDescriptor) {
    triggerTapHaptic(session.reducedMotion);
    const id = mod.id as PlatformModuleId;
    onDispatch({ type: 'enter-module', moduleId: id });
    onDispatch({ type: 'mark-ready', moduleId: id });
    onOpenModule(id);
  }

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Persistent Offline / Safety Disclaimer */}
      <CartoonCard
        tone="sun"
        icon="🛡️"
        title="统一交互学习平台（AIY 27 高中专业组 · 一体化版）"
        badge={`契约 v${session.contractVersion}`}
      >
        <Text style={styles.disclaimerText}>{session.disclaimer}</Text>
        <Text style={styles.summaryMeta}>
          已完成模块：{completedModulesCount} / {PLATFORM_MODULES.length}（每个模块均须亲手完成模拟操作，不设跳过按钮）
        </Text>
      </CartoonCard>

      {/* Mascot Guide */}
      <MascotBanner
        mood={completedModulesCount === PLATFORM_MODULES.length ? 'celebrate' : 'thinking'}
        text={
          completedModulesCount === PLATFORM_MODULES.length
            ? '四大模块已全部实操通关！你可以随时复盘任何硬件、软件或伪代码实验。'
            : '欢迎来到一体化电脑学习中心！先选基础层或进阶层，点进任意卡片即可动手模拟。'
        }
        subtitle={`当前生命周期：${session.lifecycle} ｜ 动效设置：${session.reducedMotion ? '护眼降动效' : '标准卡通动效'}`}
        onAskCoach={() =>
          onOpenCoach({
            stageLabel: '统一学习中心',
            contextSummary: `平台已加载 4 个模块，当前完成 ${completedModulesCount}/4。`,
          })
        }
        coachButtonLabel="问小助教"
      />

      {/* Filter & Accessibility Controls */}
      <CartoonCard
        tone="tray"
        icon="🧭"
        title="课程分层与可达性设置"
        headerRight={
          <Pressable
            onPress={() => {
              triggerTapHaptic(session.reducedMotion);
              onDispatch({ type: 'toggle-reduced-motion' });
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: session.reducedMotion }}
            accessibilityLabel="切换护眼降动效与关闭震动模式"
            style={({ pressed }) => [
              styles.motionToggleBtn,
              session.reducedMotion ? styles.motionToggleActive : null,
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={styles.motionToggleText}>
              {session.reducedMotion ? '🌿 护眼降动效：开' : '✨ 卡通动效：开'}
            </Text>
          </Pressable>
        }
      >
        <View style={styles.filterRow} accessibilityRole="tablist">
          {(
            [
              { id: 'all', label: '📚 全部模块 (4)' },
              { id: 'basic', label: '🌱 基础层 (2)' },
              { id: 'advanced', label: '🚀 进阶层 (2)' },
            ] as const
          ).map((item) => {
            const active = session.levelFilter === item.id;
            return (
              <Pressable
                key={item.id}
                onPress={() => handleFilter(item.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`筛选${item.label}`}
                style={({ pressed }) => [
                  styles.filterBtn,
                  active ? styles.filterBtnActive : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.filterText, active ? styles.filterTextActive : null]}>
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </CartoonCard>

      {/* Module Cards Grid */}
      <View style={[styles.moduleGrid, isWide ? styles.moduleGridWide : null]}>
        {visibleModules.map((mod) => {
          const id = mod.id as PlatformModuleId;
          const prog = session.progressByModule[id];
          const isDone = Boolean(prog?.completed);
          return (
            <View
              key={mod.id}
              style={[styles.moduleCol, isWide ? styles.moduleColWide : null]}
            >
              <CartoonCard
                tone={isDone ? 'primary' : mod.level === 'advanced' ? 'sky' : 'default'}
                icon={mod.icon}
                title={mod.title}
                badge={mod.level === 'basic' ? '🌱 基础' : '🚀 进阶'}
                style={styles.moduleCardInner}
              >
                <Text style={styles.moduleSummary}>{mod.summary}</Text>

                <View style={styles.badgeStrip}>
                  <View style={styles.infoPill}>
                    <Text style={styles.infoPillText}>
                      {isDone ? '✅ 已通关' : '⏳ 进行中'} · {prog?.label ?? '未开始'}
                    </Text>
                  </View>
                  <View style={styles.infoPill}>
                    <Text style={styles.infoPillText}>
                      👆 ≥{mod.interaction.minTapTargetPx}pt 触控
                    </Text>
                  </View>
                  <View style={styles.infoPill}>
                    <Text style={styles.infoPillText}>
                      ⌨️ 键盘可达
                    </Text>
                  </View>
                </View>

                <Text style={styles.a11yHint}>{mod.accessibility.instructions}</Text>

                <View style={styles.stepPreviewBox}>
                  {mod.interaction.steps.map((st) => (
                    <Text key={st.step} style={styles.stepPreviewLine}>
                      • 步骤 {st.step}：{st.actionObject} → {st.stateChangePoint}
                    </Text>
                  ))}
                </View>

                <Pressable
                  onPress={() => handleEnter(mod)}
                  accessibilityRole="button"
                  accessibilityLabel={`进入${mod.title}`}
                  style={({ pressed }) => [
                    styles.enterBtn,
                    isDone ? styles.enterBtnDone : null,
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={styles.enterBtnText}>
                    {isDone ? `🔁 再次进入「${mod.title}」` : `▶ 进入「${mod.title}」`}
                  </Text>
                </Pressable>
              </CartoonCard>
            </View>
          );
        })}
      </View>

      {/* Platform Session Event Log */}
      <CartoonCard tone="default" icon="🧾" title="平台调度与状态变更记录">
        {session.eventLog.slice(-5).map((ev, idx) => (
          <Text key={`${ev.type}-${idx}`} style={styles.logLine}>
            [{ev.type.toUpperCase()}] {ev.message}
          </Text>
        ))}
      </CartoonCard>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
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
    fontSize: CARTOON_TYPOGRAPHY.body,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
    lineHeight: 22,
  },
  summaryMeta: {
    marginTop: 6,
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '800',
    color: CARTOON_PALETTE.mutedInk,
  },
  motionToggleBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  motionToggleActive: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
  },
  motionToggleText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  filterRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.sm,
  },
  filterBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 16,
    paddingVertical: 10,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  filterBtnActive: {
    backgroundColor: CARTOON_PALETTE.primary,
  },
  filterText: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  filterTextActive: {
    color: CARTOON_PALETTE.white,
  },
  moduleGrid: {
    gap: CARTOON_SPACING.md,
  },
  moduleGridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
  },
  moduleCol: {
    width: '100%',
  },
  moduleColWide: {
    width: '48.8%',
  },
  moduleCardInner: {
    flex: 1,
    justifyContent: 'space-between',
  },
  moduleSummary: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    fontWeight: '600',
    color: CARTOON_PALETTE.ink,
    lineHeight: 22,
  },
  badgeStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.xs,
    marginTop: CARTOON_SPACING.sm,
  },
  infoPill: {
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  infoPillText: {
    fontSize: 12,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  a11yHint: {
    marginTop: CARTOON_SPACING.sm,
    fontSize: CARTOON_TYPOGRAPHY.caption,
    color: CARTOON_PALETTE.mutedInk,
    lineHeight: 19,
  },
  stepPreviewBox: {
    marginTop: CARTOON_SPACING.sm,
    padding: CARTOON_SPACING.sm,
    backgroundColor: CARTOON_PALETTE.paperBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    gap: 4,
  },
  stepPreviewLine: {
    fontSize: 12,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
    lineHeight: 17,
  },
  enterBtn: {
    marginTop: CARTOON_SPACING.md,
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 16,
    paddingVertical: 11,
    backgroundColor: CARTOON_PALETTE.accent,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  enterBtnDone: {
    backgroundColor: CARTOON_PALETTE.primary,
  },
  enterBtnText: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    fontWeight: '900',
    color: CARTOON_PALETTE.white,
  },
  logLine: {
    fontSize: 12,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
    lineHeight: 18,
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
