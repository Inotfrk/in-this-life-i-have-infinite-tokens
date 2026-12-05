import * as Haptics from 'expo-haptics';
import { useState } from 'react';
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
  PLATFORM_MOCK_PROBES,
  PLATFORM_MODULES,
  PLATFORM_MODULE_ADAPTERS,
  filterPlatformModules,
  validateModuleDescriptor,
  validateModuleManifest,
  type PlatformAction,
  type PlatformLevel,
  type PlatformModuleDescriptor,
  type PlatformModuleId,
  type PlatformSessionState,
} from '../domain/platformRegistry.ts';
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
} from '../theme/cartoonTokens.ts';

export interface PlatformHubScreenProps {
  session: PlatformSessionState;
  onDispatch: (action: PlatformAction) => void;
  onOpenModule: (moduleId: PlatformModuleId) => void;
  onOpenCoach: (opts?: { stageLabel?: string; contextSummary?: string }) => void;
  keyboardEnabled?: boolean;
}

const ADAPTER_META: ReadonlyArray<{
  id: PlatformModuleId;
  icon: string;
  title: string;
  pillar: string;
}> = [
  { id: 'hw-basic', icon: '🎒', title: '硬件基础四课', pillar: '硬 · 基础' },
  { id: 'hw-pro', icon: '🛠️', title: '3渲2 装机工坊', pillar: '硬 · 进阶' },
  { id: 'sw-repair', icon: '💻', title: '软件修复模拟', pillar: '软 · 案例' },
  { id: 'pseudo-lab', icon: '⌨️', title: '伪代码实验室', pillar: '编 · AST' },
];

function triggerTapHaptic(reducedMotion: boolean): void {
  if (reducedMotion) return;
  try {
    void Promise.resolve(Haptics.selectionAsync()).catch(() => undefined);
  } catch {
    // Ignore when haptics are unavailable
  }
}

function readProbeDisplay(raw: unknown, idx: number): {
  id: string;
  title: string;
  summary: string;
  icon: string;
} {
  if (!raw || typeof raw !== 'object') {
    return {
      id: `probe-${idx}`,
      title: `【测试数据】探针 #${idx + 1}`,
      summary: '非对象占位测试数据',
      icon: '🧪',
    };
  }
  const rec = raw as Record<string, unknown>;
  return {
    id: typeof rec.id === 'string' && rec.id ? rec.id : `probe-${idx}`,
    title:
      typeof rec.title === 'string' && rec.title
        ? rec.title
        : `【测试数据】探针 #${idx + 1}`,
    summary:
      typeof rec.summary === 'string' && rec.summary
        ? rec.summary
        : '契约校验测试样本',
    icon: typeof rec.icon === 'string' && rec.icon ? rec.icon : '🧪',
  };
}

export function PlatformHubScreen({
  session,
  onDispatch,
  onOpenModule,
  onOpenCoach,
  keyboardEnabled = true,
}: PlatformHubScreenProps) {
  const { width } = useWindowDimensions();
  const isWide = width >= 768;
  const themeMode = session.themeMode;
  const palette = getCartoonPalette(themeMode);
  const visibleModules = filterPlatformModules(PLATFORM_MODULES, session.levelFilter);

  const [selectedProbeIdx, setSelectedProbeIdx] = useState<number>(0);
  const [manifestTestMode, setManifestTestMode] = useState<'builtin' | 'with-negative'>(
    'builtin'
  );

  const { getFocusProps, getFocusStyle } = useKeyboardNav({ enabled: keyboardEnabled });

  const completedModulesCount = PLATFORM_MODULES.filter(
    (m) => session.progressByModule[m.id as PlatformModuleId]?.completed
  ).length;

  function handleFilter(level: 'all' | PlatformLevel) {
    triggerTapHaptic(session.reducedMotion);
    onDispatch({ type: 'filter-level', level });
  }

  function handleEnterModuleId(id: PlatformModuleId) {
    triggerTapHaptic(session.reducedMotion);
    onOpenModule(id);
  }

  function handleEnter(mod: PlatformModuleDescriptor) {
    handleEnterModuleId(mod.id as PlatformModuleId);
  }

  const clampedProbeIdx =
    selectedProbeIdx >= 0 && selectedProbeIdx < PLATFORM_MOCK_PROBES.length
      ? selectedProbeIdx
      : 0;
  const activeProbe = PLATFORM_MOCK_PROBES[clampedProbeIdx];
  const activeProbeMeta = readProbeDisplay(activeProbe, clampedProbeIdx);
  const activeProbeCheck = validateModuleDescriptor(activeProbe);

  const manifestCandidate =
    manifestTestMode === 'builtin'
      ? PLATFORM_MODULES
      : [...PLATFORM_MODULES, activeProbe];
  const manifestCheck = validateModuleManifest(manifestCandidate);

  const adapterIds = Object.keys(PLATFORM_MODULE_ADAPTERS) as PlatformModuleId[];
  const hwBasicProg = session.progressByModule['hw-basic'];
  const hwProProg = session.progressByModule['hw-pro'];
  const swProg = session.progressByModule['sw-repair'];
  const pseudoProg = session.progressByModule['pseudo-lab'];

  return (
    <ScrollView
      style={[styles.root, { backgroundColor: palette.paperBg }]}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}
    >
      {/* Persistent Offline / Safety Disclaimer */}
      <CartoonCard
        tone="sun"
        icon="🛡️"
        title="统一交互学习平台（AIY 27 高中专业组 · 一体化版）"
        badge={`契约 v${session.contractVersion}`}
        themeMode={themeMode}
      >
        <Text style={[styles.disclaimerText, { color: palette.ink }]}>
          {session.disclaimer}
        </Text>
        <Text style={[styles.summaryMeta, { color: palette.mutedInk }]}>
          已完成真实模块：{completedModulesCount} / {PLATFORM_MODULES.length}
          （每个模块均须亲手完成模拟操作，测试探针不计入真实通关）
        </Text>
      </CartoonCard>

      {/* Mascot Guide */}
      <MascotBanner
        mood={completedModulesCount === PLATFORM_MODULES.length ? 'celebrate' : 'thinking'}
        themeMode={themeMode}
        text={
          completedModulesCount === PLATFORM_MODULES.length
            ? '四大模块已全部实操通关！你可以随时复盘任何硬件、软件或伪代码实验。'
            : '欢迎来到一体化电脑学习中心！按「硬 / 软 / 编」三大板块直达，或先筛选基础/进阶卡片动手模拟。'
        }
        subtitle={`生命周期：${session.lifecycle} ｜ 主题：${themeMode === 'dark' ? '深色黑白' : '浅色纸感'} ｜ 音效：${session.soundEnabled ? '开' : '关'} ｜ 动效：${session.reducedMotion ? '护眼降动效' : '标准'}`}
        onAskCoach={() =>
          onOpenCoach({
            stageLabel: '统一学习中心',
            contextSummary: `平台已加载 4 个模块，当前完成 ${completedModulesCount}/4。`,
          })
        }
        coachButtonLabel="🤖 问小助教"
      />

      {/* 硬 / 软 / 编 Unified Quick-Entry Cards */}
      <CartoonCard
        tone="default"
        icon="🚀"
        title="硬 · 软 · 编 三大核心板块直达"
        badge="4 合 1 入口"
        themeMode={themeMode}
      >
        <View style={[styles.pillarGrid, isWide ? styles.pillarGridWide : null]}>
          {/* 硬 · 硬件 */}
          <View
            style={[
              styles.pillarCard,
              isWide ? styles.pillarCardWide : null,
              {
                backgroundColor: palette.primarySoft,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
            ]}
          >
            <View style={styles.pillarHead}>
              <Text style={[styles.pillarTitle, { color: palette.ink }]}>
                🖥️ 硬 · 硬件装机与排障
              </Text>
              <View
                style={[
                  styles.pillarBadge,
                  { backgroundColor: palette.primary, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.pillarBadgeText, { color: palette.white }]}>
                  双模式同屏保活
                </Text>
              </View>
            </View>
            <Text style={[styles.pillarDesc, { color: palette.ink }]}>
              涵盖桌面连线、防呆装机、硅脂风道与 3渲2 机箱背面翻转 POST 自检。
            </Text>
            <Text style={[styles.pillarProgress, { color: palette.mutedInk }]}>
              基础：{hwBasicProg?.label ?? '0/4 环节'} ｜ 进阶：{hwProProg?.label ?? '待装配自检'}
            </Text>
            <View style={styles.pillarBtnRow}>
              <Pressable
                {...getFocusProps('hub-quick-hw-basic')}
                onPress={() => handleEnterModuleId('hw-basic')}
                accessibilityRole="button"
                accessibilityLabel="进入硬件基础四课"
                style={({ pressed }) => [
                  styles.pillarActionBtn,
                  {
                    backgroundColor: palette.primary,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('hub-quick-hw-basic'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.pillarActionText, { color: palette.white }]}>
                  🎒 基础四课
                </Text>
              </Pressable>
              <Pressable
                {...getFocusProps('hub-quick-hw-pro')}
                onPress={() => handleEnterModuleId('hw-pro')}
                accessibilityRole="button"
                accessibilityLabel="进入 3渲2 装机工坊"
                style={({ pressed }) => [
                  styles.pillarActionBtn,
                  {
                    backgroundColor: palette.sky,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('hub-quick-hw-pro'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.pillarActionText, { color: palette.white }]}>
                  🛠️ 3渲2 装机工坊
                </Text>
              </Pressable>
            </View>
          </View>

          {/* 软 · 软件 */}
          <View
            style={[
              styles.pillarCard,
              isWide ? styles.pillarCardWide : null,
              {
                backgroundColor: palette.skySoft,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
            ]}
          >
            <View style={styles.pillarHead}>
              <Text style={[styles.pillarTitle, { color: palette.ink }]}>
                💻 软 · 软件与系统修复
              </Text>
              <View
                style={[
                  styles.pillarBadge,
                  { backgroundColor: palette.sky, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.pillarBadgeText, { color: palette.white }]}>
                  {swProg?.label ?? '0/6 案例'}
                </Text>
              </View>
            </View>
            <Text style={[styles.pillarDesc, { color: palette.ink }]}>
              6 大纯内存仿真案例：卸载、启动修复、保存、多系统、黑白对比度与防盗版。
            </Text>
            <View style={styles.pillarBtnRow}>
              <Pressable
                {...getFocusProps('hub-quick-sw')}
                onPress={() => handleEnterModuleId('sw-repair')}
                accessibilityRole="button"
                accessibilityLabel="进入软件课程与系统修复"
                style={({ pressed }) => [
                  styles.pillarActionBtn,
                  {
                    backgroundColor: palette.accent,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('hub-quick-sw'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.pillarActionText, { color: palette.white }]}>
                  ▶ 进入软件修复（6 案例）
                </Text>
              </Pressable>
            </View>
          </View>

          {/* 编 · 伪代码 */}
          <View
            style={[
              styles.pillarCard,
              isWide ? styles.pillarCardWide : null,
              {
                backgroundColor: palette.accentSoft,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
            ]}
          >
            <View style={styles.pillarHead}>
              <Text style={[styles.pillarTitle, { color: palette.ink }]}>
                ⌨️ 编 · 伪代码实验室
              </Text>
              <View
                style={[
                  styles.pillarBadge,
                  { backgroundColor: palette.accent, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.pillarBadgeText, { color: palette.white }]}>
                  {pseudoProg?.label ?? '待改写并运行'}
                </Text>
              </View>
            </View>
            <Text style={[styles.pillarDesc, { color: palette.ink }]}>
              手写 AST 解释器、多文件管理、双语报错定位与 Python/JS 离线转译预览。
            </Text>
            <View style={styles.pillarBtnRow}>
              <Pressable
                {...getFocusProps('hub-quick-pseudo')}
                onPress={() => handleEnterModuleId('pseudo-lab')}
                accessibilityRole="button"
                accessibilityLabel="进入伪代码运行工具"
                style={({ pressed }) => [
                  styles.pillarActionBtn,
                  {
                    backgroundColor: palette.sky,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('hub-quick-pseudo'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.pillarActionText, { color: palette.white }]}>
                  ▶ 进入伪代码运行工具
                </Text>
              </Pressable>
            </View>
          </View>
        </View>
      </CartoonCard>

      {/* Filter & Global Accessibility / Theme / Sound Controls */}
      <CartoonCard
        tone="tray"
        icon="🧭"
        title="课程分层与全局无障碍开关"
        badge="主题 · 音效 · 降动效"
        themeMode={themeMode}
      >
        <View style={styles.switchRow}>
          <Pressable
            {...getFocusProps('hub-switch-theme')}
            onPress={() => {
              triggerTapHaptic(session.reducedMotion);
              onDispatch({ type: 'toggle-theme-mode' });
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: themeMode === 'dark' }}
            accessibilityLabel="切换黑白模式"
            style={({ pressed }) => [
              styles.motionToggleBtn,
              {
                backgroundColor:
                  themeMode === 'dark' ? palette.primarySoft : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('hub-switch-theme'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.motionToggleText, { color: palette.ink }]}>
              {themeMode === 'dark' ? '🌙 黑白模式：深色开' : '☀️ 黑白模式：浅色开'}
            </Text>
          </Pressable>

          <Pressable
            {...getFocusProps('hub-switch-sound')}
            onPress={() => {
              triggerTapHaptic(session.reducedMotion);
              onDispatch({ type: 'toggle-sound' });
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: session.soundEnabled }}
            accessibilityLabel="切换模拟音效开关"
            style={({ pressed }) => [
              styles.motionToggleBtn,
              {
                backgroundColor: session.soundEnabled
                  ? palette.skySoft
                  : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('hub-switch-sound'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.motionToggleText, { color: palette.ink }]}>
              {session.soundEnabled ? '🔊 音效开关：开' : '🔇 音效开关：关'}
            </Text>
          </Pressable>

          <Pressable
            {...getFocusProps('hub-switch-motion')}
            onPress={() => {
              triggerTapHaptic(session.reducedMotion);
              onDispatch({ type: 'toggle-reduced-motion' });
            }}
            accessibilityRole="switch"
            accessibilityState={{ checked: session.reducedMotion }}
            accessibilityLabel="切换护眼降动效与关闭震动模式"
            style={({ pressed }) => [
              styles.motionToggleBtn,
              {
                backgroundColor: session.reducedMotion
                  ? palette.primarySoft
                  : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('hub-switch-motion'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.motionToggleText, { color: palette.ink }]}>
              {session.reducedMotion ? '🌿 护眼降动效：开' : '✨ 卡通动效：开'}
            </Text>
          </Pressable>
        </View>

        <View style={styles.filterRow} accessibilityRole="tablist">
          {(
            [
              { id: 'all', label: '📚 全部模块 (4)' },
              { id: 'basic', label: '🌱 基础层 (2)' },
              { id: 'advanced', label: '🚀 进阶层 (2)' },
            ] as const
          ).map((item) => {
            const active = session.levelFilter === item.id;
            const focusId = `hub-filter-${item.id}`;
            return (
              <Pressable
                key={item.id}
                {...getFocusProps(focusId)}
                onPress={() => handleFilter(item.id)}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`筛选${item.label}`}
                style={({ pressed }) => [
                  styles.filterBtn,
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
                    styles.filterText,
                    { color: active ? palette.white : palette.ink },
                  ]}
                >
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
          const focusId = `hub-enter-${id}`;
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
                themeMode={themeMode}
                style={styles.moduleCardInner}
              >
                <Text style={[styles.moduleSummary, { color: palette.ink }]}>
                  {mod.summary}
                </Text>

                <View style={styles.badgeStrip}>
                  <View
                    style={[
                      styles.infoPill,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                    ]}
                  >
                    <Text style={[styles.infoPillText, { color: palette.ink }]}>
                      {isDone ? '✅ 已通关' : '⏳ 进行中'} · {prog?.label ?? '未开始'}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.infoPill,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                    ]}
                  >
                    <Text style={[styles.infoPillText, { color: palette.ink }]}>
                      👆 ≥{mod.interaction.minTapTargetPx}pt 触控
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.infoPill,
                      { backgroundColor: palette.cardBg, borderColor: palette.ink },
                    ]}
                  >
                    <Text style={[styles.infoPillText, { color: palette.ink }]}>
                      ⌨️ 键盘可达
                    </Text>
                  </View>
                </View>

                <Text style={[styles.a11yHint, { color: palette.mutedInk }]}>
                  {mod.accessibility.instructions}
                </Text>

                <View
                  style={[
                    styles.stepPreviewBox,
                    { backgroundColor: palette.paperBg, borderColor: palette.ink },
                  ]}
                >
                  {mod.interaction.steps.map((st) => (
                    <Text
                      key={st.step}
                      style={[styles.stepPreviewLine, { color: palette.ink }]}
                    >
                      • 步骤 {st.step}：{st.actionObject} → {st.stateChangePoint}
                    </Text>
                  ))}
                </View>

                <Pressable
                  {...getFocusProps(focusId)}
                  onPress={() => handleEnter(mod)}
                  accessibilityRole="button"
                  accessibilityLabel={`进入${mod.title}`}
                  style={({ pressed }) => [
                    styles.enterBtn,
                    {
                      backgroundColor: isDone ? palette.primary : palette.accent,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    getFocusStyle(focusId),
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.enterBtnText, { color: palette.white }]}>
                    {isDone ? `🔁 再次进入「${mod.title}」` : `▶ 进入「${mod.title}」`}
                  </Text>
                </Pressable>
              </CartoonCard>
            </View>
          );
        })}
      </View>

      {/* PLATFORM_MODULE_ADAPTERS Live Status Summary */}
      <CartoonCard
        tone="sky"
        icon="🔌"
        title="统一模块适配器实时状态（LearningModuleAdapter）"
        badge={`${adapterIds.length} 个已挂载`}
        themeMode={themeMode}
      >
        <View style={styles.adapterGrid}>
          {ADAPTER_META.map((item) => {
            const adapter = PLATFORM_MODULE_ADAPTERS[item.id];
            const prog = session.progressByModule[item.id];
            const isActive = session.activeModuleId === item.id;
            return (
              <View
                key={item.id}
                style={[
                  styles.adapterTile,
                  {
                    backgroundColor: palette.cardBg,
                    borderColor: isActive ? palette.primary : palette.ink,
                  },
                ]}
              >
                <View style={styles.adapterHead}>
                  <Text style={[styles.adapterTitle, { color: palette.ink }]}>
                    {item.icon} {item.title}
                  </Text>
                  <Text style={[styles.adapterPillar, { color: palette.mutedInk }]}>
                    {item.pillar}
                  </Text>
                </View>
                <Text style={[styles.adapterMeta, { color: palette.mutedInk }]}>
                  ID: {adapter.id} ｜ 接口：mount / dispatch / reset / dispose
                </Text>
                <Text style={[styles.adapterProg, { color: palette.ink }]}>
                  {prog?.completed ? '✅' : '⏳'} 进度 {prog?.completedSteps ?? 0}/
                  {prog?.totalSteps ?? 0}（{prog?.label ?? '未开始'}）
                </Text>
              </View>
            );
          })}
        </View>
      </CartoonCard>

      {/* PI7 Lifecycle Resilience Demo (simulate-error -> retry-module) */}
      <CartoonCard
        tone="accent"
        icon="🩺"
        title="PI7 模块生命周期异常与重试演示"
        badge={`状态: ${session.lifecycle}`}
        themeMode={themeMode}
      >
        <Text style={[styles.sectionDesc, { color: palette.ink }]}>
          演示模块在加载失败时进入 error 隔离态并支持一键重试或退出，绝不污染已完成课程进度。
        </Text>
        <View style={styles.pi7BtnRow}>
          <Pressable
            {...getFocusProps('hub-pi7-simulate-error')}
            onPress={() => {
              triggerTapHaptic(session.reducedMotion);
              onDispatch({
                type: 'simulate-error',
                code: 'PI7_DEMO_ERR',
                message: '【演示异常】模拟模块资源加载失败，可点击「重试恢复」或「退出清理」。',
              });
            }}
            accessibilityRole="button"
            accessibilityLabel="模拟模块加载异常"
            style={({ pressed }) => [
              styles.pi7Btn,
              {
                backgroundColor: palette.danger,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('hub-pi7-simulate-error'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.pi7BtnText, { color: palette.white }]}>
              ⚠️ 模拟异常
            </Text>
          </Pressable>

          <Pressable
            {...getFocusProps('hub-pi7-retry')}
            onPress={() => {
              triggerTapHaptic(session.reducedMotion);
              onDispatch({ type: 'retry-module' });
            }}
            accessibilityRole="button"
            accessibilityLabel="重试恢复模块状态"
            style={({ pressed }) => [
              styles.pi7Btn,
              {
                backgroundColor: palette.primary,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('hub-pi7-retry'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.pi7BtnText, { color: palette.white }]}>
              🔄 重试恢复
            </Text>
          </Pressable>

          <Pressable
            {...getFocusProps('hub-pi7-exit')}
            onPress={() => {
              triggerTapHaptic(session.reducedMotion);
              onDispatch({ type: 'exit-module' });
            }}
            accessibilityRole="button"
            accessibilityLabel="退出并清理当前错误状态"
            style={({ pressed }) => [
              styles.pi7Btn,
              {
                backgroundColor: palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('hub-pi7-exit'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.pi7BtnText, { color: palette.ink }]}>
              🧹 退出清理
            </Text>
          </Pressable>
        </View>
        {session.lastError ? (
          <View
            style={[
              styles.validationBox,
              { backgroundColor: palette.dangerSoft, borderColor: palette.danger },
            ]}
          >
            <Text style={[styles.validationTitle, { color: palette.danger }]}>
              当前错误码：{session.lastError.code}
            </Text>
            <Text style={[styles.validationMsg, { color: palette.ink }]}>
              {session.lastError.message}
            </Text>
          </View>
        ) : null}
      </CartoonCard>

      {/* PI9 Contract Validator & Negative-Example Inspector */}
      <CartoonCard
        tone="default"
        icon="🧪"
        title="PI9 契约校验器与负例探针检测（测试数据）"
        badge="测试数据 · 隔离计数"
        themeMode={themeMode}
      >
        <Text style={[styles.sectionDesc, { color: palette.ink }]}>
          以下 4 组样本来自 PLATFORM_MOCK_PROBES（显式标注为测试数据，绝不计入真实课程通关）：1 个合规占位探针与 3 个应被拦截的负例。
        </Text>

        <View style={styles.probeList}>
          {PLATFORM_MOCK_PROBES.map((probe, idx) => {
            const meta = readProbeDisplay(probe, idx);
            const selected = idx === clampedProbeIdx;
            const check = validateModuleDescriptor(probe);
            const focusId = `hub-pi9-probe-${idx}`;
            return (
              <Pressable
                key={meta.id}
                {...getFocusProps(focusId)}
                onPress={() => {
                  triggerTapHaptic(session.reducedMotion);
                  setSelectedProbeIdx(idx);
                }}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`检查测试数据 ${meta.title}`}
                style={({ pressed }) => [
                  styles.probeBtn,
                  {
                    backgroundColor: selected
                      ? check.ok
                        ? palette.primarySoft
                        : palette.dangerSoft
                      : palette.paperBg,
                    borderColor: selected
                      ? check.ok
                        ? palette.primary
                        : palette.danger
                      : palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle(focusId),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.probeBtnText, { color: palette.ink }]}>
                  {meta.icon} {meta.id} · {check.ok ? '✅ 合规' : `❌ ${check.code}`}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View
          style={[
            styles.validationBox,
            {
              backgroundColor: activeProbeCheck.ok
                ? palette.primarySoft
                : palette.dangerSoft,
              borderColor: activeProbeCheck.ok ? palette.primary : palette.danger,
            },
          ]}
        >
          <Text style={[styles.validationTitle, { color: palette.ink }]}>
            {activeProbeMeta.icon} {activeProbeMeta.title}（测试数据）
          </Text>
          <Text style={[styles.validationMsg, { color: palette.mutedInk }]}>
            {activeProbeMeta.summary}
          </Text>
          <Text
            style={[
              styles.validationVerdict,
              { color: activeProbeCheck.ok ? palette.primary : palette.danger },
            ]}
          >
            {activeProbeCheck.ok
              ? `✅ validateModuleDescriptor 通过：符合契约 v${session.contractVersion} 强交互规范（仅作测试数据展示）`
              : `❌ validateModuleDescriptor 拦截 [${activeProbeCheck.code}]：${activeProbeCheck.message}`}
          </Text>
        </View>

        <View style={styles.manifestToggleRow}>
          <Pressable
            {...getFocusProps('hub-pi9-manifest-builtin')}
            onPress={() => {
              triggerTapHaptic(session.reducedMotion);
              setManifestTestMode('builtin');
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: manifestTestMode === 'builtin' }}
            accessibilityLabel="校验 4 个内置课程清单"
            style={({ pressed }) => [
              styles.manifestBtn,
              {
                backgroundColor:
                  manifestTestMode === 'builtin' ? palette.primary : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('hub-pi9-manifest-builtin'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text
              style={[
                styles.manifestBtnText,
                { color: manifestTestMode === 'builtin' ? palette.white : palette.ink },
              ]}
            >
              📋 校验内置清单 (4 模块)
            </Text>
          </Pressable>

          <Pressable
            {...getFocusProps('hub-pi9-manifest-negative')}
            onPress={() => {
              triggerTapHaptic(session.reducedMotion);
              setManifestTestMode('with-negative');
            }}
            accessibilityRole="button"
            accessibilityState={{ selected: manifestTestMode === 'with-negative' }}
            accessibilityLabel="校验内置清单拼接当前测试探针"
            style={({ pressed }) => [
              styles.manifestBtn,
              {
                backgroundColor:
                  manifestTestMode === 'with-negative'
                    ? palette.accent
                    : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('hub-pi9-manifest-negative'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text
              style={[
                styles.manifestBtnText,
                {
                  color:
                    manifestTestMode === 'with-negative' ? palette.white : palette.ink,
                },
              ]}
            >
              🧪 拼接当前测试探针校验
            </Text>
          </Pressable>
        </View>

        <View
          style={[
            styles.validationBox,
            {
              backgroundColor: manifestCheck.ok
                ? palette.skySoft
                : palette.dangerSoft,
              borderColor: manifestCheck.ok ? palette.sky : palette.danger,
            },
          ]}
        >
          <Text style={[styles.validationVerdict, { color: palette.ink }]}>
            {manifestCheck.ok
              ? `✅ validateModuleManifest 通过：共 ${manifestCheck.modules.length} 个模块满足 v${session.contractVersion} 契约${manifestTestMode === 'with-negative' ? '（含测试数据探针，不计入真实通关）' : ''}。`
              : `❌ validateModuleManifest 拦截 [${manifestCheck.code}]：${manifestCheck.message}`}
          </Text>
        </View>
      </CartoonCard>

      {/* Platform Session Event Log */}
      <CartoonCard
        tone="default"
        icon="🧾"
        title="平台调度与状态变更记录"
        themeMode={themeMode}
      >
        {session.eventLog.slice(-6).map((ev, idx) => (
          <Text
            key={`${ev.type}-${idx}`}
            style={[styles.logLine, { color: palette.mutedInk }]}
          >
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
  pillarGrid: {
    gap: CARTOON_SPACING.sm,
  },
  pillarGridWide: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'stretch',
  },
  pillarCard: {
    width: '100%',
    padding: CARTOON_SPACING.md,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    gap: 8,
    justifyContent: 'space-between',
    ...CARTOON_HARD_SHADOW_SM,
  },
  pillarCardWide: {
    flex: 1,
    minWidth: 220,
  },
  pillarHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 6,
  },
  pillarTitle: {
    fontSize: CARTOON_TYPOGRAPHY.titleMd,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  pillarBadge: {
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
  pillarBadgeText: {
    fontSize: 11,
    fontWeight: '800',
    color: CARTOON_PALETTE.white,
  },
  pillarDesc: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '600',
    lineHeight: 19,
  },
  pillarProgress: {
    fontSize: 12,
    fontWeight: '800',
  },
  pillarBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 4,
  },
  pillarActionBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  pillarActionText: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.white,
  },
  switchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.xs,
    marginBottom: CARTOON_SPACING.sm,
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
  filterText: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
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
  enterBtnText: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    fontWeight: '900',
    color: CARTOON_PALETTE.white,
  },
  adapterGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.sm,
  },
  adapterTile: {
    flexGrow: 1,
    minWidth: 220,
    padding: CARTOON_SPACING.sm,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    gap: 4,
  },
  adapterHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  adapterTitle: {
    fontSize: 14,
    fontWeight: '900',
  },
  adapterPillar: {
    fontSize: 11,
    fontWeight: '800',
  },
  adapterMeta: {
    fontSize: 11,
    fontWeight: '700',
  },
  adapterProg: {
    fontSize: 12,
    fontWeight: '800',
  },
  sectionDesc: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '600',
    lineHeight: 19,
    marginBottom: CARTOON_SPACING.xs,
  },
  pi7BtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.xs,
  },
  pi7Btn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  pi7BtnText: {
    fontSize: 13,
    fontWeight: '900',
  },
  probeList: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.xs,
    marginBottom: CARTOON_SPACING.sm,
  },
  probeBtn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  probeBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  validationBox: {
    marginTop: CARTOON_SPACING.xs,
    padding: CARTOON_SPACING.sm,
    borderWidth: 2,
    borderRadius: CARTOON_RADIUS.md,
    gap: 4,
  },
  validationTitle: {
    fontSize: 14,
    fontWeight: '900',
  },
  validationMsg: {
    fontSize: 12,
    fontWeight: '600',
    lineHeight: 18,
  },
  validationVerdict: {
    fontSize: 13,
    fontWeight: '800',
    lineHeight: 19,
  },
  manifestToggleRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.xs,
    marginTop: CARTOON_SPACING.sm,
  },
  manifestBtn: {
    minWidth: MIN_TAP_TARGET,
    minHeight: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  manifestBtnText: {
    fontSize: 12,
    fontWeight: '800',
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
