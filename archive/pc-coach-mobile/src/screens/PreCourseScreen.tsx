import * as Haptics from 'expo-haptics';
import { useEffect, useMemo, useRef, useState } from 'react';
import {
  PanResponder,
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
  BINS,
  BUILD_INFO,
  BUILD_PARTS,
  BUILD_SAFETY_DISCLAIMER,
  BUILD_SLOTS,
  CABLES,
  CARDS,
  CARD_INFO,
  DESK_DEVICES,
  DESK_SLOTS,
  DEVICES,
  LESSONS,
  SCENES,
  TOOLS,
  ZONES,
  applyCourseAction,
  createCourseState,
  getCourseCompletion,
  getCourseProgress,
  getPortState,
  type BuildPartId,
  type CableId,
  type CareToolId,
  type CareZoneId,
  type CareZoneStatus,
  type CourseAction,
  type CourseState,
  type DeskDeviceId,
  type FeedbackKind,
  type IntroPartId,
  type LessonId,
  type UsbInspectItem,
} from '../domain/courseMachine.ts';
import { type InventorTopicId } from '../domain/inventors.ts';
import { type ModuleProgressSummary } from '../domain/platformRegistry.ts';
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

export interface PreCoachContext {
  stageLabel?: string;
  contextSummary?: string;
  latestErrorCode?: string;
  latestErrorText?: string;
  initialPrompt?: string;
}

export interface PreCourseScreenProps {
  coach: ReturnType<typeof createDeepSeekCoach>;
  onOpenCoach: (opts?: PreCoachContext) => void;
  onContextChange?: (ctx: PreCoachContext) => void;
  onProgressChange?: (summary: ModuleProgressSummary) => void;
  reducedMotion?: boolean;
  themeMode?: ThemeMode;
  soundEnabled?: boolean;
  onOpenInventor?: (topic: InventorTopicId) => void;
  onSwitchHardwareSubMode?: (subMode: 'basic' | 'pro') => void;
  onStepChange?: (info: { sectionLabel: string; stepBadge: string }) => void;
  keyboardEnabled?: boolean;
}

const INTRO_PICK_ITEMS: ReadonlyArray<{ id: IntroPartId; icon: string }> = [
  { id: 'monitor', icon: '🖥️' },
  { id: 'host', icon: '🖳' },
  { id: 'keyboard', icon: '⌨️' },
  { id: 'mouse', icon: '🖱️' },
  { id: 'laptop', icon: '💻' },
];

const CARE_STATUS_META: Record<
  CareZoneStatus,
  { icon: string; label: string; toneKey: keyof typeof CARTOON_PALETTE }
> = {
  dirty: { icon: '🌫️', label: '待擦拭', toneKey: 'trayBg' },
  clean: { icon: '✨', label: '已擦净', toneKey: 'primarySoft' },
  hazard: { icon: '⚠️', label: '安全警示', toneKey: 'dangerSoft' },
  water: { icon: '💧', label: '进液水痕', toneKey: 'skySoft' },
  mark: { icon: '〰️', label: '刮花划痕', toneKey: 'accentSoft' },
};

const USB_COMPARE_ITEMS: ReadonlyArray<{
  id: UsbInspectItem;
  title: string;
  shape: string;
  capability: string;
}> = [
  {
    id: 'usb-a',
    title: '🔌 USB-A（矩形防呆口）',
    shape: '宽扁长方形，只能单面插入',
    capability: '接键鼠、U 盘传数据，不能代替 HDMI/DP 亮屏',
  },
  {
    id: 'usb-c-video',
    title: '⚡ USB-C（全功能支持视频）',
    shape: '椭圆形，正反都能盲插',
    capability: '带 DP 视频通道，插支持视频的 C 口可输出画面',
  },
  {
    id: 'usb-c-power',
    title: '🔋 USB-C（仅充电线 · 易踩坑）',
    shape: '外形和全功能 USB-C 一模一样',
    capability: '内部缺视频线芯，接显示器照样黑屏无信号',
  },
];

const PRE_EXPLODED_STEPS: ReadonlyArray<{
  label: string;
  tip: string;
  topic: InventorTopicId;
}> = [
  {
    label: '爆炸拆解 1/4 · CPU 中央处理器',
    tip: '先把 CPU 放进主板中央 CPU 槽，对齐边角三角防呆标记，绝不硬按。',
    topic: 'cpu',
  },
  {
    label: '爆炸拆解 2/4 · 内存条 (RAM)',
    tip: '对齐金手指防呆缺口垂直压入，听到两端卡扣“咔哒”扣紧才到位。',
    topic: 'ram',
  },
  {
    label: '爆炸拆解 3/4 · 独立显卡 (GPU)',
    tip: '横插进主板下方最长 PCIe ×16 插槽，显示器信号线也要接在这里。',
    topic: 'gpu',
  },
  {
    label: '爆炸拆解 4/4 · 整机连线与保养总览',
    tip: '确认端口对齐（HDMI 对称梯形、DP 单斜边）且清洁前先关机拔电！',
    topic: 'case',
  },
];

const LESSON_HINTS: Record<LessonId, string> = {
  intro: '学习提示：桌面放齐显示器/主机/键鼠（笔记本是干扰项），再点设备贴标签，最后把 4 张部件卡投进功能箱。',
  connect: '学习提示：先拿 HDMI 线连「电脑 → 显示器」，再切到「游戏主机」翻到背面接好 HDMI，也可辨析 USB-A/C。',
  care: '学习提示：严格顺序「1. 关机 → 2. 拔掉插头 → 3. 选超细纤维布 → 4. 选轻擦 → 5. 滑动或点按擦拭上/中/下三区」。',
  build: '学习提示：从零件盘分别拿起 CPU、内存、显卡放进对应插槽，可开启「爆炸图」逐步观察拆装结构。',
};

const LESSON_INVENTOR_TOPIC: Record<LessonId, InventorTopicId> = {
  intro: 'cpu',
  connect: 'hdmi-dp',
  care: 'case',
  build: 'cpu',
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

export function PreCourseScreen({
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
}: PreCourseScreenProps) {
  const { width } = useWindowDimensions();
  const isSideBySide = width >= 768;
  const palette = getCartoonPalette(themeMode);

  const [courseState, setCourseState] = useState<CourseState>(() => createCourseState());
  const courseStateRef = useRef<CourseState>(courseState);
  courseStateRef.current = courseState;

  const [flipState, setFlipState] = useState<CaseFlipState>(() => createCaseFlipState('front'));
  const [showLabels, setShowLabels] = useState<boolean>(false);
  const [exploded, setExploded] = useState<boolean>(false);
  const [explodedStep, setExplodedStep] = useState<number>(0);
  const [studyMode, setStudyMode] = useState<'learn' | 'practice'>('learn');
  const [stepsCollapsed, setStepsCollapsed] = useState<boolean>(false);
  const [learnHintText, setLearnHintText] = useState<string | null>(null);

  const beepSeqRef = useRef<number>(0);
  const [beepTrigger, setBeepTrigger] = useState<ToonSceneBeepEvent | undefined>(undefined);

  const [isSwipingCare, setIsSwipingCare] = useState<boolean>(false);
  const careSurfaceHeightRef = useRef<number>(180);
  const lastSwipedZoneRef = useRef<CareZoneId | null>(null);

  const onContextChangeRef = useRef(onContextChange);
  onContextChangeRef.current = onContextChange;
  const onProgressChangeRef = useRef(onProgressChange);
  onProgressChangeRef.current = onProgressChange;
  const onStepChangeRef = useRef(onStepChange);
  onStepChangeRef.current = onStepChange;

  function fireBeep(kind: 'ok' | 'error' | 'alarm'): void {
    beepSeqRef.current += 1;
    setBeepTrigger({ seq: beepSeqRef.current, kind });
  }

  const completion = useMemo(() => getCourseCompletion(courseState), [courseState]);
  const progress = useMemo(() => getCourseProgress(courseState), [courseState]);

  useEffect(() => {
    const doneSteps =
      (completion.intro ? 1 : 0) +
      (completion.connect ? 1 : 0) +
      (completion.care ? 1 : 0) +
      (completion.build ? 1 : 0);
    onProgressChangeRef.current?.({
      completedSteps: doneSteps,
      totalSteps: 4,
      completed: completion.all,
      label: `${doneSteps}/4 环节`,
    });
  }, [completion]);

  // Smoothly advance 180° flip animation state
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

  const currentLessonMeta = useMemo(
    () => LESSONS.find((l) => l.id === courseState.lesson) ?? LESSONS[0],
    [courseState.lesson]
  );

  const [lessonCur, lessonTotal] = progress.counts[courseState.lesson];

  useEffect(() => {
    onStepChangeRef.current?.({
      sectionLabel: currentLessonMeta.title,
      stepBadge: `${lessonCur}/${lessonTotal}`,
    });
  }, [currentLessonMeta.title, lessonCur, lessonTotal, onStepChange]);

  const contextSummary = useMemo(() => {
    return `Pre 课程「${currentLessonMeta.title}」（进度 ${lessonCur}/${lessonTotal}，模式=${studyMode === 'learn' ? '学习' : '练习'}）。当前提示：${courseState.feedback.text}`;
  }, [lessonCur, lessonTotal, courseState.feedback.text, currentLessonMeta.title, studyMode]);

  useEffect(() => {
    onContextChangeRef.current?.({
      stageLabel: `Pre 基础四课 · ${currentLessonMeta.title}`,
      contextSummary,
      latestErrorCode: courseState.feedback.kind === 'error' ? courseState.lesson.toUpperCase() : undefined,
      latestErrorText: courseState.feedback.kind === 'error' ? courseState.feedback.text : undefined,
    });
  }, [currentLessonMeta.title, contextSummary, courseState.feedback, courseState.lesson, onContextChange]);

  function dispatchCourse(action: CourseAction) {
    const res = applyCourseAction(courseStateRef.current, action);
    courseStateRef.current = res.state;
    setCourseState(res.state);
    triggerHaptic(res.feedback.kind, reducedMotion);

    if (res.feedback.kind === 'ok') {
      fireBeep('ok');
    } else if (res.feedback.kind === 'error') {
      fireBeep('error');
    }

    if (action.type === 'lesson') {
      setLearnHintText(null);
      if (action.id !== 'connect' && action.id !== 'intro') {
        setFlipState((prev) => setCaseFace(prev, 'front'));
      }
    }
  }

  const dispatchCourseRef = useRef(dispatchCourse);
  dispatchCourseRef.current = dispatchCourse;

  const { getFocusProps, getFocusStyle } = useKeyboardNav({
    enabled: keyboardEnabled,
    shortcuts: [
      {
        key: 'ArrowLeft',
        handler: () => {
          const idx = LESSONS.findIndex((l) => l.id === courseStateRef.current.lesson);
          const prevIdx = (idx - 1 + LESSONS.length) % LESSONS.length;
          dispatchCourseRef.current({ type: 'lesson', id: LESSONS[prevIdx].id });
        },
      },
      {
        key: 'ArrowRight',
        handler: () => {
          const idx = LESSONS.findIndex((l) => l.id === courseStateRef.current.lesson);
          const nextIdx = (idx + 1) % LESSONS.length;
          dispatchCourseRef.current({ type: 'lesson', id: LESSONS[nextIdx].id });
        },
      },
    ],
  });

  function handleCareTouchY(y: number) {
    const height = Math.max(60, careSurfaceHeightRef.current);
    const ratio = Math.max(0, Math.min(0.999, y / height));
    const zone: CareZoneId = ratio < 1 / 3 ? 'top' : ratio < 2 / 3 ? 'mid' : 'bottom';
    if (lastSwipedZoneRef.current === zone) return;
    lastSwipedZoneRef.current = zone;
    dispatchCourseRef.current({ type: 'care-wipe', zone });
  }

  const handleCareTouchYRef = useRef(handleCareTouchY);
  handleCareTouchYRef.current = handleCareTouchY;

  const carePanResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onPanResponderGrant: (evt) => {
        setIsSwipingCare(true);
        lastSwipedZoneRef.current = null;
        handleCareTouchYRef.current(evt.nativeEvent.locationY);
      },
      onPanResponderMove: (evt) => {
        handleCareTouchYRef.current(evt.nativeEvent.locationY);
      },
      onPanResponderRelease: () => {
        setIsSwipingCare(false);
        lastSwipedZoneRef.current = null;
      },
      onPanResponderTerminate: () => {
        setIsSwipingCare(false);
        lastSwipedZoneRef.current = null;
      },
    })
  ).current;

  function handleFlipToggle() {
    triggerHaptic('info', reducedMotion);
    setFlipState((prev) => toggleCaseFlip(prev));
  }

  function handleHandoffPcToConsole() {
    const r1 = applyCourseAction(courseStateRef.current, {
      type: 'connect-unplug-scene',
      scene: 'pc',
    });
    const r2 = applyCourseAction(r1.state, {
      type: 'connect-scene',
      scene: 'console',
    });
    const finalState: CourseState = {
      ...r2.state,
      feedback: {
        kind: 'info',
        text: '已拔出电脑主机信号线并切到 PS5 游戏主机背面，请接上 HDMI 线和背面电源！',
      },
    };
    courseStateRef.current = finalState;
    setCourseState(finalState);
    setFlipState((prev) => setCaseFace(prev, 'rear'));
    triggerHaptic('info', reducedMotion);
    fireBeep('ok');
  }

  function handleHotspotPress(id: CaseHotspotId, _actionType: string) {
    if (courseState.lesson !== 'connect') return;
    if (id === 'course-pc-hdmi') {
      dispatchCourse({ type: 'connect-port', device: 'pc', port: 'hdmi' });
      return;
    }
    if (id === 'course-pc-dp') {
      dispatchCourse({ type: 'connect-port', device: 'pc', port: 'dp' });
      return;
    }
    if (id === 'course-console-hdmi') {
      dispatchCourse({ type: 'connect-port', device: 'console', port: 'hdmi' });
      return;
    }
    if (id === 'course-console-dp') {
      dispatchCourse({ type: 'connect-port', device: 'console', port: 'dp' });
      return;
    }
    if (id === 'course-console-power') {
      dispatchCourse({ type: 'connect-toggle-console-power' });
      return;
    }
    if (id === 'rear-gpu-port') {
      const activeScene = courseState.connect.scene;
      dispatchCourse({
        type: 'connect-port',
        device: activeScene,
        port: courseState.connect.cable ?? 'hdmi',
      });
      return;
    }
    if (id === 'rear-mb-io') {
      const activeScene = courseState.connect.scene;
      dispatchCourse({
        type: 'connect-port',
        device: activeScene,
        port: 'dp',
      });
    }
  }

  const activeInventorTopic: InventorTopicId = useMemo(() => {
    if (exploded && courseState.lesson === 'build') {
      return PRE_EXPLODED_STEPS[explodedStep]?.topic ?? 'cpu';
    }
    if (courseState.lesson === 'build' && courseState.build.selected) {
      return courseState.build.selected;
    }
    return LESSON_INVENTOR_TOPIC[courseState.lesson];
  }, [courseState.build.selected, courseState.lesson, exploded, explodedStep]);

  const stageProgress = useMemo(() => {
    if (studyMode !== 'learn') return undefined;
    if (exploded) {
      const stepInfo = PRE_EXPLODED_STEPS[explodedStep] ?? PRE_EXPLODED_STEPS[0];
      return {
        current: explodedStep + 1,
        total: PRE_EXPLODED_STEPS.length,
        label: stepInfo.label,
      };
    }
    return {
      current: lessonCur,
      total: lessonTotal,
      label: `${currentLessonMeta.title} · 实操进度`,
    };
  }, [currentLessonMeta.title, exploded, explodedStep, lessonCur, lessonTotal, studyMode]);

  function handleLightbulbHint() {
    if (exploded) {
      const stepInfo = PRE_EXPLODED_STEPS[explodedStep] ?? PRE_EXPLODED_STEPS[0];
      setLearnHintText(`💡 ${stepInfo.label}：${stepInfo.tip}`);
      return;
    }
    setLearnHintText(`💡 ${LESSON_HINTS[courseState.lesson]}`);
  }

  const snapshot = useMemo<ToonSceneSnapshot>(() => {
    const placedDesk = Object.values(courseState.intro.desk).filter(
      (v): v is DeskDeviceId => Boolean(v)
    );
    const labelledDesk = Object.values(courseState.intro.labels).filter(
      (v): v is DeskDeviceId => Boolean(v)
    );
    const activeLinks = courseState.connect.linksByScene[courseState.connect.scene].map((link) => ({
      cable: link.cable,
      from: link.from.device,
      to: link.to.device,
    }));
    const buildInstalled = BUILD_PARTS.filter((part) => Boolean(courseState.build.installed[part]));

    return {
      mode: 'course',
      face: flipState.targetFace,
      lesson: courseState.lesson,
      themeMode,
      showLabels,
      exploded,
      explodedStep,
      soundEnabled,
      beepEvent: beepTrigger,
      course: {
        placedDesk,
        labelledDesk,
        connectScene: courseState.connect.scene,
        connectLinks: activeLinks,
        consolePowered: courseState.connect.consolePowered,
        carePowered: courseState.care.powered,
        carePlugged: courseState.care.plugged,
        careZones: courseState.care.zones,
        buildInstalled,
      },
    };
  }, [
    beepTrigger,
    courseState,
    exploded,
    explodedStep,
    flipState.targetFace,
    showLabels,
    soundEnabled,
    themeMode,
  ]);

  const askCoachNow = (promptOverride?: string) => {
    onOpenCoach({
      stageLabel: `Pre 基础四课 · ${currentLessonMeta.title}`,
      contextSummary,
      latestErrorCode: courseState.feedback.kind === 'error' ? courseState.lesson.toUpperCase() : undefined,
      latestErrorText: courseState.feedback.kind === 'error' ? courseState.feedback.text : undefined,
      initialPrompt: promptOverride,
    });
  };

  const renderStageToolbar = () => (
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
          onPress={() => {
            setStudyMode((prev) => (prev === 'learn' ? 'practice' : 'learn'));
            setLearnHintText(null);
          }}
          accessibilityRole="button"
          accessibilityLabel={studyMode === 'learn' ? '切换到练习模式（隐藏提示）' : '切换到学习模式（显示引导）'}
          {...getFocusProps('pre-study-mode')}
          style={({ pressed }) => [
            styles.toolbarBtn,
            {
              backgroundColor: studyMode === 'learn' ? palette.primarySoft : palette.accentSoft,
              borderColor: palette.ink,
              shadowColor: palette.ink,
            },
            getFocusStyle('pre-study-mode'),
            pressed ? styles.btnPressed : null,
          ]}
        >
          <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>
            {studyMode === 'learn' ? '📖 学习模式' : '🧪 练习模式（无模板）'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setShowLabels((prev) => !prev)}
          accessibilityRole="button"
          accessibilityLabel={showLabels ? '隐藏部件标签' : '显示部件标签'}
          {...getFocusProps('pre-toggle-labels')}
          style={({ pressed }) => [
            styles.toolbarBtn,
            {
              backgroundColor: showLabels ? palette.sun : palette.trayBg,
              borderColor: palette.ink,
              shadowColor: palette.ink,
            },
            getFocusStyle('pre-toggle-labels'),
            pressed ? styles.btnPressed : null,
          ]}
        >
          <Text style={[styles.toolbarBtnText, { color: showLabels ? CARTOON_PALETTE.ink : palette.ink }]}>
            🏷️ 标签{showLabels ? '：开' : '：关'}
          </Text>
        </Pressable>

        <Pressable
          onPress={() => setExploded((prev) => !prev)}
          accessibilityRole="button"
          accessibilityLabel={exploded ? '合拢爆炸图' : '展开爆炸图'}
          {...getFocusProps('pre-toggle-exploded')}
          style={({ pressed }) => [
            styles.toolbarBtn,
            {
              backgroundColor: exploded ? palette.skySoft : palette.trayBg,
              borderColor: palette.ink,
              shadowColor: palette.ink,
            },
            getFocusStyle('pre-toggle-exploded'),
            pressed ? styles.btnPressed : null,
          ]}
        >
          <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>
            💥 爆炸图{exploded ? '：开' : '：关'}
          </Text>
        </Pressable>

        {onOpenInventor ? (
          <Pressable
            onPress={() => onOpenInventor(activeInventorTopic)}
            accessibilityRole="button"
            accessibilityLabel="打开 2D 虚拟人物发明者讲解"
            {...getFocusProps('pre-inventor-btn')}
            style={({ pressed }) => [
              styles.toolbarBtn,
              {
                backgroundColor: palette.sunSoft,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pre-inventor-btn'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>👨‍🔬 人物讲解</Text>
          </Pressable>
        ) : null}

        <Pressable
          onPress={() => setStepsCollapsed((prev) => !prev)}
          accessibilityRole="button"
          accessibilityLabel={stepsCollapsed ? '展开右侧步骤列表' : '收起右侧步骤列表'}
          {...getFocusProps('pre-collapse-steps')}
          style={({ pressed }) => [
            styles.toolbarBtn,
            {
              backgroundColor: stepsCollapsed ? palette.accentSoft : palette.cardBg,
              borderColor: palette.ink,
              shadowColor: palette.ink,
            },
            getFocusStyle('pre-collapse-steps'),
            pressed ? styles.btnPressed : null,
          ]}
        >
          <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>
            {stepsCollapsed ? '📂 展开步骤列表' : '📂 收起步骤列表'}
          </Text>
        </Pressable>

        {onSwitchHardwareSubMode ? (
          <Pressable
            onPress={() => onSwitchHardwareSubMode('pro')}
            accessibilityRole="button"
            accessibilityLabel="切换到 3渲2 装机工坊"
            {...getFocusProps('pre-switch-pro')}
            style={({ pressed }) => [
              styles.toolbarBtn,
              {
                backgroundColor: palette.skySoft,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle('pre-switch-pro'),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>
              🛠️ 切换到 3渲2 装机工坊
            </Text>
          </Pressable>
        ) : null}
      </View>

      {exploded ? (
        <View style={styles.explodedStepperRow}>
          <Pressable
            onPress={() => setExplodedStep((s) => Math.max(0, s - 1))}
            accessibilityRole="button"
            accessibilityLabel="爆炸图上一步"
            style={({ pressed }) => [
              styles.toolbarBtn,
              { backgroundColor: palette.trayBg, borderColor: palette.ink, shadowColor: palette.ink },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>◀ 上一步</Text>
          </Pressable>
          <Text style={[styles.explodedStepLabel, { color: palette.ink }]}>
            {PRE_EXPLODED_STEPS[explodedStep]?.label ?? ''}
          </Text>
          <Pressable
            onPress={() => setExplodedStep((s) => Math.min(PRE_EXPLODED_STEPS.length - 1, s + 1))}
            accessibilityRole="button"
            accessibilityLabel="爆炸图下一步"
            style={({ pressed }) => [
              styles.toolbarBtn,
              { backgroundColor: palette.trayBg, borderColor: palette.ink, shadowColor: palette.ink },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.toolbarBtnText, { color: palette.ink }]}>下一步 ▶</Text>
          </Pressable>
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
            style={({ pressed }) => [
              styles.hintCloseBtn,
              { backgroundColor: palette.cardBg, borderColor: palette.ink },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.hintCloseText, { color: palette.ink }]}>知道了</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );

  const renderLessonTabs = () => (
    <View style={styles.lessonTabsWrap}>
      {LESSONS.map((lesson) => {
        const active = courseState.lesson === lesson.id;
        const done = completion[lesson.id];
        const [cur, total] = progress.counts[lesson.id];
        const focusId = `pre-lesson-${lesson.id}`;
        return (
          <Pressable
            key={lesson.id}
            onPress={() => dispatchCourse({ type: 'lesson', id: lesson.id })}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${lesson.title}，完成 ${cur}/${total}`}
            {...getFocusProps(focusId)}
            style={({ pressed }) => [
              styles.lessonTab,
              {
                backgroundColor: active
                  ? palette.primary
                  : done
                  ? palette.primarySoft
                  : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              getFocusStyle(focusId),
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.lessonTabTitle, { color: active ? palette.white : palette.ink }]}>
              {lesson.icon} {lesson.title}
            </Text>
            <Text style={[styles.lessonTabMeta, { color: active ? palette.white : palette.mutedInk }]}>
              {done ? '✅ 已通关' : `📍 ${cur}/${total}`}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const renderIntroLesson = () => {
    const pickedIntroItem = courseState.intro.picked;
    return (
      <View style={styles.lessonStack}>
        {/* Step 1: Pick & Place desk devices */}
        <CartoonCard
          title="第一步：把外设摆到桌面槽位"
          icon="🪑"
          badge={`${Object.keys(courseState.intro.desk).length}/${DESK_SLOTS.length}`}
          themeMode={themeMode}
        >
          <Text style={[styles.helperCopy, { color: palette.mutedInk }]}>
            {studyMode === 'learn'
              ? '先点击拿起下面的一件设备，再点它对应的桌面位置（提示：有一件干扰项哦）。'
              : '练习模式（不给模板）：请把桌面台式机需要的设备放到正确槽位。'}
          </Text>
          <View style={styles.gridWrap}>
            {INTRO_PICK_ITEMS.map((item) => {
              const info = DEVICES[item.id];
              const picked = pickedIntroItem === item.id;
              const placed = item.id !== 'laptop' && Boolean(courseState.intro.desk[item.id]);
              return (
                <Pressable
                  key={item.id}
                  onPress={() => dispatchCourse({ type: 'intro-pick', id: item.id })}
                  accessibilityRole="button"
                  accessibilityLabel={`拿起${info.name}`}
                  style={({ pressed }) => [
                    styles.chipBtn,
                    {
                      backgroundColor: picked
                        ? palette.sun
                        : placed
                        ? palette.primarySoft
                        : palette.cardBg,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.chipBtnText, { color: picked ? CARTOON_PALETTE.ink : palette.ink }]}>
                    {item.icon} {info.name} {placed ? '✓' : picked ? '· 已拿起' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.subHeading, { color: palette.ink }]}>📍 点击桌面槽位放下：</Text>
          <View style={styles.gridWrap}>
            {DESK_SLOTS.map((slot) => {
              const placedId = courseState.intro.desk[slot.id];
              const isGuidedTarget =
                studyMode === 'learn' && pickedIntroItem !== null && slot.accept === pickedIntroItem;
              return (
                <Pressable
                  key={slot.id}
                  onPress={() => dispatchCourse({ type: 'intro-place', slot: slot.id })}
                  accessibilityRole="button"
                  accessibilityLabel={`放到${slot.label}`}
                  style={({ pressed }) => [
                    styles.slotBtn,
                    {
                      backgroundColor: placedId
                        ? palette.primarySoft
                        : isGuidedTarget
                        ? palette.sunSoft
                        : palette.paperBg,
                      borderColor: isGuidedTarget ? palette.accent : palette.ink,
                    },
                    placedId ? styles.slotBtnFilled : null,
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.slotBtnText, { color: palette.ink }]}>
                    {placedId
                      ? `✅ ${slot.label}：${DEVICES[placedId].name}`
                      : `⬜ ${slot.label}${isGuidedTarget ? '（推荐）' : ''}`}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </CartoonCard>

        {/* Step 2: Attach labels */}
        <CartoonCard
          title="第二步：给已放好的设备贴标签"
          icon="🏷️"
          badge={`${Object.keys(courseState.intro.labels).length}/${DESK_DEVICES.length}`}
          tone="sky"
          themeMode={themeMode}
        >
          <Text style={[styles.helperCopy, { color: palette.mutedInk }]}>
            {studyMode === 'learn'
              ? '先点选一台已放到桌面的设备，再点下方对应的名称标签点亮它。'
              : '练习模式：依次选设备并贴上匹配的名称标签。'}
          </Text>
          <View style={styles.gridWrap}>
            {DESK_DEVICES.map((devId) => {
              const isPlaced = Boolean(courseState.intro.desk[devId]);
              const isLabelled = Boolean(courseState.intro.labels[devId]);
              const isPickedDev = courseState.intro.pickedDevice === devId;
              return (
                <Pressable
                  key={devId}
                  onPress={() => dispatchCourse({ type: 'intro-pick-label', device: devId })}
                  accessibilityRole="button"
                  accessibilityLabel={`选择设备${DEVICES[devId].name}准备贴标签`}
                  style={({ pressed }) => [
                    styles.chipBtn,
                    {
                      backgroundColor: isPickedDev
                        ? palette.sun
                        : isLabelled
                        ? palette.primarySoft
                        : palette.cardBg,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    !isPlaced ? styles.chipBtnMuted : null,
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.chipBtnText, { color: isPickedDev ? CARTOON_PALETTE.ink : palette.ink }]}>
                    {isLabelled ? '💡' : isPlaced ? '📌' : '⏳'} {DEVICES[devId].name}
                    {isLabelled ? ' 已点亮' : isPickedDev ? ' (待贴标)' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.subHeading, { color: palette.ink }]}>🏷️ 选择名称标签：</Text>
          <View style={styles.gridWrap}>
            {DESK_DEVICES.map((labelId) => (
              <Pressable
                key={labelId}
                onPress={() => dispatchCourse({ type: 'intro-label', label: labelId })}
                accessibilityRole="button"
                accessibilityLabel={`贴上${DEVICES[labelId].name}标签`}
                style={({ pressed }) => [
                  styles.labelTagBtn,
                  {
                    backgroundColor: palette.sunSoft,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.chipBtnText, { color: palette.ink }]}>🏷️ {DEVICES[labelId].name}</Text>
              </Pressable>
            ))}
          </View>
        </CartoonCard>

        {/* Step 3: Sort internal cards into bins */}
        <CartoonCard
          title="第三步：把核心部件卡片投入功能箱"
          icon="📦"
          badge={`${Object.keys(courseState.intro.cards).length}/${CARDS.length}`}
          tone="sun"
          themeMode={themeMode}
        >
          <Text style={[styles.helperCopy, { color: palette.mutedInk }]}>
            {studyMode === 'learn'
              ? '先拿起一张核心部件卡，再投进对应的功能箱。'
              : '练习模式：根据部件职责自行投箱。'}
          </Text>
          <View style={styles.gridWrap}>
            {CARDS.map((cardId) => {
              const info = CARD_INFO[cardId];
              const picked = courseState.intro.pickedCard === cardId;
              const sorted = Boolean(courseState.intro.cards[cardId]);
              return (
                <Pressable
                  key={cardId}
                  onPress={() => dispatchCourse({ type: 'intro-pick-card', id: cardId })}
                  accessibilityRole="button"
                  accessibilityLabel={`拿起${info.name}卡片`}
                  style={({ pressed }) => [
                    styles.chipBtn,
                    {
                      backgroundColor: picked
                        ? palette.sun
                        : sorted
                        ? palette.primarySoft
                        : palette.cardBg,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.chipBtnText, { color: picked ? CARTOON_PALETTE.ink : palette.ink }]}>
                    🃏 {info.name} {sorted ? '✓ 已入箱' : picked ? '· 已拿起' : ''}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <Text style={[styles.subHeading, { color: palette.ink }]}>📥 投进功能分类箱：</Text>
          <View style={styles.gridWrap}>
            {BINS.map((bin) => (
              <Pressable
                key={bin.id}
                onPress={() => dispatchCourse({ type: 'intro-drop-card', bin: bin.id })}
                accessibilityRole="button"
                accessibilityLabel={`投入${bin.label}`}
                style={({ pressed }) => [
                  styles.slotBtn,
                  {
                    backgroundColor:
                      courseState.intro.counts[bin.id] > 0 ? palette.primarySoft : palette.paperBg,
                    borderColor: palette.ink,
                  },
                  courseState.intro.counts[bin.id] > 0 ? styles.slotBtnFilled : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.slotBtnText, { color: palette.ink }]}>
                  📥 {bin.label}（{courseState.intro.counts[bin.id]}）
                </Text>
              </Pressable>
            ))}
          </View>

          <Pressable
            onPress={() => dispatchCourse({ type: 'reset', lesson: 'intro' })}
            accessibilityRole="button"
            accessibilityLabel="重置认识电脑环节"
            style={({ pressed }) => [
              styles.resetBtn,
              { backgroundColor: palette.trayBg, borderColor: palette.ink },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.resetBtnText, { color: palette.ink }]}>🔄 重置「认识电脑」</Text>
          </Pressable>
        </CartoonCard>
      </View>
    );
  };

  const renderConnectLesson = () => {
    const activeScene = courseState.connect.scene;
    const sceneMeta = SCENES[activeScene];
    const devicesEntries = Object.entries(sceneMeta.devices) as Array<
      ['pc' | 'console' | 'monitor', { name: string; ports: Partial<Record<CableId, string>> }]
    >;

    return (
      <View style={styles.lessonStack}>
        <CartoonCard
          title="选择连线场景（独立记录）"
          icon="🎬"
          badge={completion.connect ? '双场景已通 ✓' : '需完成 2 个场景'}
          themeMode={themeMode}
          headerRight={
            <Pressable
              onPress={handleFlipToggle}
              accessibilityRole="button"
              accessibilityLabel="翻转查看主机背面接口"
              style={({ pressed }) => [
                styles.smallActionBtn,
                { backgroundColor: palette.sunSoft, borderColor: palette.ink, shadowColor: palette.ink },
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.smallActionBtnText, { color: palette.ink }]}>
                {flipState.targetFace === 'rear' ? '🪟 翻回正面' : '🔄 翻转看背面接口'}
              </Text>
            </Pressable>
          }
        >
          <View style={styles.gridWrap}>
            {(['pc', 'console'] as const).map((sceneId) => {
              const selected = activeScene === sceneId;
              const linksCount = courseState.connect.linksByScene[sceneId].length;
              return (
                <Pressable
                  key={sceneId}
                  onPress={() => dispatchCourse({ type: 'connect-scene', scene: sceneId })}
                  accessibilityRole="button"
                  accessibilityLabel={`切换场景${SCENES[sceneId].label}`}
                  style={({ pressed }) => [
                    styles.chipBtn,
                    {
                      backgroundColor: selected
                        ? palette.sun
                        : linksCount > 0
                        ? palette.primarySoft
                        : palette.cardBg,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.chipBtnText, { color: selected ? CARTOON_PALETTE.ink : palette.ink }]}>
                    {sceneId === 'pc' ? '🖥️' : '🎮'} {SCENES[sceneId].label}
                    {linksCount > 0 ? ' · 已连线 ✓' : ' · 未连'}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actionRow}>
            <Pressable
              onPress={handleHandoffPcToConsole}
              accessibilityRole="button"
              accessibilityLabel="拔出当前主机线材并切到 PS5 背面"
              style={({ pressed }) => [
                styles.smallActionBtn,
                { backgroundColor: palette.accentSoft, borderColor: palette.ink, shadowColor: palette.ink },
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.smallActionBtnText, { color: palette.ink }]}>
                🔌 拔出当前主机线材并切到 PS5
              </Text>
            </Pressable>
          </View>
        </CartoonCard>

        <CartoonCard title="第一步：从线盒拿起信号线" icon="🧵" tone="sun" themeMode={themeMode}>
          <View style={styles.gridWrap}>
            {(['hdmi', 'dp'] as const).map((cableId) => {
              const picked = courseState.connect.cable === cableId;
              return (
                <Pressable
                  key={cableId}
                  onPress={() => dispatchCourse({ type: 'connect-cable', cable: cableId })}
                  accessibilityRole="button"
                  accessibilityLabel={`拿起${CABLES[cableId].name}`}
                  style={({ pressed }) => [
                    styles.chipBtn,
                    {
                      backgroundColor: picked ? palette.sun : palette.cardBg,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.chipBtnText, { color: picked ? CARTOON_PALETTE.ink : palette.ink }]}>
                    🔌 {CABLES[cableId].name} {picked ? '· 已手持' : ''}
                  </Text>
                  <Text style={[styles.chipSubText, { color: picked ? CARTOON_PALETTE.mutedInk : palette.mutedInk }]}>
                    {CABLES[cableId].note}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </CartoonCard>

        <CartoonCard
          title="第二步：点击背面热点或下方设备接口（点已插端口可拔线）"
          icon="🔌"
          tone="sky"
          themeMode={themeMode}
        >
          <View style={styles.devicePortList}>
            {devicesEntries.map(([devId, dev]) => (
              <View
                key={devId}
                style={[styles.deviceBox, { backgroundColor: palette.paperBg, borderColor: palette.ink }]}
              >
                <Text style={[styles.deviceTitle, { color: palette.ink }]}>
                  {devId === 'monitor' ? '🖥️' : devId === 'console' ? '🎮' : '🖳'} {dev.name}背面接口
                </Text>
                <View style={styles.gridWrap}>
                  {(['hdmi', 'dp'] as const).map((portId) => {
                    const portLabel = dev.ports[portId];
                    if (!portLabel) return null;
                    const pluggedCable = getPortState(courseState, activeScene, devId, portId);
                    const isPending =
                      courseState.connect.pending?.device === devId &&
                      courseState.connect.pending?.port === portId;
                    return (
                      <Pressable
                        key={portId}
                        onPress={() =>
                          dispatchCourse({
                            type: 'connect-port',
                            device: devId,
                            port: portId,
                          })
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`${dev.name} ${portLabel} 接口`}
                        style={({ pressed }) => [
                          styles.portBtn,
                          {
                            backgroundColor: isPending
                              ? palette.sun
                              : pluggedCable
                              ? palette.primarySoft
                              : palette.cardBg,
                            borderColor: palette.ink,
                          },
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={[styles.chipBtnText, { color: isPending ? CARTOON_PALETTE.ink : palette.ink }]}>
                          {pluggedCable
                            ? `✅ ${portLabel}（已插 ${pluggedCable.toUpperCase()} · 点此拔出）`
                            : isPending
                            ? `🔗 ${portLabel}（已接一端，去点另一台）`
                            : `⬜ ${portLabel} 接口`}
                        </Text>
                      </Pressable>
                    );
                  })}

                  {devId === 'console' ? (
                    <Pressable
                      onPress={() => dispatchCourse({ type: 'connect-toggle-console-power' })}
                      accessibilityRole="button"
                      accessibilityLabel="接通或断开游戏主机电源"
                      style={({ pressed }) => [
                        styles.portBtn,
                        {
                          backgroundColor: courseState.connect.consolePowered
                            ? palette.primarySoft
                            : palette.dangerSoft,
                          borderColor: palette.ink,
                        },
                        pressed ? styles.btnPressed : null,
                      ]}
                    >
                      <Text style={[styles.chipBtnText, { color: palette.ink }]}>
                        {courseState.connect.consolePowered
                          ? '🔌 PS5 AC 电源已通 ✓'
                          : '🔌 接通 PS5 AC 电源'}
                      </Text>
                    </Pressable>
                  ) : null}
                </View>
              </View>
            ))}
          </View>

          <Pressable
            onPress={() => dispatchCourse({ type: 'connect-reset' })}
            accessibilityRole="button"
            accessibilityLabel="清空当前场景连线"
            style={({ pressed }) => [
              styles.resetBtn,
              { backgroundColor: palette.trayBg, borderColor: palette.ink },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.resetBtnText, { color: palette.ink }]}>🔄 清空当前场景连线</Text>
          </Pressable>
        </CartoonCard>

        {/* USB-A vs USB-C Discrimination Card */}
        <CartoonCard
          title="USB-A 与 USB-C 形状与能力辨析（点击体验）"
          icon="🔗"
          badge={`${Object.values(courseState.connect.usbChecked ?? {}).filter(Boolean).length}/3 已辨析`}
          tone="tray"
          themeMode={themeMode}
          headerRight={
            onOpenInventor ? (
              <Pressable
                onPress={() => onOpenInventor('usb')}
                accessibilityRole="button"
                accessibilityLabel="打开 USB 接口官人物讲解"
                style={({ pressed }) => [
                  styles.smallActionBtn,
                  { backgroundColor: palette.sunSoft, borderColor: palette.ink, shadowColor: palette.ink },
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.smallActionBtnText, { color: palette.ink }]}>👨‍🔬 接口官讲解</Text>
              </Pressable>
            ) : undefined
          }
        >
          <Text style={[styles.helperCopy, { color: palette.mutedInk }]}>
            同样是 USB-C 椭圆口，外形一样但内部线芯与协议不同！点击下面三种接口线材辨析差异：
          </Text>
          <View style={styles.partCardList}>
            {USB_COMPARE_ITEMS.map((item) => {
              const checked = Boolean(courseState.connect.usbChecked?.[item.id]);
              return (
                <Pressable
                  key={item.id}
                  onPress={() => dispatchCourse({ type: 'connect-inspect-usb', item: item.id })}
                  accessibilityRole="button"
                  accessibilityLabel={`辨析${item.title}`}
                  style={({ pressed }) => [
                    styles.buildPartCard,
                    {
                      backgroundColor: checked ? palette.primarySoft : palette.cardBg,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <View style={styles.buildPartHeader}>
                    <Text style={[styles.chipBtnText, { color: palette.ink }]}>{item.title}</Text>
                    <Text
                      style={[
                        styles.priceBadge,
                        { color: palette.ink, backgroundColor: checked ? palette.sunSoft : palette.trayBg },
                      ]}
                    >
                      {checked ? '✓ 已辨析' : '点击查看'}
                    </Text>
                  </View>
                  <Text style={[styles.chipSubText, { color: palette.mutedInk }]}>外观：{item.shape}</Text>
                  <Text style={[styles.specText, { color: palette.sky }]}>能力：{item.capability}</Text>
                </Pressable>
              );
            })}
          </View>
        </CartoonCard>
      </View>
    );
  };

  const renderCareLesson = () => (
    <View style={styles.lessonStack}>
      <CartoonCard
        title="第一步：先安全断电（严格顺序）"
        icon="⚡"
        tone={!courseState.care.powered && !courseState.care.plugged ? 'primary' : 'danger'}
        themeMode={themeMode}
      >
        <View style={styles.statusChipRow}>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: courseState.care.powered ? palette.dangerSoft : palette.primarySoft,
                borderColor: palette.ink,
              },
            ]}
          >
            <Text style={[styles.statusPillText, { color: palette.ink }]}>
              {courseState.care.powered ? '⚡ 电源：亮屏通电中' : '⏻ 电源：已安全关机'}
            </Text>
          </View>
          <View
            style={[
              styles.statusPill,
              {
                backgroundColor: courseState.care.plugged ? palette.dangerSoft : palette.primarySoft,
                borderColor: palette.ink,
              },
            ]}
          >
            <Text style={[styles.statusPillText, { color: palette.ink }]}>
              {courseState.care.plugged ? '🔌 插头：还插在插座上' : '✅ 插头：已拔离插座'}
            </Text>
          </View>
        </View>

        <View style={styles.gridWrap}>
          <Pressable
            onPress={() => dispatchCourse({ type: 'care-power' })}
            accessibilityRole="button"
            accessibilityLabel="关闭显示器电源"
            style={({ pressed }) => [
              styles.chipBtn,
              {
                backgroundColor: !courseState.care.powered ? palette.primarySoft : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.chipBtnText, { color: palette.ink }]}>
              ⏻ {courseState.care.powered ? '1. 关闭电源' : '1. 已关机 ✓'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => dispatchCourse({ type: 'care-unplug' })}
            accessibilityRole="button"
            accessibilityLabel="拔掉电源插头"
            style={({ pressed }) => [
              styles.chipBtn,
              {
                backgroundColor: !courseState.care.plugged ? palette.primarySoft : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.chipBtnText, { color: palette.ink }]}>
              🔌 {courseState.care.plugged ? '2. 拔掉插头' : '2. 已拔插头 ✓'}
            </Text>
          </Pressable>
        </View>
      </CartoonCard>

      <CartoonCard title="第二步：选清洁工具与擦拭力度（按钮代替按压）" icon="🧰" tone="sun" themeMode={themeMode}>
        <View style={styles.gridWrap}>
          {(['microfiber', 'spray', 'paper', 'corrosive'] as CareToolId[]).map((toolId) => {
            const tool = TOOLS[toolId];
            const selected = courseState.care.tool === toolId;
            const displayLabel =
              toolId === 'spray' ? '直接对屏喷雾（错误示范）' : tool.name;
            return (
              <Pressable
                key={toolId}
                onPress={() => dispatchCourse({ type: 'care-tool', tool: toolId })}
                accessibilityRole="button"
                accessibilityLabel={`选择工具${displayLabel}`}
                style={({ pressed }) => [
                  styles.chipBtn,
                  {
                    backgroundColor: selected ? palette.sun : palette.cardBg,
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.chipBtnText, { color: selected ? CARTOON_PALETTE.ink : palette.ink }]}>
                  {toolId === 'microfiber'
                    ? '🧽'
                    : toolId === 'spray'
                    ? '🧴'
                    : toolId === 'paper'
                    ? '🧻'
                    : '🧪'}{' '}
                  {displayLabel} {selected ? '· 已拿' : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={[styles.subHeading, { color: palette.ink }]}>✋ 擦拭力度档位：</Text>
        <View style={styles.gridWrap}>
          <Pressable
            onPress={() => dispatchCourse({ type: 'care-strength', strength: 'light' })}
            accessibilityRole="button"
            accessibilityLabel="选择轻擦力度"
            style={({ pressed }) => [
              styles.chipBtn,
              {
                backgroundColor:
                  courseState.care.strength === 'light' ? palette.primarySoft : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.chipBtnText, { color: palette.ink }]}>🪶 轻擦（推荐）</Text>
          </Pressable>
          <Pressable
            onPress={() => dispatchCourse({ type: 'care-strength', strength: 'heavy' })}
            accessibilityRole="button"
            accessibilityLabel="选择重压力度"
            style={({ pressed }) => [
              styles.chipBtn,
              {
                backgroundColor:
                  courseState.care.strength === 'heavy' ? palette.accentSoft : palette.cardBg,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.chipBtnText, { color: palette.ink }]}>💪 重压（易留划痕）</Text>
          </Pressable>
        </View>
      </CartoonCard>

      <CartoonCard title="第三步：点按或手指滑动擦拭屏幕三个分区" icon="🖥️" tone="sky" themeMode={themeMode}>
        <Text style={[styles.helperCopy, { color: palette.mutedInk }]}>
          在 iPad 上可以用手指直接在下方屏幕画布上下滑动擦拭，也可点按右侧/下方分区按钮操作：
        </Text>

        {/* PanResponder Swipe Surface (measures container height, disables ScrollView only while swiping) */}
        <View
          pointerEvents="box-only"
          onLayout={(e) => {
            careSurfaceHeightRef.current = Math.max(60, e.nativeEvent.layout.height);
          }}
          {...carePanResponder.panHandlers}
          style={[
            styles.careSwipeSurface,
            {
              backgroundColor: palette.paperBg,
              borderColor: isSwipingCare ? palette.accent : palette.ink,
            },
          ]}
        >
          {ZONES.map((zone) => {
            const status = courseState.care.zones[zone.id];
            const meta = CARE_STATUS_META[status];
            return (
              <View
                key={`swipe-${zone.id}`}
                style={[
                  styles.careSwipeBand,
                  {
                    backgroundColor: palette[meta.toneKey],
                    borderColor: palette.ink,
                  },
                ]}
              >
                <Text style={[styles.careSwipeText, { color: palette.ink }]}>
                  {meta.icon} {zone.label}（划过此处）· {meta.label}
                </Text>
              </View>
            );
          })}
        </View>

        <View style={styles.gridWrap}>
          {ZONES.map((zone) => {
            const status = courseState.care.zones[zone.id];
            const meta = CARE_STATUS_META[status];
            return (
              <Pressable
                key={zone.id}
                onPress={() => dispatchCourse({ type: 'care-wipe', zone: zone.id })}
                accessibilityRole="button"
                accessibilityLabel={`擦拭屏幕${zone.label}`}
                style={({ pressed }) => [
                  styles.zoneBtn,
                  {
                    backgroundColor: palette[meta.toneKey],
                    borderColor: palette.ink,
                    shadowColor: palette.ink,
                  },
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={[styles.chipBtnText, { color: palette.ink }]}>
                  {meta.icon} {zone.label} · {meta.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.actionRow}>
          <Pressable
            onPress={() => dispatchCourse({ type: 'care-stow' })}
            accessibilityRole="button"
            accessibilityLabel="收起清洁工具"
            style={({ pressed }) => [
              styles.smallActionBtn,
              { backgroundColor: palette.sunSoft, borderColor: palette.ink, shadowColor: palette.ink },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.smallActionBtnText, { color: palette.ink }]}>🧰 收起工具</Text>
          </Pressable>
          <Pressable
            onPress={() => dispatchCourse({ type: 'care-undo' })}
            accessibilityRole="button"
            accessibilityLabel="撤销上一步清洁操作"
            style={({ pressed }) => [
              styles.smallActionBtn,
              { backgroundColor: palette.sunSoft, borderColor: palette.ink, shadowColor: palette.ink },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.smallActionBtnText, { color: palette.ink }]}>↩️ 撤销一步</Text>
          </Pressable>
          <Pressable
            onPress={() => dispatchCourse({ type: 'care-reset' })}
            accessibilityRole="button"
            accessibilityLabel="重置清洁台"
            style={({ pressed }) => [
              styles.resetBtn,
              { backgroundColor: palette.trayBg, borderColor: palette.ink },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.resetBtnText, { color: palette.ink }]}>🔄 重置清洁台</Text>
          </Pressable>
        </View>
      </CartoonCard>
    </View>
  );

  const renderBuildLesson = () => {
    const selectedBuildPart: BuildPartId | null = courseState.build.selected;
    return (
      <View style={styles.lessonStack}>
        {/* Explicit Safety Disclaimer */}
        <CartoonCard title="安全与教学声明" icon="🛡️" tone="sun" themeMode={themeMode}>
          <Text style={[styles.disclaimerText, { color: palette.ink }]}>
            ⚠️ {BUILD_SAFETY_DISCLAIMER}
          </Text>
        </CartoonCard>

        <CartoonCard
          title="第一步：从零件盘拿起核心部件"
          icon="🧩"
          badge={`${BUILD_PARTS.filter((p) => courseState.build.installed[p]).length}/${BUILD_PARTS.length}`}
          themeMode={themeMode}
        >
          <View style={styles.partCardList}>
            {BUILD_PARTS.map((partId) => {
              const info = BUILD_INFO[partId];
              const selected = selectedBuildPart === partId;
              const installed = Boolean(courseState.build.installed[partId]);
              return (
                <Pressable
                  key={partId}
                  onPress={() => dispatchCourse({ type: 'build-select', part: partId })}
                  accessibilityRole="button"
                  accessibilityLabel={`拿起${info.name}`}
                  style={({ pressed }) => [
                    styles.buildPartCard,
                    {
                      backgroundColor: selected
                        ? palette.sun
                        : installed
                        ? palette.primarySoft
                        : palette.paperBg,
                      borderColor: palette.ink,
                      shadowColor: palette.ink,
                    },
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <View style={styles.buildPartHeader}>
                    <Text style={[styles.chipBtnText, { color: selected ? CARTOON_PALETTE.ink : palette.ink }]}>
                      {partId === 'cpu' ? '🧠' : partId === 'ram' ? '⚡' : '🎮'} {info.name}
                    </Text>
                    <Text
                      style={[
                        styles.priceBadge,
                        { color: palette.mutedInk, backgroundColor: palette.trayBg },
                      ]}
                    >
                      {info.price}
                    </Text>
                  </View>
                  <Text style={[styles.chipSubText, { color: selected ? CARTOON_PALETTE.mutedInk : palette.mutedInk }]}>
                    {info.use}
                  </Text>
                  <Text style={[styles.specText, { color: selected ? CARTOON_PALETTE.ink : palette.sky }]}>
                    {info.specs}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </CartoonCard>

        <CartoonCard
          title="第二步：点击主板对应插槽（点已装插槽可取下）"
          icon="🟩"
          tone="primary"
          themeMode={themeMode}
        >
          <View style={styles.gridWrap}>
            {BUILD_SLOTS.map((slot) => {
              const installed = Boolean(courseState.build.installed[slot.id]);
              const isGuidedTarget =
                studyMode === 'learn' && selectedBuildPart !== null && slot.accept === selectedBuildPart;
              return (
                <Pressable
                  key={slot.id}
                  onPress={() => {
                    if (installed) {
                      dispatchCourse({ type: 'build-remove', part: slot.id });
                    } else {
                      dispatchCourse({ type: 'build-place', slot: slot.id });
                    }
                  }}
                  accessibilityRole="button"
                  accessibilityLabel={
                    installed ? `取下${BUILD_INFO[slot.id].name}` : `安装到${slot.label}`
                  }
                  style={({ pressed }) => [
                    styles.slotBtn,
                    {
                      backgroundColor: installed
                        ? palette.primarySoft
                        : isGuidedTarget
                        ? palette.sunSoft
                        : palette.paperBg,
                      borderColor: isGuidedTarget ? palette.accent : palette.ink,
                    },
                    installed ? styles.slotBtnFilled : null,
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={[styles.slotBtnText, { color: palette.ink }]}>
                    {installed
                      ? `✅ ${slot.label}：${BUILD_INFO[slot.id].name}（点此取下）`
                      : `⬜ ${slot.label}（空槽位${isGuidedTarget ? ' · 推荐' : ''}）`}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <View style={styles.actionRow}>
            <Pressable
              onPress={() => dispatchCourse({ type: 'build-undo' })}
              accessibilityRole="button"
              accessibilityLabel="撤销最近一次放置"
              style={({ pressed }) => [
                styles.smallActionBtn,
                { backgroundColor: palette.sunSoft, borderColor: palette.ink, shadowColor: palette.ink },
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.smallActionBtnText, { color: palette.ink }]}>↩️ 撤销放置</Text>
            </Pressable>
            <Pressable
              onPress={() => dispatchCourse({ type: 'build-reset' })}
              accessibilityRole="button"
              accessibilityLabel="重置装机练习"
              style={({ pressed }) => [
                styles.resetBtn,
                { backgroundColor: palette.trayBg, borderColor: palette.ink },
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.resetBtnText, { color: palette.ink }]}>🔄 重置装机练习</Text>
            </Pressable>
          </View>
        </CartoonCard>
      </View>
    );
  };

  const renderProgressCard = () => (
    <CartoonCard
      title="Pre 基础四课通关总览（仅实操推进，无跳过）"
      icon="🏆"
      badge={completion.all ? '全部通关 🎉' : '实操进行中'}
      tone={completion.all ? 'sun' : 'tray'}
      themeMode={themeMode}
      headerRight={
        <Pressable
          onPress={() => dispatchCourse({ type: 'reset', lesson: 'all' })}
          accessibilityRole="button"
          accessibilityLabel="重置全部四个课程环节"
          style={({ pressed }) => [
            styles.resetBtn,
            { backgroundColor: palette.trayBg, borderColor: palette.ink },
            pressed ? styles.btnPressed : null,
          ]}
        >
          <Text style={[styles.resetBtnText, { color: palette.ink }]}>🔄 全部重置</Text>
        </Pressable>
      }
    >
      <View style={styles.progressChipsRow}>
        {LESSONS.map((l) => {
          const [cur, total] = progress.counts[l.id];
          const done = completion[l.id];
          return (
            <View
              key={l.id}
              style={[
                styles.progressChip,
                {
                  backgroundColor: done ? palette.primarySoft : palette.cardBg,
                  borderColor: palette.ink,
                },
              ]}
            >
              <Text style={[styles.progressChipText, { color: palette.ink }]}>
                {done ? '✅' : l.icon} {l.title} {cur}/{total}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={[styles.disclaimerText, { color: palette.ink }]}>🛡️ {BUILD_SAFETY_DISCLAIMER}</Text>
    </CartoonCard>
  );

  const renderActiveLesson = () => {
    switch (courseState.lesson) {
      case 'intro':
        return renderIntroLesson();
      case 'connect':
        return renderConnectLesson();
      case 'care':
        return renderCareLesson();
      case 'build':
        return renderBuildLesson();
    }
  };

  if (isSideBySide) {
    return (
      <View style={styles.splitContainer}>
        <ScrollView
          style={styles.leftPane}
          contentContainerStyle={styles.paneContent}
          showsVerticalScrollIndicator={false}
          scrollEnabled={!isSwipingCare}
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
            soundEnabled={soundEnabled}
            beepTrigger={beepTrigger}
            stageProgress={stageProgress}
            onLightbulbHint={studyMode === 'learn' ? handleLightbulbHint : undefined}
          />
          <MascotBanner
            feedback={courseState.feedback}
            celebrate={completion[courseState.lesson]}
            subtitle={`当前环节：${currentLessonMeta.title}`}
            themeMode={themeMode}
            onAskCoach={() =>
              askCoachNow(
                courseState.feedback.kind === 'error'
                  ? `我在「${currentLessonMeta.title}」遇到提示：${courseState.feedback.text}，请问怎么处理？`
                  : undefined
              )
            }
          />
          {renderProgressCard()}
        </ScrollView>

        {!stepsCollapsed ? (
          <ScrollView
            style={styles.rightPane}
            contentContainerStyle={styles.paneContent}
            showsVerticalScrollIndicator={false}
            scrollEnabled={!isSwipingCare}
          >
            {renderLessonTabs()}
            {renderActiveLesson()}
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
      scrollEnabled={!isSwipingCare}
    >
      {renderStageToolbar()}
      <Cartoon3DStage
        snapshot={snapshot}
        flipState={flipState}
        onFlipToggle={handleFlipToggle}
        onHotspotPress={handleHotspotPress}
        height={270}
        themeMode={themeMode}
        showLabels={showLabels}
        exploded={exploded}
        explodedStep={explodedStep}
        soundEnabled={soundEnabled}
        beepTrigger={beepTrigger}
        stageProgress={stageProgress}
        onLightbulbHint={studyMode === 'learn' ? handleLightbulbHint : undefined}
      />
      <MascotBanner
        feedback={courseState.feedback}
        celebrate={completion[courseState.lesson]}
        subtitle={`当前环节：${currentLessonMeta.title}`}
        themeMode={themeMode}
        onAskCoach={() =>
          askCoachNow(
            courseState.feedback.kind === 'error'
              ? `我在「${currentLessonMeta.title}」遇到提示：${courseState.feedback.text}，请问怎么处理？`
              : undefined
          )
        }
      />
      {!stepsCollapsed ? (
        <>
          {renderLessonTabs()}
          {renderActiveLesson()}
        </>
      ) : null}
      {renderProgressCard()}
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
    flex: 1.15,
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
  lessonTabsWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  lessonTab: {
    flexGrow: 1,
    minWidth: 130,
    minHeight: MIN_TAP_TARGET,
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  lessonTabTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  lessonTabMeta: {
    fontSize: 12,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
  },
  lessonStack: {
    gap: CARTOON_SPACING.md,
  },
  helperCopy: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    lineHeight: 19,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
    marginBottom: 8,
  },
  subHeading: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
    marginTop: 10,
    marginBottom: 6,
  },
  gridWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  chipBtn: {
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
  chipBtnMuted: {
    opacity: 0.6,
  },
  chipBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  chipSubText: {
    fontSize: 12,
    fontWeight: '600',
    color: CARTOON_PALETTE.mutedInk,
    marginTop: 2,
  },
  slotBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: 140,
    flexGrow: 1,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderStyle: 'dashed',
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.paperBg,
    justifyContent: 'center',
  },
  slotBtnFilled: {
    borderStyle: 'solid',
    backgroundColor: CARTOON_PALETTE.primarySoft,
  },
  slotBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  labelTagBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: CARTOON_RADIUS.pill,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.sunSoft,
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  devicePortList: {
    gap: 10,
  },
  deviceBox: {
    backgroundColor: CARTOON_PALETTE.paperBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    padding: 10,
    gap: 8,
  },
  deviceTitle: {
    fontSize: 14,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  portBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.cardBg,
    justifyContent: 'center',
  },
  statusChipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 10,
  },
  statusPill: {
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  statusPillText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  careSwipeSurface: {
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.md,
    backgroundColor: CARTOON_PALETTE.paperBg,
    padding: 8,
    gap: 6,
    marginBottom: 10,
  },
  careSwipeBand: {
    minHeight: MIN_TAP_TARGET,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.sm,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  careSwipeText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  zoneBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: 110,
    flexGrow: 1,
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  actionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 10,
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
  resetBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.trayBg,
    justifyContent: 'center',
    alignSelf: 'flex-start',
    marginTop: 4,
  },
  resetBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  partCardList: {
    gap: 8,
  },
  buildPartCard: {
    minHeight: MIN_TAP_TARGET,
    padding: 12,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.paperBg,
    gap: 4,
    ...CARTOON_HARD_SHADOW_SM,
  },
  buildPartHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  priceBadge: {
    fontSize: 12,
    fontWeight: '800',
    color: CARTOON_PALETTE.mutedInk,
    backgroundColor: CARTOON_PALETTE.trayBg,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: CARTOON_RADIUS.pill,
  },
  specText: {
    fontSize: 12,
    fontWeight: '700',
    color: CARTOON_PALETTE.sky,
  },
  disclaimerText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
    lineHeight: 19,
  },
  progressChipsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: 8,
  },
  progressChip: {
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
    backgroundColor: CARTOON_PALETTE.cardBg,
  },
  progressChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
