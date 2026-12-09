import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { type createDeepSeekCoach } from '../ai/deepseekCoach.ts';
import { Cartoon3DStage } from '../components/Cartoon3DStage.tsx';
import { CartoonCard } from '../components/CartoonCard.tsx';
import { MascotBanner } from '../components/MascotBanner.tsx';
import {
  CATEGORIES,
  getCaseProfile,
  partsFiltered,
  type HardwarePart,
  type PartCategory,
} from '../domain/catalog.ts';
import { BUILD_SAFETY_DISCLAIMER, type FeedbackKind } from '../domain/courseMachine.ts';
import { type InventorTopicId } from '../domain/inventors.ts';
import { type ModuleProgressSummary } from '../domain/platformRegistry.ts';
import {
  IDEAL_PASTE_ML,
  PASTE_PATTERNS,
  applyProStudioAction,
  checkCompatibility,
  createProStudioState,
  evaluatePaste,
  getHighlightedErrorCategories,
  isBuildComplete,
  scoreBuild,
  thermalReport,
  type CoolerOrientationDeg,
  type DisplayCableTarget,
  type PastePatternId,
  type PostDebugLed,
  type ProStudioAction,
  type ProStudioState,
  type PsuOrientationDeg,
} from '../domain/proStudio.ts';
import { useKeyboardNav } from '../hooks/useKeyboardNav.ts';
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
  type ThemeMode,
} from '../theme/cartoonTokens.ts';
import {
  createCaseFlipState,
  setCaseFace,
  stepCaseFlip,
  toggleCaseFlip,
  type CaseFlipState,
  type CaseHotspotId,
} from '../three/caseFlip.ts';
import {
  type ToonSceneBeepEvent,
  type ToonSceneSnapshot,
} from '../three/toonSceneHtml.ts';

export interface ProCoachContext {
  stageLabel?: string;
  contextSummary?: string;
  latestErrorCode?: string;
  latestErrorText?: string;
  initialPrompt?: string;
}

export interface ProStudioScreenProps {
  coach: ReturnType<typeof createDeepSeekCoach>;
  onOpenCoach: (opts?: ProCoachContext) => void;
  onContextChange?: (ctx: ProCoachContext) => void;
  onProgressChange?: (summary: ModuleProgressSummary) => void;
  reducedMotion?: boolean;
  themeMode?: ThemeMode;
  soundEnabled?: boolean;
  onOpenInventor?: (topic: InventorTopicId) => void;
  onSwitchHardwareSubMode?: (subMode: 'basic' | 'pro') => void;
  onStepChange?: (info: { sectionLabel: string; stepBadge: string }) => void;
  keyboardEnabled?: boolean;
}

const DEBUG_LEDS: ReadonlyArray<{ id: PostDebugLed; label: string }> = [
  { id: 'CPU', label: 'CPU' },
  { id: 'DRAM', label: 'DRAM' },
  { id: 'VGA', label: 'VGA' },
  { id: 'BOOT', label: 'BOOT' },
  { id: 'OK', label: 'OK' },
];

const COOLER_DEG_OPTIONS: ReadonlyArray<{ deg: CoolerOrientationDeg; label: string }> = [
  { deg: 0, label: '0° 前→后（标准）' },
  { deg: 90, label: '90° 下→上' },
  { deg: 180, label: '180° 后→前（反向）' },
  { deg: 270, label: '270° 上→下' },
];

const PSU_DEG_OPTIONS: ReadonlyArray<{ deg: PsuOrientationDeg; label: string }> = [
  { deg: 0, label: '0° 朝网孔进风（标准）' },
  { deg: 180, label: '180° 朝托盘（闷罐）' },
];

const PASTE_AMOUNT_PRESETS: ReadonlyArray<{ ml: number; label: string }> = [
  { ml: 0.03, label: '0.03ml 偏少' },
  { ml: 0.1, label: '0.10ml 标准' },
  { ml: 0.2, label: '0.20ml 偏多' },
  { ml: 0.35, label: '0.35ml 溢出' },
];

const PASTE_OFFSET_PRESETS: ReadonlyArray<{ cm: number; label: string }> = [
  { cm: 0, label: '0cm 居中' },
  { cm: 0.8, label: '0.8cm 略偏' },
  { cm: 1.8, label: '1.8cm 挤歪' },
];

const CATEGORY_TO_INVENTOR_TOPIC: Record<PartCategory, InventorTopicId> = {
  case: 'case',
  motherboard: 'motherboard',
  cpu: 'cpu',
  cooler: 'cooler',
  ram: 'ram',
  gpu: 'gpu',
  storage: 'storage',
  psu: 'psu',
};

const PRO_EXPLODED_STEPS: ReadonlyArray<{
  id: PartCategory;
  label: string;
  tip: string;
}> = [
  {
    id: 'case',
    label: '爆炸拆解 1/8 · 机箱骨架与风道',
    tip: '先核对机箱版型（ATX/mATX/ITX）、显卡限长（mm）与散热器限高（mm）。',
  },
  {
    id: 'motherboard',
    label: '爆炸拆解 2/8 · 主板定位与版型',
    tip: '主板螺丝孔位需与机箱铜柱对齐，并核对 CPU 插槽与内存代数（DDR4/DDR5）。',
  },
  {
    id: 'cpu',
    label: '爆炸拆解 3/8 · CPU 中央处理器',
    tip: 'AM5/LGA1700 插槽必须与主板一致，装好后在顶盖中央点 0.10ml 黄豆大小硅脂。',
  },
  {
    id: 'cooler',
    label: '爆炸拆解 4/8 · 散热器与风道朝向',
    tip: '保持 0° 前进后出风道；拆下重装散热器时必须擦净旧硅脂再重涂。',
  },
  {
    id: 'ram',
    label: '爆炸拆解 5/8 · 内存条 (RAM)',
    tip: 'DDR4 与 DDR5 防呆缺口不同，不可混插；垂直压紧直到两侧卡扣扣牢。',
  },
  {
    id: 'gpu',
    label: '爆炸拆解 6/8 · 独立显卡 (GPU)',
    tip: '确认显卡长度不超过机箱限长；装入独显后显示器信号线要插到独显口。',
  },
  {
    id: 'storage',
    label: '爆炸拆解 7/8 · 固态硬盘 (SSD)',
    tip: 'NVMe M.2 固态直接走主板 PCIe 通道，装好后用尾端小螺丝压紧固定。',
  },
  {
    id: 'psu',
    label: '爆炸拆解 8/8 · 电源与背面总开关',
    tip: '电源风扇朝底部网孔进风（0°），开机前确认 AC 电源线插紧且背面开关拨到 I。',
  },
];

const CATEGORY_HINTS: Record<PartCategory, string> = {
  case: '先选定机箱尺寸（ATX 兼容性最宽松，ITX 需严格控制显卡长度和散热器高度）。',
  motherboard: '主板决定了 CPU 插槽类型（AM5 / LGA1700）与内存规格（DDR4 / DDR5）。',
  cpu: '处理器需与主板同插槽，装好后别忘了涂抹约 0.10ml 导热硅脂。',
  cooler: '风冷高度不能超过机箱限高，风道推荐 0° 前→后。',
  ram: '注意主板内存代数：DDR4 与 DDR5 接口防呆不同，无法互插。',
  gpu: '留意显卡长度是否超过机箱限长，且装独显后显示器信号线要接独显口。',
  storage: 'NVMe 固态硬盘承担系统与游戏加载，缺少固态时 POST 会停在 BOOT 灯。',
  psu: '电源额定瓦数建议留出整机功耗 1.35 倍余量，背面记得插电源线并拨到 I。',
};

function triggerHaptic(kind: FeedbackKind, reducedMotion?: boolean): void {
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

export function ProStudioScreen({
  coach: _coach,
  onOpenCoach,
  onContextChange,
  onProgressChange,
  reducedMotion,
  themeMode = 'light',
  soundEnabled = true,
  onOpenInventor,
  onSwitchHardwareSubMode,
  onStepChange,
  keyboardEnabled = true,
}: ProStudioScreenProps) {
  const { width } = useWindowDimensions();
  const isSideBySide = width >= 768;
  const palette = getCartoonPalette(themeMode);

  const [studio, setStudio] = useState<ProStudioState>(() => createProStudioState());
  const studioRef = useRef<ProStudioState>(studio);
  studioRef.current = studio;

  const [flipState, setFlipState] = useState<CaseFlipState>(() => createCaseFlipState('front'));
  const [activeCategory, setActiveCategory] = useState<PartCategory>('case');
  const activeCategoryRef = useRef<PartCategory>(activeCategory);
  activeCategoryRef.current = activeCategory;

  const [activeVendor, setActiveVendor] = useState<string | null>(null);
  const [studyMode, setStudyMode] = useState<'learn' | 'practice'>('learn');
  const [showLabels, setShowLabels] = useState<boolean>(false);
  const [exploded, setExploded] = useState<boolean>(false);
  const [explodedStep, setExplodedStep] = useState<number>(0);
  const [realTimeErrorsEnabled, setRealTimeErrorsEnabled] = useState<boolean>(true);
  const realTimeErrorsRef = useRef<boolean>(realTimeErrorsEnabled);
  realTimeErrorsRef.current = realTimeErrorsEnabled;

  const [stepsCollapsed, setStepsCollapsed] = useState<boolean>(false);
  const [learnHintText, setLearnHintText] = useState<string | null>(null);

  const beepSeqRef = useRef<number>(0);
  const [beepTrigger, setBeepTrigger] = useState<ToonSceneBeepEvent | undefined>(undefined);

  const onContextChangeRef = useRef(onContextChange);
  onContextChangeRef.current = onContextChange;
  const onProgressChangeRef = useRef(onProgressChange);
  onProgressChangeRef.current = onProgressChange;
  const onStepChangeRef = useRef(onStepChange);
  onStepChangeRef.current = onStepChange;

  function fireBeep(kind: ToonSceneBeepEvent['kind']): void {
    beepSeqRef.current += 1;
    setBeepTrigger({ seq: beepSeqRef.current, kind });
  }

  // Smoothly advance 180° case flip animation
  useEffect(() => {
    if (!flipState.isAnimating) return;
    let rafId = 0;
    let lastTs = Date.now();

    const tick = () => {
      const now = Date.now();
      const delta = Math.max(1, now - lastTs);
      lastTs = now;
      setFlipState((prev) => stepCaseFlip(prev, delta));
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [flipState.isAnimating]);

  const caseProfile = useMemo(
    () => getCaseProfile(studio.parts.case),
    [studio.parts.case]
  );
  const issues = useMemo(() => checkCompatibility(studio.parts), [studio.parts]);
  const buildComplete = useMemo(() => isBuildComplete(studio.parts), [studio.parts]);
  const score = useMemo(() => scoreBuild(studio.parts), [studio.parts]);
  const thermal = useMemo(
    () =>
      thermalReport({
        parts: studio.parts,
        paste: studio.paste,
        coolerDeg: studio.coolerDeg,
        psuDeg: studio.psuDeg,
      }),
    [studio.parts, studio.paste, studio.coolerDeg, studio.psuDeg]
  );

  const pasteEval = useMemo(() => {
    if (!studio.paste) return null;
    return evaluatePaste(studio.paste);
  }, [studio.paste]);

  const categoryParts = useMemo(
    () => partsFiltered({ category: activeCategory, vendor: activeVendor }),
    [activeCategory, activeVendor]
  );

  const categoryVendors = useMemo(() => {
    const allInCat = partsFiltered({ category: activeCategory });
    return [...new Set(allInCat.map((p) => p.vendor))];
  }, [activeCategory]);

  const errorIssues = useMemo(() => issues.filter((i) => i.level === 'error'), [issues]);
  const warnIssues = useMemo(() => issues.filter((i) => i.level === 'warn'), [issues]);
  const infoIssues = useMemo(() => issues.filter((i) => i.level === 'info'), [issues]);

  const installedCount = useMemo(
    () => CATEGORIES.filter((c) => Boolean(studio.parts[c.id])).length,
    [studio.parts]
  );

  const highlightedErrors = useMemo<PartCategory[]>(() => {
    if (realTimeErrorsEnabled || studio.lastPost) {
      return getHighlightedErrorCategories(studio.parts, studio.lastPost);
    }
    return [];
  }, [realTimeErrorsEnabled, studio.lastPost, studio.parts]);

  const activeCategoryMeta = useMemo(
    () => CATEGORIES.find((c) => c.id === activeCategory) ?? CATEGORIES[0],
    [activeCategory]
  );

  useEffect(() => {
    const sectionLabel = exploded
      ? PRO_EXPLODED_STEPS[explodedStep]?.label ?? '3渲2 爆炸拆解'
      : `3渲2 工坊 · ${activeCategoryMeta.label}`;
    const stepBadge = studio.lastPost?.booted
      ? 'POST ✓'
      : `${installedCount}/${CATEGORIES.length}`;
    onStepChangeRef.current?.({ sectionLabel, stepBadge });
  }, [activeCategoryMeta.label, exploded, explodedStep, installedCount, onStepChange, studio.lastPost]);

  const contextSummary = useMemo(() => {
    const installedNames = CATEGORIES.filter((c) => Boolean(studio.parts[c.id]))
      .map((c) => `${c.label}:${studio.parts[c.id]?.name}`)
      .join('；');
    return `机箱 ${caseProfile.formFactor}（限长${caseProfile.gpuMaxMM}mm / 限高${caseProfile.coolerMaxMM}mm，模式=${studyMode === 'learn' ? '学习' : '练习'}）；已装：${installedNames || '暂无'}；背面接线：AC=${studio.wiring.psuCordPlugged ? '已插' : '未插'}，开关=${studio.wiring.psuSwitchOn ? 'I' : 'O'}，显示线=${studio.wiring.displayCableTarget}，跳线=${studio.wiring.frontPanelPowerWired ? '已接' : '未接'}。`;
  }, [caseProfile, studio.parts, studio.wiring, studyMode]);

  useEffect(() => {
    const firstErr = studio.lastPost && !studio.lastPost.booted
      ? studio.lastPost.errors[0]
      : errorIssues[0];
    onContextChangeRef.current?.({
      stageLabel: `Pro 装机工坊 · ${caseProfile.formFactor}`,
      contextSummary,
      latestErrorCode: firstErr?.code ?? studio.lastPost?.stage,
      latestErrorText:
        firstErr?.text ?? (studio.feedback.kind === 'error' ? studio.feedback.text : undefined),
    });
  }, [caseProfile.formFactor, contextSummary, errorIssues, onContextChange, studio.feedback, studio.lastPost]);

  function dispatchStudio(action: ProStudioAction) {
    const res = applyProStudioAction(studioRef.current, action);
    studioRef.current = res.state;
    setStudio(res.state);
    triggerHaptic(res.feedback.kind, reducedMotion);

    if (action.type === 'run-post') {
      if (res.state.lastPost?.booted) {
        fireBeep('ok');
      } else {
        fireBeep('alarm');
      }
      return;
    }

    if (res.feedback.kind === 'error') {
      if (realTimeErrorsRef.current) {
        fireBeep('error');
      }
    } else if (res.feedback.kind === 'ok') {
      fireBeep('ok');
    }
  }

  useEffect(() => {
    const compatReady = buildComplete && errorIssues.length === 0;
    const pasteReady = Boolean(pasteEval && pasteEval.coverage >= 0.7 && !pasteEval.spill);
    const postReady = Boolean(studio.lastPost?.booted);
    const doneSteps = (compatReady ? 1 : 0) + (pasteReady ? 1 : 0) + (postReady ? 1 : 0);
    onProgressChangeRef.current?.({
      completedSteps: doneSteps,
      totalSteps: 3,
      completed: compatReady && postReady,
      label: postReady ? '装配 + POST 点亮完成' : `${doneSteps}/3 阶段`,
    });
  }, [buildComplete, errorIssues.length, pasteEval, studio.lastPost]);

  function loadItxConflictDrill() {
    let next = createProStudioState();
    const conflictIds = [
      'case-itx-cube',
      'mb-asus-b650e-f',
      'cpu-amd-7800x3d',
      'cooler-noctua-nhd15',
      'ram-kingston-ddr4-3200',
      'gpu-nvidia-4070tis',
      'ssd-samsung-990pro',
      'psu-seasonic-gx650',
    ];
    for (const id of conflictIds) {
      next = applyProStudioAction(next, { type: 'select-part', partId: id }).state;
    }
    next = applyProStudioAction(next, {
      type: 'set-paste',
      patternId: 'dot',
      amountMl: IDEAL_PASTE_ML,
      offsetCm: 0,
    }).state;
    next.feedback = {
      kind: 'error',
      text: '已载入「迷你 ITX 冲突演练」：故意把 ATX 大板、336mm 长显卡、165mm 塔冷与 DDR4 塞进 16L ITX 机箱，快看看下面报了哪些兼容冲突！',
    };
    studioRef.current = next;
    setStudio(next);
    triggerHaptic('error', reducedMotion);
    if (realTimeErrorsRef.current) {
      fireBeep('alarm');
    }
  }

  function handleFlipToggle() {
    triggerHaptic('info', reducedMotion);
    setFlipState((prev) => toggleCaseFlip(prev));
  }

  const handleFlipToggleRef = useRef(handleFlipToggle);
  handleFlipToggleRef.current = handleFlipToggle;

  function handleHotspotPress(id: CaseHotspotId, _actionType: string) {
    switch (id) {
      case 'rear-mb-io':
        dispatchStudio({ type: 'set-display-cable', target: 'motherboard' });
        break;
      case 'rear-gpu-port':
        dispatchStudio({ type: 'set-display-cable', target: 'gpu' });
        break;
      case 'rear-psu-inlet':
        dispatchStudio({ type: 'toggle-psu-cord' });
        break;
      case 'rear-psu-switch':
        dispatchStudio({ type: 'toggle-psu-switch' });
        break;
      case 'rear-front-panel':
        dispatchStudio({ type: 'toggle-front-panel-power' });
        break;
      case 'case-body':
        break;
    }
  }

  const focusActionsRef = useRef<Record<string, () => void>>({});
  focusActionsRef.current = {};

  function registerFocusAction(id: string, action: () => void) {
    focusActionsRef.current[id] = action;
  }

  const focusedIdRef = useRef<string | null>(null);

  const { focusedId, getFocusProps, getFocusStyle } = useKeyboardNav({
    enabled: keyboardEnabled,
    shortcuts: [
      {
        key: 'ArrowLeft',
        handler: () => {
          const idx = CATEGORIES.findIndex((c) => c.id === activeCategoryRef.current);
          const prevIdx = (idx - 1 + CATEGORIES.length) % CATEGORIES.length;
          setActiveCategory(CATEGORIES[prevIdx].id);
          setActiveVendor(null);
        },
      },
      {
        key: 'ArrowRight',
        handler: () => {
          const idx = CATEGORIES.findIndex((c) => c.id === activeCategoryRef.current);
          const nextIdx = (idx + 1) % CATEGORIES.length;
          setActiveCategory(CATEGORIES[nextIdx].id);
          setActiveVendor(null);
        },
      },
      {
        key: 'f',
        handler: () => {
          handleFlipToggleRef.current();
        },
      },
      {
        key: ' ',
        handler: () => {
          const curFocused = focusedIdRef.current;
          if (curFocused && focusActionsRef.current[curFocused]) {
            focusActionsRef.current[curFocused]();
          } else {
            handleFlipToggleRef.current();
          }
        },
      },
    ],
  });
  focusedIdRef.current = focusedId;

  const activeInventorTopic: InventorTopicId = useMemo(() => {
    if (exploded) {
      const stepCat = PRO_EXPLODED_STEPS[explodedStep]?.id ?? 'case';
      return CATEGORY_TO_INVENTOR_TOPIC[stepCat];
    }
    return CATEGORY_TO_INVENTOR_TOPIC[activeCategory];
  }, [activeCategory, exploded, explodedStep]);

  const stageProgress = useMemo(() => {
    if (studyMode !== 'learn') return undefined;
    if (exploded) {
      const stepInfo = PRO_EXPLODED_STEPS[explodedStep] ?? PRO_EXPLODED_STEPS[0];
      return {
        current: explodedStep + 1,
        total: PRO_EXPLODED_STEPS.length,
        label: stepInfo.label,
      };
    }
    return {
      current: installedCount,
      total: CATEGORIES.length,
      label: `3渲2 工坊 · ${installedCount}/${CATEGORIES.length} 核心配件`,
    };
  }, [exploded, explodedStep, installedCount, studyMode]);

  function handleLightbulbHint() {
    if (exploded) {
      const stepInfo = PRO_EXPLODED_STEPS[explodedStep] ?? PRO_EXPLODED_STEPS[0];
      setLearnHintText(`💡 ${stepInfo.label}：${stepInfo.tip}`);
      return;
    }
    if (errorIssues.length > 0) {
      setLearnHintText(`💡 兼容提醒：${errorIssues[0].text}（先点下方「AI 解释」或切换同类兼容件）`);
      return;
    }
    setLearnHintText(`💡 ${activeCategoryMeta.label}选配提示：${CATEGORY_HINTS[activeCategory]}`);
  }

  const snapshot = useMemo<ToonSceneSnapshot>(() => {
    const installedCategories = CATEGORIES.filter((c) => Boolean(studio.parts[c.id])).map(
      (c) => c.id
    );
    return {
      mode: 'pro',
      face: flipState.targetFace,
      themeMode,
      showLabels,
      exploded,
      explodedStep,
      soundEnabled,
      highlightedErrors,
      beepEvent: beepTrigger,
      pro: {
        caseProfile,
        installedCategories,
        hasDiscreteGpu: Boolean(studio.parts.gpu),
        coolerDeg: studio.coolerDeg,
        psuDeg: studio.psuDeg,
        wiring: studio.wiring,
        postBooted: Boolean(studio.lastPost?.booted),
      },
    };
  }, [
    beepTrigger,
    caseProfile,
    exploded,
    explodedStep,
    flipState.targetFace,
    highlightedErrors,
    showLabels,
    soundEnabled,
    studio,
    themeMode,
  ]);

  const askCoach = (opts?: Partial<ProCoachContext>) => {
    onOpenCoach({
      stageLabel: `Pro 装机工坊 · ${caseProfile.formFactor}`,
      contextSummary,
      ...opts,
    });
  };

  const renderStageToolbar = () => {
    const currentExplodedMeta = PRO_EXPLODED_STEPS[explodedStep] ?? PRO_EXPLODED_STEPS[0];

    registerFocusAction('pro-switch-basic', () => onSwitchHardwareSubMode?.('basic'));
    registerFocusAction('pro-study-mode', () => {
      setStudyMode((prev) => (prev === 'learn' ? 'practice' : 'learn'));
      setLearnHintText(null);
    });
    registerFocusAction('pro-toggle-labels', () => setShowLabels((prev) => !prev));
    registerFocusAction('pro-toggle-exploded', () => setExploded((prev) => !prev));
    registerFocusAction('pro-toggle-realtime-err', () =>
      setRealTimeErrorsEnabled((prev) => !prev)
    );
    registerFocusAction('pro-inventor-btn', () => onOpenInventor?.(activeInventorTopic));
    registerFocusAction('pro-collapse-steps', () => setStepsCollapsed((prev) => !prev));
    registerFocusAction('pro-exploded-prev', () =>
      setExplodedStep((s) => Math.max(0, s - 1))
    );
    registerFocusAction('pro-exploded-next', () =>
      setExplodedStep((s) => Math.min(PRO_EXPLODED_STEPS.length - 1, s + 1))
    );

    return (
      <View
        style={[
          styles.stageToolbar,
          {
            backgroundColor: palette.cardBg,
            borderColor: palette.ink,
            shadowColor: palette.ink,
          },
        ]}
      >
        <View style={styles.toolbarGroup}>
          <Pressable
            onPress={() => onSwitchHardwareSubMode?.('basic')}
            accessibilityRole="button"
            accessibilityLabel="切换到基础四课"
            {...getFocusProps('pro-switch-basic')}
            style={({ pressed }) => [
              styles.toolbarBtn,
              {
                backgroundColor: palette.skySoft,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pro-switch-basic'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>🎒 基础四课</Text>
          </Pressable>

          <Pressable
            onPress={() => {
              setStudyMode((prev) => (prev === 'learn' ? 'practice' : 'learn'));
              setLearnHintText(null);
            }}
            accessibilityRole="button"
            accessibilityLabel={
              studyMode === 'learn' ? '切换到练习模式（隐藏提示）' : '切换到学习模式（显示引导）'
            }
            {...getFocusProps('pro-study-mode')}
            style={({ pressed }) => [
              styles.toolbarBtn,
              {
                backgroundColor: studyMode === 'learn' ? palette.primarySoft : palette.accentSoft,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pro-study-mode'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>
              {studyMode === 'learn' ? '📖 学习模式' : '📝 练习模式'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setShowLabels((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={showLabels ? '隐藏部件标签' : '显示部件标签'}
            {...getFocusProps('pro-toggle-labels')}
            style={({ pressed }) => [
              styles.toolbarBtn,
              {
                backgroundColor: showLabels ? palette.sun : palette.trayBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pro-toggle-labels'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text
              style={[
                styles.toolbarBtnText,
                { color: showLabels ? CARTOON_PALETTE.ink : palette.ink },
              ]}
            >
              🏷️ 标签{showLabels ? '：开' : '：关'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setExploded((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={exploded ? '合拢爆炸图' : '展开爆炸图'}
            {...getFocusProps('pro-toggle-exploded')}
            style={({ pressed }) => [
              styles.toolbarBtn,
              {
                backgroundColor: exploded ? palette.skySoft : palette.trayBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pro-toggle-exploded'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>
              💥 爆炸图{exploded ? '：开' : '：关'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => setRealTimeErrorsEnabled((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={
              realTimeErrorsEnabled
                ? '关闭实时红框报错（仅 POST 自检后高亮）'
                : '开启实时红框与蜂鸣报错'
            }
            {...getFocusProps('pro-toggle-realtime-err')}
            style={({ pressed }) => [
              styles.toolbarBtn,
              {
                backgroundColor: realTimeErrorsEnabled ? palette.dangerSoft : palette.trayBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pro-toggle-realtime-err'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>
              🚨 实时报错{realTimeErrorsEnabled ? '：开' : '：POST后'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => onOpenInventor?.(activeInventorTopic)}
            accessibilityRole="button"
            accessibilityLabel="打开 2D 虚拟人物发明者讲解"
            {...getFocusProps('pro-inventor-btn')}
            style={({ pressed }) => [
              styles.toolbarBtn,
              {
                backgroundColor: palette.sunSoft,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pro-inventor-btn'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>👨‍🔬 人物讲解</Text>
          </Pressable>

          <Pressable
            onPress={() => setStepsCollapsed((prev) => !prev)}
            accessibilityRole="button"
            accessibilityLabel={stepsCollapsed ? '展开右侧配置列表' : '点击列表折叠'}
            {...getFocusProps('pro-collapse-steps')}
            style={({ pressed }) => [
              styles.toolbarBtn,
              {
                backgroundColor: stepsCollapsed ? palette.accentSoft : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pro-collapse-steps'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>
              {stepsCollapsed ? '📂 展开配置列表' : '📂 点击列表折叠'}
            </Text>
          </Pressable>
        </View>

        {exploded ? (
          <View
            style={[
              styles.explodedStepperBox,
              { backgroundColor: palette.paperBg, borderColor: palette.ink },
            ]}
          >
            <View style={styles.explodedStepperRow}>
              <Pressable
                onPress={() => setExplodedStep((s) => Math.max(0, s - 1))}
                accessibilityRole="button"
                accessibilityLabel="爆炸图上一步"
                {...getFocusProps('pro-exploded-prev')}
                style={({ pressed }) => [
                  styles.toolbarBtn,
                  {
                    backgroundColor: palette.trayBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('pro-exploded-prev'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>◀ 上一步</Text>
              </Pressable>
              <Text style={[styles.explodedStepLabel, { color: palette.ink }]}>
                {currentExplodedMeta.label}
              </Text>
              <Pressable
                onPress={() =>
                  setExplodedStep((s) => Math.min(PRO_EXPLODED_STEPS.length - 1, s + 1))
                }
                accessibilityRole="button"
                accessibilityLabel="爆炸图下一步"
                {...getFocusProps('pro-exploded-next')}
                style={({ pressed }) => [
                  styles.toolbarBtn,
                  {
                    backgroundColor: palette.trayBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('pro-exploded-next'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>下一步 ▶</Text>
              </Pressable>
            </View>
            <Text style={[styles.explodedTipText, { color: palette.mutedInk }]}>
              📌 {currentExplodedMeta.tip}
            </Text>
          </View>
        ) : null}

        {studyMode === 'learn' && learnHintText ? (
          <View
            style={[
              styles.hintCallout,
              { backgroundColor: palette.sunSoft, borderColor: palette.ink },
            ]}
          >
            <Text style={[styles.hintCalloutText, { color: palette.ink }]}>{learnHintText}</Text>
            <Pressable
              onPress={() => setLearnHintText(null)}
              accessibilityRole="button"
              accessibilityLabel="关闭提示条"
              {...getFocusProps('pro-hint-close')}
              style={({ pressed }) => [
                styles.hintCloseBtn,
                { backgroundColor: palette.cardBg, borderColor: palette.ink },
                getFocusStyle('pro-hint-close'),
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.hintCloseText, { color: palette.ink }]}>知道了</Text>
            </Pressable>
          </View>
        ) : null}
      </View>
    );
  };

  const renderPresetsCard = () => {
    registerFocusAction('pro-preset-demo', () =>
      dispatchStudio({ type: 'load-preset', preset: 'demo' })
    );
    registerFocusAction('pro-preset-conflict', loadItxConflictDrill);
    registerFocusAction('pro-preset-itx', () =>
      dispatchStudio({ type: 'load-preset', preset: 'compact-itx' })
    );
    registerFocusAction('pro-preset-empty', () =>
      dispatchStudio({ type: 'load-preset', preset: 'empty' })
    );

    return (
      <CartoonCard
        title={studyMode === 'learn' ? '快捷装机方案（一键载入）' : '练习模式 · 独立选配面板'}
        icon="⚡"
        badge={buildComplete ? '硬件兼容就绪 ✓' : '自由选配中'}
        tone="tray"
        themeMode={themeMode}
      >
        {studyMode === 'practice' ? (
          <Text style={[styles.helperCopy, { color: palette.mutedInk }]}>
            练习模式已隐藏示范装机模板与引导提示，请自主选配配件并依赖下方实时兼容性与 POST 自检排错。
          </Text>
        ) : null}
        <View style={styles.gridWrap}>
          {studyMode === 'learn' ? (
            <>
              <Pressable
                onPress={() => dispatchStudio({ type: 'load-preset', preset: 'demo' })}
                accessibilityRole="button"
                accessibilityLabel="载入标准 ATX 示范机"
                {...getFocusProps('pro-preset-demo')}
                style={({ pressed }) => [
                  styles.presetBtn,
                  styles.presetPrimary,
                  {
                    backgroundColor: palette.primarySoft,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('pro-preset-demo'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.presetBtnText, { color: palette.ink }]}>
                  🖥️ 标准 ATX 示范机
                </Text>
              </Pressable>

              <Pressable
                onPress={loadItxConflictDrill}
                accessibilityRole="button"
                accessibilityLabel="载入迷你 ITX 冲突演练"
                {...getFocusProps('pro-preset-conflict')}
                style={({ pressed }) => [
                  styles.presetBtn,
                  styles.presetWarn,
                  {
                    backgroundColor: palette.accentSoft,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('pro-preset-conflict'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.presetBtnText, { color: palette.ink }]}>
                  ⚠️ 迷你 ITX 冲突演练
                </Text>
              </Pressable>

              <Pressable
                onPress={() => dispatchStudio({ type: 'load-preset', preset: 'compact-itx' })}
                accessibilityRole="button"
                accessibilityLabel="载入合格 ITX 小钢炮方案"
                {...getFocusProps('pro-preset-itx')}
                style={({ pressed }) => [
                  styles.presetBtn,
                  styles.presetSky,
                  {
                    backgroundColor: palette.skySoft,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle('pro-preset-itx'),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.presetBtnText, { color: palette.ink }]}>
                  🧊 合格 ITX 小钢炮
                </Text>
              </Pressable>
            </>
          ) : null}

          <Pressable
            onPress={() => dispatchStudio({ type: 'load-preset', preset: 'empty' })}
            accessibilityRole="button"
            accessibilityLabel="清空重装"
            {...getFocusProps('pro-preset-empty')}
            style={({ pressed }) => [
              styles.presetBtn,
              {
                backgroundColor: palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pro-preset-empty'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.presetBtnText, { color: palette.ink }]}>🗑️ 清空重装</Text>
          </Pressable>
        </View>
      </CartoonCard>
    );
  };

  const renderTelemetryCard = () => (
    <CartoonCard
      title="性能帧率、功耗与散热遥测"
      icon="📊"
      badge={`${score.total} 分 · ${score.tier}`}
      tone="sky"
      themeMode={themeMode}
    >
      <View style={styles.telemetryGrid}>
        <View
          style={[
            styles.metricTile,
            { backgroundColor: palette.cardBg, borderColor: palette.ink },
          ]}
        >
          <Text style={[styles.metricLabel, { color: palette.mutedInk }]}>
            🎮 1080p / 2K / 4K
          </Text>
          <Text style={[styles.metricValue, { color: palette.ink }]}>
            {score.fps.fhd} / {score.fps.qhd} / {score.fps.uhd} FPS
          </Text>
        </View>
        <View
          style={[
            styles.metricTile,
            { backgroundColor: palette.cardBg, borderColor: palette.ink },
          ]}
        >
          <Text style={[styles.metricLabel, { color: palette.mutedInk }]}>
            ⚡ 整机功耗 / 推荐电源
          </Text>
          <Text style={[styles.metricValue, { color: palette.ink }]}>
            {score.load.total}W / 推荐 {score.load.recommendedPsu}W
          </Text>
        </View>
        <View
          style={[
            styles.metricTile,
            { backgroundColor: palette.cardBg, borderColor: palette.ink },
          ]}
        >
          <Text style={[styles.metricLabel, { color: palette.mutedInk }]}>
            🌡️ CPU / GPU 估算温度
          </Text>
          <Text style={[styles.metricValue, { color: palette.ink }]}>
            {thermal.cpuTemp !== null ? `${thermal.cpuTemp}°C` : '--'} /{' '}
            {thermal.gpuTemp !== null ? `${thermal.gpuTemp}°C` : '--'}
          </Text>
        </View>
        <View
          style={[
            styles.metricTile,
            { backgroundColor: palette.cardBg, borderColor: palette.ink },
          ]}
        >
          <Text style={[styles.metricLabel, { color: palette.mutedInk }]}>
            🗄️ 机箱空间限值
          </Text>
          <Text style={[styles.metricValue, { color: palette.ink }]}>
            {caseProfile.formFactor} · 卡≤{caseProfile.gpuMaxMM}mm · 塔≤{caseProfile.coolerMaxMM}mm
          </Text>
        </View>
      </View>

      {score.bottlenecks.length > 0 ? (
        <View
          style={[
            styles.bottleneckBox,
            { backgroundColor: palette.sunSoft, borderColor: palette.ink },
          ]}
        >
          <Text style={[styles.bottleneckTitle, { color: palette.ink }]}>🔍 瓶颈分析：</Text>
          {score.bottlenecks.map((b, idx) => (
            <Text key={idx} style={[styles.bottleneckText, { color: palette.ink }]}>
              • {b}
            </Text>
          ))}
        </View>
      ) : null}
    </CartoonCard>
  );

  const renderPostCard = () => {
    const post = studio.lastPost;
    const postTone = post
      ? post.booted
        ? 'primary'
        : 'danger'
      : 'sun';

    registerFocusAction('pro-run-post', () => dispatchStudio({ type: 'run-post' }));
    registerFocusAction('pro-post-flip-rear', () => {
      triggerHaptic('info', reducedMotion);
      setFlipState((prev) => setCaseFace(prev, 'rear'));
    });

    return (
      <CartoonCard
        title="开机自检沙盒（POST Boot & Debug LED）"
        icon="⚡"
        badge={post ? post.stage : '待通电测试'}
        tone={postTone}
        themeMode={themeMode}
      >
        {/* Debug LED Strip */}
        <View style={styles.ledStrip}>
          <Text style={[styles.ledStripLabel, { color: palette.ink }]}>主板自检灯：</Text>
          {DEBUG_LEDS.map((led) => {
            const lit = post?.debugLed === led.id;
            const isOk = led.id === 'OK' && lit;
            return (
              <View
                key={led.id}
                style={[
                  styles.ledBadge,
                  { backgroundColor: palette.cardBg, borderColor: palette.ink },
                  lit
                    ? isOk
                      ? [styles.ledOk, { backgroundColor: palette.primary }]
                      : [styles.ledError, { backgroundColor: palette.danger }]
                    : null,
                ]}
              >
                <Text
                  style={[
                    styles.ledText,
                    { color: lit ? palette.white : palette.ink },
                  ]}
                >
                  {lit ? (isOk ? '🟢' : '🔴') : '⚪'} {led.label}
                </Text>
              </View>
            );
          })}
        </View>

        <Pressable
          onPress={() => dispatchStudio({ type: 'run-post' })}
          accessibilityRole="button"
          accessibilityLabel="一键开机自检"
          {...getFocusProps('pro-run-post')}
          style={({ pressed }) => [
            styles.postBtn,
            {
              backgroundColor: palette.accent,
              borderColor: palette.ink,
              shadowColor: palette.ink,
            },
            getFocusStyle('pro-run-post'),
            pressed ? styles.btnPressed : null,
          ]}
        >
          <Text style={[styles.postBtnText, { color: palette.white }]}>
            ⚡ 一键开机自检（Run POST）
          </Text>
        </Pressable>

        {post ? (
          <View
            style={[
              styles.postResultBox,
              { backgroundColor: palette.cardBg, borderColor: palette.ink },
            ]}
          >
            <Text style={[styles.postTitle, { color: palette.ink }]}>
              {post.booted ? '✅' : '🚨'} {post.title}（蜂鸣码：{post.beepCode}）
            </Text>
            <Text style={[styles.postSummary, { color: palette.ink }]}>{post.summary}</Text>

            {post.errors.length > 0 ? (
              <View
                style={[
                  styles.repairList,
                  { backgroundColor: palette.paperBg, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.repairHeading, { color: palette.ink }]}>
                  🛠️ 分步排查与修复建议：
                </Text>
                {post.errors.map((err, idx) => (
                  <View key={`${err.code}-${idx}`} style={styles.repairRow}>
                    <Text style={[styles.repairText, { color: palette.ink }]}>
                      {idx + 1}. {err.text}
                    </Text>
                  </View>
                ))}
              </View>
            ) : null}

            <View style={styles.actionRow}>
              {post.stage === 'NO_POWER' || post.stage === 'NO_DISPLAY' ? (
                <Pressable
                  onPress={() => {
                    triggerHaptic('info', reducedMotion);
                    setFlipState((prev) => setCaseFace(prev, 'rear'));
                  }}
                  accessibilityRole="button"
                  accessibilityLabel="翻转机箱到背面检查插线"
                  {...getFocusProps('pro-post-flip-rear')}
                  style={({ pressed }) => [
                    styles.smallActionBtn,
                    {
                      backgroundColor: palette.sunSoft,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    getFocusStyle('pro-post-flip-rear'),
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.smallActionBtnText, { color: palette.ink }]}>
                    🔄 翻到背面检查插线
                  </Text>
                </Pressable>
              ) : null}

              {!post.booted ? (
                <Pressable
                  onPress={() =>
                    askCoach({
                      latestErrorCode: post.stage,
                      latestErrorText: post.summary,
                      initialPrompt: `开机自检失败（${post.stage}，灯=${post.debugLed}）：${post.summary}，请教我怎么一步步修好？`,
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel="让 AI 小助教解释此次自检故障"
                  {...getFocusProps('pro-post-ai-explain')}
                  style={({ pressed }) => [
                    styles.aiExplainBtn,
                    {
                      backgroundColor: palette.sky,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    getFocusStyle('pro-post-ai-explain'),
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.aiExplainText, { color: palette.white }]}>
                    🤖 AI 解释故障
                  </Text>
                </Pressable>
              ) : null}
            </View>
          </View>
        ) : studyMode === 'learn' ? (
          <Text style={[styles.helperCopy, { color: palette.mutedInk }]}>
            小提示：装齐硬件、涂好硅脂并点击机箱翻到背面插好电源线、拨开开关、接对显卡口，再点上方一键开机自检！
          </Text>
        ) : null}
      </CartoonCard>
    );
  };

  const renderPartSelectorCard = () => {
    registerFocusAction('pro-vendor-all', () => setActiveVendor(null));

    return (
      <CartoonCard
        title="8 类硬件自由选配（故意配错也会提示原因）"
        icon="🧰"
        badge={`${installedCount}/${CATEGORIES.length} 已装`}
        themeMode={themeMode}
      >
        {/* Category Tabs */}
        <View style={styles.gridWrap}>
          {CATEGORIES.map((cat) => {
            const active = activeCategory === cat.id;
            const installed = Boolean(studio.parts[cat.id]);
            const hasErrHighlight = highlightedErrors.includes(cat.id);
            const focusId = `pro-cat-${cat.id}`;
            registerFocusAction(focusId, () => {
              setActiveCategory(cat.id);
              setActiveVendor(null);
            });
            return (
              <Pressable
                key={cat.id}
                onPress={() => {
                  setActiveCategory(cat.id);
                  setActiveVendor(null);
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
                accessibilityLabel={`切换类别${cat.label}`}
                {...getFocusProps(focusId)}
                style={({ pressed }) => [
                  styles.catTab,
                  {
                    backgroundColor: active
                      ? palette.sky
                      : hasErrHighlight
                      ? palette.dangerSoft
                      : installed
                      ? palette.primarySoft
                      : palette.paperBg,
                    borderColor: hasErrHighlight && !active ? palette.danger : palette.ink,
                  },
                  active ? styles.catTabActive : null,
                  installed && !active ? styles.catTabInstalled : null,
                  getFocusStyle(focusId),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text
                  style={[
                    styles.catTabText,
                    { color: active ? palette.white : palette.ink },
                  ]}
                >
                  {cat.icon} {cat.label} {hasErrHighlight ? '⚠️' : installed ? '✓' : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Vendor Filter */}
        <View style={styles.vendorRow}>
          <Pressable
            onPress={() => setActiveVendor(null)}
            accessibilityRole="button"
            accessibilityLabel="显示全部厂商"
            {...getFocusProps('pro-vendor-all')}
            style={({ pressed }) => [
              styles.vendorChip,
              {
                backgroundColor: activeVendor === null ? palette.ink : palette.trayBg,
                borderColor: palette.ink,
              },
              activeVendor === null ? styles.vendorChipActive : null,
              getFocusStyle('pro-vendor-all'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text
              style={[
                styles.vendorText,
                {
                  color:
                    activeVendor === null
                      ? themeMode === 'dark'
                        ? CARTOON_PALETTE.ink
                        : palette.white
                      : palette.ink,
                },
              ]}
            >
              全部厂商
            </Text>
          </Pressable>
          {categoryVendors.map((vendor) => {
            const selected = activeVendor === vendor;
            const focusId = `pro-vendor-${vendor}`;
            registerFocusAction(focusId, () => setActiveVendor(selected ? null : vendor));
            return (
              <Pressable
                key={vendor}
                onPress={() => setActiveVendor(selected ? null : vendor)}
                accessibilityRole="button"
                accessibilityLabel={`筛选厂商${vendor}`}
                {...getFocusProps(focusId)}
                style={({ pressed }) => [
                  styles.vendorChip,
                  {
                    backgroundColor: selected ? palette.ink : palette.trayBg,
                    borderColor: palette.ink,
                  },
                  selected ? styles.vendorChipActive : null,
                  getFocusStyle(focusId),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text
                  style={[
                    styles.vendorText,
                    {
                      color: selected
                        ? themeMode === 'dark'
                          ? CARTOON_PALETTE.ink
                          : palette.white
                        : palette.ink,
                    },
                  ]}
                >
                  {vendor}
                </Text>
              </Pressable>
            );
          })}
        </View>

        {/* Parts List */}
        <View style={styles.partsList}>
          {categoryParts.map((part: HardwarePart) => {
            const isSelected = studio.parts[part.category]?.id === part.id;
            const focusId = `pro-part-${part.id}`;
            registerFocusAction(focusId, () =>
              isSelected
                ? dispatchStudio({ type: 'remove-part', category: part.category })
                : dispatchStudio({ type: 'select-part', partId: part.id })
            );
            return (
              <View
                key={part.id}
                style={[
                  styles.partItemCard,
                  {
                    backgroundColor: isSelected ? palette.primarySoft : palette.paperBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  isSelected ? styles.partItemSelected : null,
                ]}
              >
                <View style={styles.partItemTop}>
                  <View style={styles.partTitleWrap}>
                    <Text style={[styles.partName, { color: palette.ink }]}>
                      {part.vendor} · {part.name}
                    </Text>
                    <Text style={[styles.partSummary, { color: palette.mutedInk }]}>
                      {part.summary}
                    </Text>
                  </View>
                  <View
                    style={[
                      styles.pricePill,
                      { backgroundColor: palette.sunSoft, borderColor: palette.ink },
                    ]}
                  >
                    <Text style={[styles.pricePillText, { color: palette.ink }]}>
                      ¥{part.price}
                    </Text>
                  </View>
                </View>

                <View style={styles.specChipsRow}>
                  {Object.entries(part.specs)
                    .slice(0, 4)
                    .map(([k, v]) => (
                      <View
                        key={k}
                        style={[
                          styles.specChip,
                          { backgroundColor: palette.cardBg, borderColor: palette.ink },
                        ]}
                      >
                        <Text style={[styles.specChipText, { color: palette.ink }]}>
                          {k}: {v}
                        </Text>
                      </View>
                    ))}
                </View>

                <View style={styles.partActions}>
                  <Pressable
                    onPress={() =>
                      isSelected
                        ? dispatchStudio({ type: 'remove-part', category: part.category })
                        : dispatchStudio({ type: 'select-part', partId: part.id })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={isSelected ? `拆下${part.name}` : `安装${part.name}`}
                    {...getFocusProps(focusId)}
                    style={({ pressed }) => [
                      styles.selectPartBtn,
                      {
                        backgroundColor: isSelected ? palette.sunSoft : palette.primary,
                        borderColor: palette.ink,
                        shadowColor: palette.ink,
                      },
                      isSelected ? styles.removePartBtn : null,
                      getFocusStyle(focusId),
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text
                      style={[
                        styles.selectPartText,
                        { color: isSelected ? palette.ink : palette.white },
                      ]}
                    >
                      {isSelected ? '✓ 已装上（点击拆下）' : '＋ 选入装机'}
                    </Text>
                  </Pressable>
                </View>
              </View>
            );
          })}
        </View>
      </CartoonCard>
    );
  };

  const renderCompatibilityCard = () => (
    <CartoonCard
      title="实时兼容性与防呆检查"
      icon="🩺"
      badge={
        errorIssues.length > 0
          ? `${errorIssues.length} 项冲突`
          : warnIssues.length > 0
          ? `${warnIssues.length} 项提醒`
          : '兼容性良好 ✓'
      }
      tone={errorIssues.length > 0 ? 'danger' : warnIssues.length > 0 ? 'accent' : 'primary'}
      themeMode={themeMode}
    >
      {issues.length === 0 ? (
        <Text style={[styles.okCopy, { color: palette.ink }]}>
          🎉 当前 8 类配件全部选齐且物理尺寸、接口、供电完全兼容！
        </Text>
      ) : (
        <View style={styles.issuesList}>
          {errorIssues.map((issue, idx) => (
            <View
              key={`err-${issue.code}-${idx}`}
              style={[
                styles.issueRow,
                styles.issueError,
                { backgroundColor: palette.cardBg, borderColor: palette.ink },
              ]}
            >
              <View style={styles.issueBody}>
                <Text style={[styles.issueText, { color: palette.ink }]}>❌ {issue.text}</Text>
              </View>
              <Pressable
                onPress={() =>
                  askCoach({
                    latestErrorCode: issue.code,
                    latestErrorText: issue.text,
                    initialPrompt: `装机出现兼容冲突「${issue.text}」（错误码 ${issue.code}），请问为什么不兼容以及怎么换零件？`,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`AI 解释 ${issue.text}`}
                {...getFocusProps(`pro-compat-err-${idx}`)}
                style={({ pressed }) => [
                  styles.aiExplainBtn,
                  {
                    backgroundColor: palette.sky,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle(`pro-compat-err-${idx}`),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.aiExplainText, { color: palette.white }]}>🤖 AI 解释</Text>
              </Pressable>
            </View>
          ))}

          {warnIssues.map((issue, idx) => (
            <View
              key={`warn-${issue.code}-${idx}`}
              style={[
                styles.issueRow,
                styles.issueWarn,
                { backgroundColor: palette.sunSoft, borderColor: palette.ink },
              ]}
            >
              <View style={styles.issueBody}>
                <Text style={[styles.issueText, { color: palette.ink }]}>⚠️ {issue.text}</Text>
              </View>
              <Pressable
                onPress={() =>
                  askCoach({
                    latestErrorCode: issue.code,
                    latestErrorText: issue.text,
                    initialPrompt: `装机出现提示「${issue.text}」，需要注意什么？`,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`AI 解释 ${issue.text}`}
                {...getFocusProps(`pro-compat-warn-${idx}`)}
                style={({ pressed }) => [
                  styles.aiExplainBtn,
                  {
                    backgroundColor: palette.sky,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  getFocusStyle(`pro-compat-warn-${idx}`),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.aiExplainText, { color: palette.white }]}>🤖 AI 解释</Text>
              </Pressable>
            </View>
          ))}

          {infoIssues.length > 0 ? (
            <View
              style={[
                styles.missingRow,
                { backgroundColor: palette.cardBg, borderColor: palette.ink },
              ]}
            >
              <Text style={[styles.missingText, { color: palette.mutedInk }]}>
                ℹ️ 尚未选配：{infoIssues.map((i) => i.text.replace('还没选', '')).join('、')}
              </Text>
            </View>
          ) : null}
        </View>
      )}
    </CartoonCard>
  );

  const renderPasteAndAirflowCard = () => {
    const curPattern: PastePatternId = studio.paste?.patternId ?? 'dot';
    const curAmount: number = studio.paste?.amountMl ?? IDEAL_PASTE_ML;
    const curOffset: number = studio.paste?.offsetCm ?? 0;

    return (
      <CartoonCard
        title="硅脂涂抹与风道朝向实验室"
        icon="🧴"
        badge={
          pasteEval
            ? pasteEval.stale
              ? '旧硅脂已失效!'
              : `覆盖 ${Math.round(pasteEval.coverage * 100)}%`
            : '未涂硅脂'
        }
        tone="sun"
        themeMode={themeMode}
      >
        <Text style={[styles.subHeading, { color: palette.ink }]}>1. 硅脂涂法：</Text>
        <View style={styles.gridWrap}>
          {PASTE_PATTERNS.map((pat) => {
            const active = studio.paste?.patternId === pat.id;
            return (
              <Pressable
                key={pat.id}
                onPress={() =>
                  dispatchStudio({
                    type: 'set-paste',
                    patternId: pat.id,
                    amountMl: curAmount,
                    offsetCm: curOffset,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`选择硅脂涂法${pat.label}`}
                {...getFocusProps(`pro-paste-pat-${pat.id}`)}
                style={({ pressed }) => [
                  styles.chipBtn,
                  {
                    backgroundColor: active ? palette.sun : palette.cardBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  active ? styles.chipBtnActive : null,
                  getFocusStyle(`pro-paste-pat-${pat.id}`),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text
                  style={[
                    styles.chipBtnText,
                    { color: active ? CARTOON_PALETTE.ink : palette.ink },
                  ]}
                >
                  💧 {pat.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.subHeading, { color: palette.ink }]}>
          2. 用量控制{studyMode === 'learn' ? '（标准约 0.10ml 一颗黄豆）' : ''}：
        </Text>
        <View style={styles.gridWrap}>
          {PASTE_AMOUNT_PRESETS.map((preset) => {
            const active = Math.abs(curAmount - preset.ml) < 0.015 && Boolean(studio.paste);
            return (
              <Pressable
                key={preset.ml}
                onPress={() =>
                  dispatchStudio({
                    type: 'set-paste',
                    patternId: curPattern,
                    amountMl: preset.ml,
                    offsetCm: curOffset,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`设置硅脂用量${preset.label}`}
                {...getFocusProps(`pro-paste-amt-${preset.ml}`)}
                style={({ pressed }) => [
                  styles.chipBtn,
                  {
                    backgroundColor: active ? palette.sun : palette.cardBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  active ? styles.chipBtnActive : null,
                  getFocusStyle(`pro-paste-amt-${preset.ml}`),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text
                  style={[
                    styles.chipBtnText,
                    { color: active ? CARTOON_PALETTE.ink : palette.ink },
                  ]}
                >
                  {preset.label}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() =>
              dispatchStudio({
                type: 'set-paste',
                patternId: curPattern,
                amountMl: Math.max(0, +(curAmount - 0.02).toFixed(2)),
                offsetCm: curOffset,
              })
            }
            accessibilityRole="button"
            accessibilityLabel="减少硅脂 0.02ml"
            {...getFocusProps('pro-paste-minus')}
            style={({ pressed }) => [
              styles.stepperBtn,
              { backgroundColor: palette.trayBg, borderColor: palette.ink },
              getFocusStyle('pro-paste-minus'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.chipBtnText, { color: palette.ink }]}>➖ 0.02</Text>
          </Pressable>
          <Pressable
            onPress={() =>
              dispatchStudio({
                type: 'set-paste',
                patternId: curPattern,
                amountMl: Math.min(0.5, +(curAmount + 0.02).toFixed(2)),
                offsetCm: curOffset,
              })
            }
            accessibilityRole="button"
            accessibilityLabel="增加硅脂 0.02ml"
            {...getFocusProps('pro-paste-plus')}
            style={({ pressed }) => [
              styles.stepperBtn,
              { backgroundColor: palette.trayBg, borderColor: palette.ink },
              getFocusStyle('pro-paste-plus'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.chipBtnText, { color: palette.ink }]}>➕ 0.02</Text>
          </Pressable>
        </View>

        <Text style={[styles.subHeading, { color: palette.ink }]}>3. 偏移程度 & 擦净重涂：</Text>
        <View style={styles.gridWrap}>
          {PASTE_OFFSET_PRESETS.map((off) => {
            const active = Math.abs(curOffset - off.cm) < 0.05 && Boolean(studio.paste);
            return (
              <Pressable
                key={off.cm}
                onPress={() =>
                  dispatchStudio({
                    type: 'set-paste',
                    patternId: curPattern,
                    amountMl: curAmount,
                    offsetCm: off.cm,
                  })
                }
                accessibilityRole="button"
                accessibilityLabel={`设置硅脂偏移${off.label}`}
                {...getFocusProps(`pro-paste-off-${off.cm}`)}
                style={({ pressed }) => [
                  styles.chipBtn,
                  {
                    backgroundColor: active ? palette.sun : palette.cardBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  active ? styles.chipBtnActive : null,
                  getFocusStyle(`pro-paste-off-${off.cm}`),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text
                  style={[
                    styles.chipBtnText,
                    { color: active ? CARTOON_PALETTE.ink : palette.ink },
                  ]}
                >
                  🎯 {off.label}
                </Text>
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => dispatchStudio({ type: 'clear-paste' })}
            accessibilityRole="button"
            accessibilityLabel="擦净硅脂"
            {...getFocusProps('pro-paste-clear')}
            style={({ pressed }) => [
              styles.chipBtn,
              styles.chipBtnDanger,
              {
                backgroundColor: palette.dangerSoft,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pro-paste-clear'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.chipBtnText, { color: palette.ink }]}>🧽 擦净硅脂</Text>
          </Pressable>
        </View>

        {pasteEval ? (
          <View
            style={[
              styles.pasteSummaryBox,
              { backgroundColor: palette.cardBg, borderColor: palette.ink },
            ]}
          >
            <Text style={[styles.pasteSummaryText, { color: palette.ink }]}>
              当前硅脂：{pasteEval.patternLabel} {pasteEval.amountMl}ml · 覆盖率{' '}
              {Math.round(pasteEval.coverage * 100)}% · 热阻惩罚 +{pasteEval.penaltyC}°C ·{' '}
              {pasteEval.stale
                ? '⚠️ 已压散失效，请重新涂抹'
                : pasteEval.pressed
                ? '已压实'
                : '待压散热器'}
            </Text>
          </View>
        ) : null}

        <Text style={[styles.subHeading, { color: palette.ink }]}>4. 散热器风道朝向：</Text>
        <View style={styles.gridWrap}>
          {COOLER_DEG_OPTIONS.map((opt) => {
            const active = studio.coolerDeg === opt.deg;
            return (
              <Pressable
                key={opt.deg}
                onPress={() =>
                  dispatchStudio({ type: 'set-cooler-orientation', degrees: opt.deg })
                }
                accessibilityRole="button"
                accessibilityLabel={`设置散热器朝向${opt.label}`}
                {...getFocusProps(`pro-cooler-deg-${opt.deg}`)}
                style={({ pressed }) => [
                  styles.chipBtn,
                  {
                    backgroundColor: active ? palette.sun : palette.cardBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  active ? styles.chipBtnActive : null,
                  getFocusStyle(`pro-cooler-deg-${opt.deg}`),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text
                  style={[
                    styles.chipBtnText,
                    { color: active ? CARTOON_PALETTE.ink : palette.ink },
                  ]}
                >
                  🌀 {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.subHeading, { color: palette.ink }]}>5. 电源风扇朝向：</Text>
        <View style={styles.gridWrap}>
          {PSU_DEG_OPTIONS.map((opt) => {
            const active = studio.psuDeg === opt.deg;
            return (
              <Pressable
                key={opt.deg}
                onPress={() => dispatchStudio({ type: 'set-psu-orientation', degrees: opt.deg })}
                accessibilityRole="button"
                accessibilityLabel={`设置电源朝向${opt.label}`}
                {...getFocusProps(`pro-psu-deg-${opt.deg}`)}
                style={({ pressed }) => [
                  styles.chipBtn,
                  {
                    backgroundColor: active ? palette.sun : palette.cardBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  active ? styles.chipBtnActive : null,
                  getFocusStyle(`pro-psu-deg-${opt.deg}`),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text
                  style={[
                    styles.chipBtnText,
                    { color: active ? CARTOON_PALETTE.ink : palette.ink },
                  ]}
                >
                  💨 {opt.label}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </CartoonCard>
    );
  };

  const renderRearWiringCard = () => {
    const wiring = studio.wiring;
    const displayOptions: ReadonlyArray<{ target: DisplayCableTarget; label: string }> = [
      { target: 'gpu', label: '🎮 独立显卡输出口' },
      { target: 'motherboard', label: '🖥️ 主板 I/O 核显口' },
      { target: 'none', label: '⬜ 暂不接显示线' },
    ];

    registerFocusAction('pro-flip-btn', handleFlipToggle);
    registerFocusAction('pro-wire-cord', () => dispatchStudio({ type: 'toggle-psu-cord' }));
    registerFocusAction('pro-wire-switch', () => dispatchStudio({ type: 'toggle-psu-switch' }));
    registerFocusAction('pro-wire-front', () =>
      dispatchStudio({ type: 'toggle-front-panel-power' })
    );

    return (
      <CartoonCard
        title="机箱背面插线面板（也可直接点 3D 机箱翻转）"
        icon="🔌"
        badge={flipState.targetFace === 'rear' ? '当前正看背面 ✓' : '当前正看正面'}
        tone="accent"
        themeMode={themeMode}
        headerRight={
          <Pressable
            onPress={handleFlipToggle}
            accessibilityRole="button"
            accessibilityLabel="切换机箱正面或背面插线面"
            {...getFocusProps('pro-flip-btn')}
            style={({ pressed }) => [
              styles.smallActionBtn,
              {
                backgroundColor: palette.sunSoft,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pro-flip-btn'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.smallActionBtnText, { color: palette.ink }]}>
              {flipState.targetFace === 'rear' ? '🪟 翻回正面' : '🔄 翻到背面插线'}
            </Text>
          </Pressable>
        }
      >
        <View style={styles.gridWrap}>
          <Pressable
            onPress={() => dispatchStudio({ type: 'toggle-psu-cord' })}
            accessibilityRole="button"
            accessibilityLabel="插拔电源 AC 三相线"
            {...getFocusProps('pro-wire-cord')}
            style={({ pressed }) => [
              styles.wireBtn,
              {
                backgroundColor: wiring.psuCordPlugged ? palette.primarySoft : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              wiring.psuCordPlugged ? styles.wireBtnOn : styles.wireBtnOff,
              getFocusStyle('pro-wire-cord'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.chipBtnText, { color: palette.ink }]}>
              🔌 AC 电源线：{wiring.psuCordPlugged ? '已插紧 ✓' : '未插（点此插上）'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => dispatchStudio({ type: 'toggle-psu-switch' })}
            accessibilityRole="button"
            accessibilityLabel="拨动电源背面总开关"
            {...getFocusProps('pro-wire-switch')}
            style={({ pressed }) => [
              styles.wireBtn,
              {
                backgroundColor: wiring.psuSwitchOn ? palette.primarySoft : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              wiring.psuSwitchOn ? styles.wireBtnOn : styles.wireBtnOff,
              getFocusStyle('pro-wire-switch'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.chipBtnText, { color: palette.ink }]}>
              ⏻ 电源背面开关：{wiring.psuSwitchOn ? 'I（已通电）' : 'O（关闭中）'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => dispatchStudio({ type: 'toggle-front-panel-power' })}
            accessibilityRole="button"
            accessibilityLabel="插拔前面板开机跳线"
            {...getFocusProps('pro-wire-front')}
            style={({ pressed }) => [
              styles.wireBtn,
              {
                backgroundColor: wiring.frontPanelPowerWired
                  ? palette.primarySoft
                  : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              wiring.frontPanelPowerWired ? styles.wireBtnOn : styles.wireBtnOff,
              getFocusStyle('pro-wire-front'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.chipBtnText, { color: palette.ink }]}>
              🔘 开机跳线 POWER SW：{wiring.frontPanelPowerWired ? '已接 ✓' : '未接 ✕'}
            </Text>
          </Pressable>
        </View>

        <Text style={[styles.subHeading, { color: palette.ink }]}>📺 显示器信号线插到哪里？</Text>
        <View style={styles.gridWrap}>
          {displayOptions.map((opt) => {
            const selected = wiring.displayCableTarget === opt.target;
            const isTrap = opt.target === 'motherboard' && Boolean(studio.parts.gpu) && selected;
            const focusId = `pro-display-${opt.target}`;
            registerFocusAction(focusId, () =>
              dispatchStudio({ type: 'set-display-cable', target: opt.target })
            );
            return (
              <Pressable
                key={opt.target}
                onPress={() => dispatchStudio({ type: 'set-display-cable', target: opt.target })}
                accessibilityRole="button"
                accessibilityLabel={opt.label}
                {...getFocusProps(focusId)}
                style={({ pressed }) => [
                  styles.chipBtn,
                  {
                    backgroundColor: selected
                      ? isTrap
                        ? palette.dangerSoft
                        : palette.primarySoft
                      : palette.cardBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  selected ? (isTrap ? styles.chipBtnDanger : styles.chipBtnDone) : null,
                  getFocusStyle(focusId),
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.chipBtnText, { color: palette.ink }]}>
                  {opt.label}
                  {studyMode === 'learn' && opt.target === 'gpu' ? '（推荐）' : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.disclaimerText, { color: palette.ink }]}>
          🛡️ {BUILD_SAFETY_DISCLAIMER}
        </Text>
      </CartoonCard>
    );
  };

  if (isSideBySide) {
    return (
      <View style={styles.splitContainer}>
        <ScrollView
          style={styles.leftPane}
          contentContainerStyle={styles.paneContent}
          showsVerticalScrollIndicator={false}
        >
          {renderStageToolbar()}
          <Cartoon3DStage
            snapshot={snapshot}
            flipState={flipState}
            onFlipToggle={handleFlipToggle}
            onHotspotPress={handleHotspotPress}
            height={stepsCollapsed ? 380 : 320}
            themeMode={themeMode}
            showLabels={showLabels}
            exploded={exploded}
            explodedStep={explodedStep}
            highlightedErrors={highlightedErrors}
            soundEnabled={soundEnabled}
            beepTrigger={beepTrigger}
            stageProgress={stageProgress}
            onLightbulbHint={studyMode === 'learn' ? handleLightbulbHint : undefined}
          />
          <MascotBanner
            feedback={studio.feedback}
            celebrate={Boolean(studio.lastPost?.booted)}
            subtitle={`${caseProfile.formFactor} · ${
              flipState.targetFace === 'rear' ? '背面插线面' : '正面玻璃仓'
            }`}
            themeMode={themeMode}
            onAskCoach={() =>
              askCoach({
                initialPrompt:
                  studio.feedback.kind === 'error'
                    ? `我在 Pro 装机工坊遇到问题：${studio.feedback.text}，请问怎么解决？`
                    : undefined,
              })
            }
          />
          {renderTelemetryCard()}
          {renderPostCard()}
        </ScrollView>

        {!stepsCollapsed ? (
          <ScrollView
            style={styles.rightPane}
            contentContainerStyle={styles.paneContent}
            showsVerticalScrollIndicator={false}
          >
            {renderPresetsCard()}
            {renderRearWiringCard()}
            {renderCompatibilityCard()}
            {renderPartSelectorCard()}
            {renderPasteAndAirflowCard()}
          </ScrollView>
        ) : null}
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.scrollRoot}
      contentContainerStyle={styles.paneContent}
      showsVerticalScrollIndicator={false}
    >
      {renderStageToolbar()}
      <Cartoon3DStage
        snapshot={snapshot}
        flipState={flipState}
        onFlipToggle={handleFlipToggle}
        onHotspotPress={handleHotspotPress}
        height={stepsCollapsed ? 320 : 270}
        themeMode={themeMode}
        showLabels={showLabels}
        exploded={exploded}
        explodedStep={explodedStep}
        highlightedErrors={highlightedErrors}
        soundEnabled={soundEnabled}
        beepTrigger={beepTrigger}
        stageProgress={stageProgress}
        onLightbulbHint={studyMode === 'learn' ? handleLightbulbHint : undefined}
      />
      <MascotBanner
        feedback={studio.feedback}
        celebrate={Boolean(studio.lastPost?.booted)}
        subtitle={`${caseProfile.formFactor} · ${
          flipState.targetFace === 'rear' ? '背面插线面' : '正面玻璃仓'
        }`}
        themeMode={themeMode}
        onAskCoach={() =>
          askCoach({
            initialPrompt:
              studio.feedback.kind === 'error'
                ? `我在 Pro 装机工坊遇到问题：${studio.feedback.text}，请问怎么解决？`
                : undefined,
          })
        }
      />
      {!stepsCollapsed ? (
        <>
          {renderPresetsCard()}
          {renderRearWiringCard()}
          {renderCompatibilityCard()}
          {renderPartSelectorCard()}
          {renderPasteAndAirflowCard()}
        </>
      ) : null}
      {renderPostCard()}
      {renderTelemetryCard()}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scrollRoot: {
    flex: 1,
  },
  splitContainer: {
    flex: 1,
    flexDirection: 'row',
    gap: CARTOON_SPACING.md,
    paddingHorizontal: CARTOON_SPACING.md,
  },
  leftPane: {
    flex: 1,
  },
  rightPane: {
    flex: 1.2,
  },
  paneContent: {
    padding: CARTOON_SPACING.sm,
    gap: CARTOON_SPACING.md,
    paddingBottom: CARTOON_SPACING.xl,
  },
  stageToolbar: {
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    backgroundColor: CARTOON_PALETTE.cardBg,
    padding: CARTOON_SPACING.xs,
    gap: 8,
    ...CARTOON_HARD_SHADOW_SM,
  },
  toolbarGroup: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  toolbarBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.trayBg,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  toolbarBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  explodedStepperBox: {
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    backgroundColor: CARTOON_PALETTE.paperBg,
    padding: 8,
    gap: 6,
  },
  explodedStepperRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  explodedStepLabel: {
    flex: 1,
    minWidth: 140,
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
    textAlign: 'center',
  },
  explodedTipText: {
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
  },
  hintCallout: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    padding: 10,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.sunSoft,
  },
  hintCalloutText: {
    flex: 1,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  hintCloseBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: CARTOON_RADIUS.sm,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.cardBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  hintCloseText: {
    fontSize: 12,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  presetBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.cardBg,
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  presetPrimary: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
  },
  presetWarn: {
    backgroundColor: CARTOON_PALETTE.accentSoft,
  },
  presetSky: {
    backgroundColor: CARTOON_PALETTE.skySoft,
  },
  presetBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  telemetryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricTile: {
    flexGrow: 1,
    minWidth: 150,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: 10,
    gap: 3,
  },
  metricLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
  },
  metricValue: {
    fontSize: 14,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  bottleneckBox: {
    marginTop: 8,
    backgroundColor: CARTOON_PALETTE.sunSoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: 10,
    gap: 4,
  },
  bottleneckTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  bottleneckText: {
    fontSize: 13,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
  },
  ledStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 10,
  },
  ledStripLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  ledBadge: {
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: CARTOON_PALETTE.cardBg,
  },
  ledOk: {
    backgroundColor: CARTOON_PALETTE.primary,
  },
  ledError: {
    backgroundColor: CARTOON_PALETTE.danger,
  },
  ledText: {
    fontSize: 12,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  postBtn: {
    minHeight: 48,
    minWidth: MIN_TAP_TARGET,
    backgroundColor: CARTOON_PALETTE.accent,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 16,
    paddingVertical: 12,
    ...CARTOON_HARD_SHADOW,
  },
  postBtnText: {
    fontSize: CARTOON_TYPOGRAPHY.titleMd,
    fontWeight: '900',
    color: CARTOON_PALETTE.white,
  },
  postResultBox: {
    marginTop: 10,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: 12,
    gap: 8,
  },
  postTitle: {
    fontSize: 15,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  postSummary: {
    fontSize: 14,
    lineHeight: 20,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
  },
  repairList: {
    gap: 4,
    backgroundColor: CARTOON_PALETTE.paperBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    padding: 10,
  },
  repairHeading: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
    marginBottom: 2,
  },
  repairRow: {
    paddingVertical: 2,
  },
  repairText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  smallActionBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.sunSoft,
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  smallActionBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  aiExplainBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.sky,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  aiExplainText: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.white,
  },
  helperCopy: {
    marginTop: 8,
    marginBottom: 8,
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
  },
  catTab: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.paperBg,
    justifyContent: 'center',
  },
  catTabActive: {
    backgroundColor: CARTOON_PALETTE.sky,
  },
  catTabInstalled: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
  },
  catTabText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  vendorRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 10,
    marginBottom: 10,
  },
  vendorChip: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.pill,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.trayBg,
    justifyContent: 'center',
  },
  vendorChipActive: {
    backgroundColor: CARTOON_PALETTE.ink,
  },
  vendorText: {
    fontSize: 12,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  partsList: {
    gap: 10,
  },
  partItemCard: {
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: 12,
    backgroundColor: CARTOON_PALETTE.paperBg,
    gap: 8,
    ...CARTOON_HARD_SHADOW_SM,
  },
  partItemSelected: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
  },
  partItemTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 8,
  },
  partTitleWrap: {
    flex: 1,
    gap: 3,
  },
  partName: {
    fontSize: 14,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  partSummary: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
    color: CARTOON_PALETTE.mutedInk,
  },
  pricePill: {
    backgroundColor: CARTOON_PALETTE.sunSoft,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  pricePillText: {
    fontSize: 12,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  specChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  specChip: {
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 1.5,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  specChipText: {
    fontSize: 11,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
  },
  partActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
  },
  selectPartBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: 130,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.primary,
    alignItems: 'center',
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  removePartBtn: {
    backgroundColor: CARTOON_PALETTE.sunSoft,
  },
  selectPartText: {
    fontSize: 13,
    fontWeight: '900',
  },
  okCopy: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  issuesList: {
    gap: 8,
  },
  issueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: 10,
    backgroundColor: CARTOON_PALETTE.cardBg,
  },
  issueError: {
    backgroundColor: CARTOON_PALETTE.cardBg,
  },
  issueWarn: {
    backgroundColor: CARTOON_PALETTE.sunSoft,
  },
  issueBody: {
    flex: 1,
    minWidth: 180,
  },
  issueText: {
    fontSize: 13,
    lineHeight: 19,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  missingRow: {
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    padding: 8,
  },
  missingText: {
    fontSize: 12,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
  },
  subHeading: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
    marginTop: 10,
    marginBottom: 6,
  },
  chipBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.cardBg,
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  chipBtnActive: {
    backgroundColor: CARTOON_PALETTE.sun,
  },
  chipBtnDone: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
  },
  chipBtnDanger: {
    backgroundColor: CARTOON_PALETTE.dangerSoft,
  },
  chipBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  stepperBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.trayBg,
    justifyContent: 'center',
  },
  pasteSummaryBox: {
    marginTop: 10,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: 10,
  },
  pasteSummaryText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
    lineHeight: 19,
  },
  wireBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: 160,
    flexGrow: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  wireBtnOn: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
  },
  wireBtnOff: {
    backgroundColor: CARTOON_PALETTE.cardBg,
  },
  disclaimerText: {
    marginTop: 10,
    fontSize: 12,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
