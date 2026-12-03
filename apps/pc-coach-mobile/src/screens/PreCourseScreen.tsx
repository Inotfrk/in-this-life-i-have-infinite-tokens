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
  type CableId,
  type CareToolId,
  type CareZoneStatus,
  type CourseAction,
  type CourseState,
  type DeskDeviceId,
  type FeedbackKind,
  type IntroPartId,
} from '../domain/courseMachine.ts';
import { type ModuleProgressSummary } from '../domain/platformRegistry.ts';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW_SM,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
  MIN_TAP_TARGET,
} from '../theme/cartoonTokens.ts';
import {
  createCaseFlipState,
  setCaseFace,
  stepCaseFlip,
  toggleCaseFlip,
  type CaseFlipState,
  type CaseHotspotId,
} from '../three/caseFlip.ts';
import { type ToonSceneSnapshot } from '../three/toonSceneHtml.ts';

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
}

const INTRO_PICK_ITEMS: ReadonlyArray<{ id: IntroPartId; icon: string }> = [
  { id: 'monitor', icon: '🖥️' },
  { id: 'host', icon: '🖳' },
  { id: 'keyboard', icon: '⌨️' },
  { id: 'mouse', icon: '🖱️' },
  { id: 'laptop', icon: '💻' },
];

const CARE_STATUS_META: Record<CareZoneStatus, { icon: string; label: string; tone: string }> = {
  dirty: { icon: '🌫️', label: '待擦拭', tone: CARTOON_PALETTE.trayBg },
  clean: { icon: '✨', label: '已擦净', tone: CARTOON_PALETTE.primarySoft },
  hazard: { icon: '⚠️', label: '安全警示', tone: CARTOON_PALETTE.dangerSoft },
  water: { icon: '💧', label: '进液水痕', tone: CARTOON_PALETTE.skySoft },
  mark: { icon: '〰️', label: '刮花划痕', tone: CARTOON_PALETTE.accentSoft },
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
}: PreCourseScreenProps) {
  const { width } = useWindowDimensions();
  const isSideBySide = width >= 768;

  const [courseState, setCourseState] = useState<CourseState>(() => createCourseState());
  const [flipState, setFlipState] = useState<CaseFlipState>(() => createCaseFlipState('front'));
  const onContextChangeRef = useRef(onContextChange);
  onContextChangeRef.current = onContextChange;
  const onProgressChangeRef = useRef(onProgressChange);
  onProgressChangeRef.current = onProgressChange;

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
      setFlipState((prev) => {
        const next = stepCaseFlip(prev, delta);
        return next;
      });
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [flipState.isAnimating]);

  const currentLessonMeta = useMemo(
    () => LESSONS.find((l) => l.id === courseState.lesson) ?? LESSONS[0],
    [courseState.lesson]
  );

  const contextSummary = useMemo(() => {
    const [cur, total] = progress.counts[courseState.lesson];
    return `Pre 课程「${currentLessonMeta.title}」（进度 ${cur}/${total}）。当前提示：${courseState.feedback.text}`;
  }, [progress, courseState.lesson, courseState.feedback.text, currentLessonMeta.title]);

  useEffect(() => {
    onContextChangeRef.current?.({
      stageLabel: `Pre 基础四课 · ${currentLessonMeta.title}`,
      contextSummary,
      latestErrorCode: courseState.feedback.kind === 'error' ? courseState.lesson.toUpperCase() : undefined,
      latestErrorText: courseState.feedback.kind === 'error' ? courseState.feedback.text : undefined,
    });
  }, [currentLessonMeta.title, contextSummary, courseState.feedback, courseState.lesson]);

  function dispatchCourse(action: CourseAction) {
    const res = applyCourseAction(courseState, action);
    setCourseState(res.state);
    triggerHaptic(res.feedback.kind, reducedMotion);

    if (action.type === 'lesson' && action.id !== 'connect' && action.id !== 'intro') {
      setFlipState((prev) => setCaseFace(prev, 'front'));
    }
  }

  function handleFlipToggle() {
    triggerHaptic('info', reducedMotion);
    setFlipState((prev) => toggleCaseFlip(prev));
  }

  function handleHotspotPress(id: CaseHotspotId, _actionType: string) {
    if (courseState.lesson === 'connect' && id === 'rear-gpu-port') {
      const activeScene = courseState.connect.scene;
      dispatchCourse({
        type: 'connect-port',
        device: activeScene,
        port: courseState.connect.cable ?? 'hdmi',
      });
      return;
    }
    if (courseState.lesson === 'connect' && id === 'rear-mb-io') {
      const activeScene = courseState.connect.scene;
      dispatchCourse({
        type: 'connect-port',
        device: activeScene,
        port: 'dp',
      });
    }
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
      course: {
        placedDesk,
        labelledDesk,
        connectScene: courseState.connect.scene,
        connectLinks: activeLinks,
        carePowered: courseState.care.powered,
        carePlugged: courseState.care.plugged,
        careZones: courseState.care.zones,
        buildInstalled,
      },
    };
  }, [courseState, flipState.targetFace]);

  const askCoachNow = (promptOverride?: string) => {
    onOpenCoach({
      stageLabel: `Pre 基础四课 · ${currentLessonMeta.title}`,
      contextSummary,
      latestErrorCode: courseState.feedback.kind === 'error' ? courseState.lesson.toUpperCase() : undefined,
      latestErrorText: courseState.feedback.kind === 'error' ? courseState.feedback.text : undefined,
      initialPrompt: promptOverride,
    });
  };

  const renderLessonTabs = () => (
    <View style={styles.lessonTabsWrap}>
      {LESSONS.map((lesson) => {
        const active = courseState.lesson === lesson.id;
        const done = completion[lesson.id];
        const [cur, total] = progress.counts[lesson.id];
        return (
          <Pressable
            key={lesson.id}
            onPress={() => dispatchCourse({ type: 'lesson', id: lesson.id })}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            accessibilityLabel={`${lesson.title}，完成 ${cur}/${total}`}
            style={({ pressed }) => [
              styles.lessonTab,
              active ? styles.lessonTabActive : null,
              done && !active ? styles.lessonTabDone : null,
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.lessonTabTitle, active ? styles.whiteText : null]}>
              {lesson.icon} {lesson.title}
            </Text>
            <Text style={[styles.lessonTabMeta, active ? styles.whiteText : null]}>
              {done ? '✅ 已通关' : `📍 ${cur}/${total}`}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );

  const renderIntroLesson = () => (
    <View style={styles.lessonStack}>
      {/* Step 1: Pick & Place desk devices */}
      <CartoonCard
        title="第一步：把外设摆到桌面槽位"
        icon="🪑"
        badge={`${Object.keys(courseState.intro.desk).length}/${DESK_SLOTS.length}`}
      >
        <Text style={styles.helperCopy}>
          先点击拿起下面的一件设备，再点它对应的桌面位置（提示：有一件干扰项哦）。
        </Text>
        <View style={styles.gridWrap}>
          {INTRO_PICK_ITEMS.map((item) => {
            const info = DEVICES[item.id];
            const picked = courseState.intro.picked === item.id;
            const placed = item.id !== 'laptop' && Boolean(courseState.intro.desk[item.id]);
            return (
              <Pressable
                key={item.id}
                onPress={() => dispatchCourse({ type: 'intro-pick', id: item.id })}
                accessibilityRole="button"
                accessibilityLabel={`拿起${info.name}`}
                style={({ pressed }) => [
                  styles.chipBtn,
                  picked ? styles.chipBtnSelected : null,
                  placed ? styles.chipBtnDone : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={styles.chipBtnText}>
                  {item.icon} {info.name} {placed ? '✓' : picked ? '· 已拿起' : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.subHeading}>📍 点击桌面槽位放下：</Text>
        <View style={styles.gridWrap}>
          {DESK_SLOTS.map((slot) => {
            const placedId = courseState.intro.desk[slot.id];
            return (
              <Pressable
                key={slot.id}
                onPress={() => dispatchCourse({ type: 'intro-place', slot: slot.id })}
                accessibilityRole="button"
                accessibilityLabel={`放到${slot.label}`}
                style={({ pressed }) => [
                  styles.slotBtn,
                  placedId ? styles.slotBtnFilled : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={styles.slotBtnText}>
                  {placedId ? `✅ ${slot.label}：${DEVICES[placedId].name}` : `⬜ ${slot.label}`}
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
      >
        <Text style={styles.helperCopy}>
          先点选一台已放到桌面的设备，再点下方对应的名称标签点亮它。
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
                  isPickedDev ? styles.chipBtnSelected : null,
                  isLabelled ? styles.chipBtnDone : null,
                  !isPlaced ? styles.chipBtnMuted : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={styles.chipBtnText}>
                  {isLabelled ? '💡' : isPlaced ? '📌' : '⏳'} {DEVICES[devId].name}
                  {isLabelled ? ' 已点亮' : isPickedDev ? ' (待贴标)' : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.subHeading}>🏷️ 选择名称标签：</Text>
        <View style={styles.gridWrap}>
          {DESK_DEVICES.map((labelId) => (
            <Pressable
              key={labelId}
              onPress={() => dispatchCourse({ type: 'intro-label', label: labelId })}
              accessibilityRole="button"
              accessibilityLabel={`贴上${DEVICES[labelId].name}标签`}
              style={({ pressed }) => [
                styles.labelTagBtn,
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={styles.chipBtnText}>🏷️ {DEVICES[labelId].name}</Text>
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
      >
        <Text style={styles.helperCopy}>
          先拿起一张核心部件卡，再投进对应的功能箱。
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
                  picked ? styles.chipBtnSelected : null,
                  sorted ? styles.chipBtnDone : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={styles.chipBtnText}>
                  🃏 {info.name} {sorted ? '✓ 已入箱' : picked ? '· 已拿起' : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.subHeading}>📥 投进功能分类箱：</Text>
        <View style={styles.gridWrap}>
          {BINS.map((bin) => (
            <Pressable
              key={bin.id}
              onPress={() => dispatchCourse({ type: 'intro-drop-card', bin: bin.id })}
              accessibilityRole="button"
              accessibilityLabel={`投入${bin.label}`}
              style={({ pressed }) => [
                styles.slotBtn,
                courseState.intro.counts[bin.id] > 0 ? styles.slotBtnFilled : null,
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={styles.slotBtnText}>
                📥 {bin.label}（{courseState.intro.counts[bin.id]}）
              </Text>
            </Pressable>
          ))}
        </View>

        <Pressable
          onPress={() => dispatchCourse({ type: 'reset', lesson: 'intro' })}
          accessibilityRole="button"
          accessibilityLabel="重置认识电脑环节"
          style={({ pressed }) => [styles.resetBtn, pressed ? styles.btnPressed : null]}
        >
          <Text style={styles.resetBtnText}>🔄 重置「认识电脑」</Text>
        </Pressable>
      </CartoonCard>
    </View>
  );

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
          headerRight={
            <Pressable
              onPress={handleFlipToggle}
              accessibilityRole="button"
              accessibilityLabel="翻转查看主机背面接口"
              style={({ pressed }) => [styles.smallActionBtn, pressed ? styles.btnPressed : null]}
            >
              <Text style={styles.smallActionBtnText}>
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
                    selected ? styles.chipBtnSelected : null,
                    linksCount > 0 ? styles.chipBtnDone : null,
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={styles.chipBtnText}>
                    {sceneId === 'pc' ? '🖥️' : '🎮'} {SCENES[sceneId].label}
                    {linksCount > 0 ? ' · 已连线 ✓' : ' · 未连'}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        </CartoonCard>

        <CartoonCard title="第一步：从线盒拿起信号线" icon="🧵" tone="sun">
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
                    picked ? styles.chipBtnSelected : null,
                    pressed ? styles.btnPressed : null,
                  ]}
                >
                  <Text style={styles.chipBtnText}>
                    🔌 {CABLES[cableId].name} {picked ? '· 已手持' : ''}
                  </Text>
                  <Text style={styles.chipSubText}>{CABLES[cableId].note}</Text>
                </Pressable>
              );
            })}
          </View>
        </CartoonCard>

        <CartoonCard title="第二步：依次点击两端设备接口（点已插端口可拔线）" icon="🔌" tone="sky">
          <View style={styles.devicePortList}>
            {devicesEntries.map(([devId, dev]) => (
              <View key={devId} style={styles.deviceBox}>
                <Text style={styles.deviceTitle}>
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
                          pluggedCable ? styles.portBtnPlugged : null,
                          isPending ? styles.portBtnPending : null,
                          pressed ? styles.btnPressed : null,
                        ]}
                      >
                        <Text style={styles.chipBtnText}>
                          {pluggedCable
                            ? `✅ ${portLabel}（已插 ${pluggedCable.toUpperCase()} · 点此拔出）`
                            : isPending
                            ? `🔗 ${portLabel}（已接一端，去点另一台）`
                            : `⬜ ${portLabel} 接口`}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>

          <Pressable
            onPress={() => dispatchCourse({ type: 'connect-reset' })}
            accessibilityRole="button"
            accessibilityLabel="清空当前场景连线"
            style={({ pressed }) => [styles.resetBtn, pressed ? styles.btnPressed : null]}
          >
            <Text style={styles.resetBtnText}>🔄 清空当前场景连线</Text>
          </Pressable>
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
      >
        <View style={styles.statusChipRow}>
          <View
            style={[
              styles.statusPill,
              courseState.care.powered ? styles.statusBad : styles.statusGood,
            ]}
          >
            <Text style={styles.statusPillText}>
              {courseState.care.powered ? '⚡ 电源：亮屏通电中' : '⏻ 电源：已安全关机'}
            </Text>
          </View>
          <View
            style={[
              styles.statusPill,
              courseState.care.plugged ? styles.statusBad : styles.statusGood,
            ]}
          >
            <Text style={styles.statusPillText}>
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
              !courseState.care.powered ? styles.chipBtnDone : null,
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={styles.chipBtnText}>
              ⏻ {courseState.care.powered ? '1. 关闭电源' : '1. 已关机 ✓'}
            </Text>
          </Pressable>

          <Pressable
            onPress={() => dispatchCourse({ type: 'care-unplug' })}
            accessibilityRole="button"
            accessibilityLabel="拔掉电源插头"
            style={({ pressed }) => [
              styles.chipBtn,
              !courseState.care.plugged ? styles.chipBtnDone : null,
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={styles.chipBtnText}>
              🔌 {courseState.care.plugged ? '2. 拔掉插头' : '2. 已拔插头 ✓'}
            </Text>
          </Pressable>
        </View>
      </CartoonCard>

      <CartoonCard title="第二步：选清洁工具与擦拭力度（按钮代替按压）" icon="🧰" tone="sun">
        <View style={styles.gridWrap}>
          {(['microfiber', 'spray', 'paper', 'corrosive'] as CareToolId[]).map((toolId) => {
            const tool = TOOLS[toolId];
            const selected = courseState.care.tool === toolId;
            return (
              <Pressable
                key={toolId}
                onPress={() => dispatchCourse({ type: 'care-tool', tool: toolId })}
                accessibilityRole="button"
                accessibilityLabel={`选择工具${tool.name}`}
                style={({ pressed }) => [
                  styles.chipBtn,
                  selected ? styles.chipBtnSelected : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={styles.chipBtnText}>
                  {toolId === 'microfiber' ? '🧽' : toolId === 'spray' ? '💦' : toolId === 'paper' ? '🧻' : '🧪'}{' '}
                  {tool.name} {selected ? '· 已拿' : ''}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.subHeading}>✋ 擦拭力度档位：</Text>
        <View style={styles.gridWrap}>
          <Pressable
            onPress={() => dispatchCourse({ type: 'care-strength', strength: 'light' })}
            accessibilityRole="button"
            accessibilityLabel="选择轻擦力度"
            style={({ pressed }) => [
              styles.chipBtn,
              courseState.care.strength === 'light' ? styles.chipBtnDone : null,
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={styles.chipBtnText}>🪶 轻擦（推荐）</Text>
          </Pressable>
          <Pressable
            onPress={() => dispatchCourse({ type: 'care-strength', strength: 'heavy' })}
            accessibilityRole="button"
            accessibilityLabel="选择重压力度"
            style={({ pressed }) => [
              styles.chipBtn,
              courseState.care.strength === 'heavy' ? styles.chipBtnWarn : null,
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={styles.chipBtnText}>💪 重压（易留划痕）</Text>
          </Pressable>
        </View>
      </CartoonCard>

      <CartoonCard title="第三步：依次擦拭屏幕三个分区" icon="🖥️" tone="sky">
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
                  { backgroundColor: meta.tone },
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={styles.chipBtnText}>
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
            style={({ pressed }) => [styles.smallActionBtn, pressed ? styles.btnPressed : null]}
          >
            <Text style={styles.smallActionBtnText}>🧰 收起工具</Text>
          </Pressable>
          <Pressable
            onPress={() => dispatchCourse({ type: 'care-undo' })}
            accessibilityRole="button"
            accessibilityLabel="撤销上一步清洁操作"
            style={({ pressed }) => [styles.smallActionBtn, pressed ? styles.btnPressed : null]}
          >
            <Text style={styles.smallActionBtnText}>↩️ 撤销一步</Text>
          </Pressable>
          <Pressable
            onPress={() => dispatchCourse({ type: 'care-reset' })}
            accessibilityRole="button"
            accessibilityLabel="重置清洁台"
            style={({ pressed }) => [styles.resetBtn, pressed ? styles.btnPressed : null]}
          >
            <Text style={styles.resetBtnText}>🔄 重置清洁台</Text>
          </Pressable>
        </View>
      </CartoonCard>
    </View>
  );

  const renderBuildLesson = () => (
    <View style={styles.lessonStack}>
      {/* Explicit Safety Disclaimer */}
      <CartoonCard title="安全与教学声明" icon="🛡️" tone="sun">
        <Text style={styles.disclaimerText}>⚠️ {BUILD_SAFETY_DISCLAIMER}</Text>
      </CartoonCard>

      <CartoonCard
        title="第一步：从零件盘拿起核心部件"
        icon="🧩"
        badge={`${BUILD_PARTS.filter((p) => courseState.build.installed[p]).length}/${BUILD_PARTS.length}`}
      >
        <View style={styles.partCardList}>
          {BUILD_PARTS.map((partId) => {
            const info = BUILD_INFO[partId];
            const selected = courseState.build.selected === partId;
            const installed = Boolean(courseState.build.installed[partId]);
            return (
              <Pressable
                key={partId}
                onPress={() => dispatchCourse({ type: 'build-select', part: partId })}
                accessibilityRole="button"
                accessibilityLabel={`拿起${info.name}`}
                style={({ pressed }) => [
                  styles.buildPartCard,
                  selected ? styles.chipBtnSelected : null,
                  installed ? styles.chipBtnDone : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <View style={styles.buildPartHeader}>
                  <Text style={styles.chipBtnText}>
                    {partId === 'cpu' ? '🧠' : partId === 'ram' ? '⚡' : '🎮'} {info.name}
                  </Text>
                  <Text style={styles.priceBadge}>{info.price}</Text>
                </View>
                <Text style={styles.chipSubText}>{info.use}</Text>
                <Text style={styles.specText}>{info.specs}</Text>
              </Pressable>
            );
          })}
        </View>
      </CartoonCard>

      <CartoonCard title="第二步：点击主板对应插槽（点已装插槽可取下）" icon="🟩" tone="primary">
        <View style={styles.gridWrap}>
          {BUILD_SLOTS.map((slot) => {
            const installed = Boolean(courseState.build.installed[slot.id]);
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
                  installed ? styles.slotBtnFilled : null,
                  pressed ? styles.btnPressed : null,
                ]}
              >
                <Text style={styles.slotBtnText}>
                  {installed
                    ? `✅ ${slot.label}：${BUILD_INFO[slot.id].name}（点此取下）`
                    : `⬜ ${slot.label}（空槽位）`}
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
            style={({ pressed }) => [styles.smallActionBtn, pressed ? styles.btnPressed : null]}
          >
            <Text style={styles.smallActionBtnText}>↩️ 撤销放置</Text>
          </Pressable>
          <Pressable
            onPress={() => dispatchCourse({ type: 'build-reset' })}
            accessibilityRole="button"
            accessibilityLabel="重置装机练习"
            style={({ pressed }) => [styles.resetBtn, pressed ? styles.btnPressed : null]}
          >
            <Text style={styles.resetBtnText}>🔄 重置装机练习</Text>
          </Pressable>
        </View>
      </CartoonCard>
    </View>
  );

  const renderProgressCard = () => (
    <CartoonCard
      title="Pre 基础四课通关总览（仅实操推进，无跳过）"
      icon="🏆"
      badge={completion.all ? '全部通关 🎉' : '实操进行中'}
      tone={completion.all ? 'sun' : 'tray'}
      headerRight={
        <Pressable
          onPress={() => dispatchCourse({ type: 'reset', lesson: 'all' })}
          accessibilityRole="button"
          accessibilityLabel="重置全部四个课程环节"
          style={({ pressed }) => [styles.resetBtn, pressed ? styles.btnPressed : null]}
        >
          <Text style={styles.resetBtnText}>🔄 全部重置</Text>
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
              style={[styles.progressChip, done ? styles.progressChipDone : null]}
            >
              <Text style={styles.progressChipText}>
                {done ? '✅' : l.icon} {l.title} {cur}/{total}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={styles.disclaimerText}>🛡️ {BUILD_SAFETY_DISCLAIMER}</Text>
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
        >
          <Cartoon3DStage
            snapshot={snapshot}
            flipState={flipState}
            onFlipToggle={handleFlipToggle}
            onHotspotPress={handleHotspotPress}
            height={320}
          />
          <MascotBanner
            feedback={courseState.feedback}
            celebrate={completion[courseState.lesson]}
            subtitle={`当前环节：${currentLessonMeta.title}`}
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

        <ScrollView
          style={styles.rightPane}
          contentContainerStyle={styles.paneContent}
          showsVerticalScrollIndicator={false}
        >
          {renderLessonTabs()}
          {renderActiveLesson()}
        </ScrollView>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.scrollRoot}
      contentContainerStyle={styles.paneContent}
      showsVerticalScrollIndicator={false}
    >
      <Cartoon3DStage
        snapshot={snapshot}
        flipState={flipState}
        onFlipToggle={handleFlipToggle}
        onHotspotPress={handleHotspotPress}
        height={270}
      />
      <MascotBanner
        feedback={courseState.feedback}
        celebrate={completion[courseState.lesson]}
        subtitle={`当前环节：${currentLessonMeta.title}`}
        onAskCoach={() =>
          askCoachNow(
            courseState.feedback.kind === 'error'
              ? `我在「${currentLessonMeta.title}」遇到提示：${courseState.feedback.text}，请问怎么处理？`
              : undefined
          )
        }
      />
      {renderLessonTabs()}
      {renderActiveLesson()}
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
  lessonTabActive: {
    backgroundColor: CARTOON_PALETTE.primary,
  },
  lessonTabDone: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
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
  whiteText: {
    color: CARTOON_PALETTE.white,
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
  chipBtnSelected: {
    backgroundColor: CARTOON_PALETTE.sun,
  },
  chipBtnDone: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
  },
  chipBtnWarn: {
    backgroundColor: CARTOON_PALETTE.accentSoft,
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
  portBtnPlugged: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
  },
  portBtnPending: {
    backgroundColor: CARTOON_PALETTE.sun,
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
  statusGood: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
  },
  statusBad: {
    backgroundColor: CARTOON_PALETTE.dangerSoft,
  },
  statusPillText: {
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
  progressChipDone: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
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
