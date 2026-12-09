import * as Haptics from 'expo-haptics';
import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import { type PartCategory } from '../domain/catalog.ts';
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
  visibleCaseHotspots,
  type CaseFlipState,
  type CaseHotspotId,
} from '../three/caseFlip.ts';
import {
  buildToonSceneHtml,
  type ToonSceneBeepEvent,
  type ToonSceneSnapshot,
} from '../three/toonSceneHtml.ts';

export interface StageProgressInfo {
  current: number;
  total: number;
  label: string;
}

export interface Cartoon3DStageProps {
  snapshot: ToonSceneSnapshot;
  flipState: CaseFlipState;
  onFlipToggle: () => void;
  onHotspotPress: (id: CaseHotspotId, actionType: string) => void;
  height?: number;
  themeMode?: ThemeMode;
  showLabels?: boolean;
  exploded?: boolean;
  explodedStep?: number;
  highlightedErrors?: PartCategory[];
  soundEnabled?: boolean;
  beepTrigger?: ToonSceneBeepEvent;
  stageProgress?: StageProgressInfo;
  onLightbulbHint?: () => void;
}

interface WebIframeHandle {
  contentWindow?: {
    postMessage?: (message: unknown, targetOrigin: string) => void;
  } | null;
}

interface WebAudioOscillator {
  type: 'sine' | 'square' | 'sawtooth' | 'triangle';
  frequency: { setValueAtTime: (value: number, startTime: number) => void };
  connect: (dest: unknown) => void;
  start: (when?: number) => void;
  stop: (when?: number) => void;
}

interface WebAudioGain {
  gain: {
    setValueAtTime: (value: number, startTime: number) => void;
    exponentialRampToValueAtTime: (value: number, endTime: number) => void;
  };
  connect: (dest: unknown) => void;
}

interface WebAudioContextLike {
  state?: string;
  currentTime: number;
  destination: unknown;
  resume?: () => Promise<void> | void;
  createOscillator: () => WebAudioOscillator;
  createGain: () => WebAudioGain;
}

type CartoonPalette = Record<keyof typeof CARTOON_PALETTE, string>;

const ERROR_RING_COLOR = '#D9534F';
const STEP_RING_COLOR = '#F6C851';
const PRO_EXPLODE_ORDER: readonly PartCategory[] = [
  'case',
  'motherboard',
  'cpu',
  'cooler',
  'ram',
  'gpu',
  'storage',
  'psu',
];
const COURSE_BUILD_STEP_ORDER: readonly ('cpu' | 'ram' | 'gpu')[] = ['cpu', 'ram', 'gpu'];

const ALLOWED_HOTSPOT_IDS: ReadonlySet<CaseHotspotId> = new Set<CaseHotspotId>([
  'case-body',
  'rear-mb-io',
  'rear-gpu-port',
  'rear-psu-inlet',
  'rear-psu-switch',
  'rear-front-panel',
  'course-pc-hdmi',
  'course-pc-dp',
  'course-console-hdmi',
  'course-console-dp',
  'course-console-power',
]);

const DEFAULT_ACTION_BY_HOTSPOT: Record<CaseHotspotId, string> = {
  'case-body': 'toggle-flip',
  'rear-mb-io': 'set-display-motherboard',
  'rear-gpu-port': 'set-display-gpu',
  'rear-psu-inlet': 'toggle-psu-cord',
  'rear-psu-switch': 'toggle-psu-switch',
  'rear-front-panel': 'toggle-front-panel-power',
  'course-pc-hdmi': 'course-port-pc-hdmi',
  'course-pc-dp': 'course-port-pc-dp',
  'course-console-hdmi': 'course-port-console-hdmi',
  'course-console-dp': 'course-port-console-dp',
  'course-console-power': 'course-console-power',
};

function isAllowedHotspotId(value: unknown): value is CaseHotspotId {
  return typeof value === 'string' && ALLOWED_HOTSPOT_IDS.has(value as CaseHotspotId);
}

function triggerSelectionHaptic(): void {
  try {
    void Promise.resolve(Haptics.selectionAsync()).catch(() => undefined);
  } catch {
    // Ignore haptic unavailability on simulators/web
  }
}

function playWebSvgBeep(
  kind: ToonSceneBeepEvent['kind'],
  audioCtxRef: { current: WebAudioContextLike | null }
): void {
  try {
    const win = globalThis as unknown as {
      AudioContext?: new () => WebAudioContextLike;
      webkitAudioContext?: new () => WebAudioContextLike;
    };
    const AudioCtx = win.AudioContext ?? win.webkitAudioContext;
    if (!AudioCtx) return;
    const audioCtx = audioCtxRef.current ?? new AudioCtx();
    audioCtxRef.current = audioCtx;
    if (audioCtx.state === 'suspended' && typeof audioCtx.resume === 'function') {
      void Promise.resolve(audioCtx.resume()).catch(() => undefined);
    }
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    const now = audioCtx.currentTime;
    osc.type = kind === 'alarm' ? 'sawtooth' : kind === 'error' ? 'square' : 'sine';
    const freq = kind === 'alarm' ? 880 : kind === 'error' ? 320 : 660;
    const dur = kind === 'alarm' ? 0.24 : kind === 'error' ? 0.16 : 0.11;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + dur);
    osc.connect(gain);
    gain.connect(audioCtx.destination);
    osc.start(now);
    osc.stop(now + dur);
  } catch {
    // Ignore Web Audio autoplay/platform restrictions safely
  }
}

function escapeJsonForInlineJs(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function SvgPillTag({
  x,
  y,
  text,
  bg,
  ink,
}: {
  x: number;
  y: number;
  text: string;
  bg: string;
  ink: string;
}) {
  const width = Math.max(44, text.length * 10 + 16);
  const height = 20;
  return (
    <G>
      <Rect
        x={x - width / 2}
        y={y - height / 2}
        width={width}
        height={height}
        rx={7}
        fill={bg}
        stroke={ink}
        strokeWidth={1.6}
      />
      <SvgText
        x={x}
        y={y + 3.5}
        fontSize="9.5"
        fontWeight="bold"
        fill={ink}
        textAnchor="middle"
      >
        {text}
      </SvgText>
    </G>
  );
}

interface SvgStageProps {
  snapshot: ToonSceneSnapshot;
  flipState: CaseFlipState;
  height: number;
  palette: CartoonPalette;
  isDark: boolean;
  onCaseFlip: () => void;
  onHotspot: (id: CaseHotspotId, actionType: string) => void;
}

function CourseSvgIllustration({
  snapshot,
  isRear,
  palette,
  isDark,
  onCaseFlip,
  onHotspot,
}: {
  snapshot: ToonSceneSnapshot;
  isRear: boolean;
  palette: CartoonPalette;
  isDark: boolean;
  onCaseFlip: () => void;
  onHotspot: (id: CaseHotspotId, actionType: string) => void;
}) {
  const course = snapshot.course;
  const lesson = snapshot.lesson ?? 'intro';
  const showLabels = Boolean(snapshot.showLabels);
  const exploded = Boolean(snapshot.exploded);
  const explodedStep = snapshot.explodedStep;
  const errorSet = new Set<PartCategory>(snapshot.highlightedErrors ?? []);

  const placed = new Set(course?.placedDesk ?? []);
  const labelled = new Set(course?.labelledDesk ?? []);
  const built = new Set(course?.buildInstalled ?? []);
  const links = course?.connectLinks ?? [];
  const sourceDevice = course?.connectScene === 'console' ? 'console' : 'pc';
  const isConsole = sourceDevice === 'console';
  const hdmiLinked = links.some((l) => l.cable === 'hdmi');
  const dpLinked = links.some((l) => l.cable === 'dp');
  const hasMonitorLink = links.some(
    (l) =>
      (l.to === 'monitor' || l.from === 'monitor') &&
      (l.from === sourceDevice || l.to === sourceDevice)
  );
  const consolePowered = Boolean(course?.consolePowered);

  const shellOuterFill = isDark ? '#343A4A' : '#E3DAC6';
  const shellInnerFill = isDark ? '#272C38' : '#F2ECE0';

  if (isRear && lesson === 'connect') {
    return (
      <View style={styles.svgCanvasInner}>
        <Svg width="100%" height="100%" viewBox="0 0 420 260">
          <Rect x="0" y="0" width="420" height="260" fill={palette.paperBg} />
          <Rect
            x="20"
            y="218"
            width="380"
            height="24"
            rx="10"
            fill={palette.trayBg}
            stroke={palette.ink}
            strokeWidth={2.5}
          />

          {/* Rear Source Device (PC or Console) */}
          <Rect
            x={isConsole ? 42 : 54}
            y={isConsole ? 84 : 34}
            width={isConsole ? 156 : 132}
            height={isConsole ? 132 : 186}
            rx="14"
            fill={shellOuterFill}
            stroke={palette.ink}
            strokeWidth={2.5}
          />
          <Rect
            x={isConsole ? 50 : 62}
            y={isConsole ? 92 : 42}
            width={isConsole ? 140 : 116}
            height={isConsole ? 116 : 170}
            rx="10"
            fill={shellInnerFill}
            stroke={palette.ink}
            strokeWidth={2}
          />

          {isConsole ? (
            <G>
              <SvgText
                x="120"
                y="112"
                fontSize="11"
                fontWeight="bold"
                fill={palette.ink}
                textAnchor="middle"
              >
                🎮 游戏机背面接口
              </SvgText>
              <Rect
                x="62"
                y="124"
                width="54"
                height="30"
                rx="6"
                fill={hdmiLinked ? palette.primarySoft : palette.sunSoft}
                stroke={palette.ink}
                strokeWidth={2}
              />
              <SvgText
                x="89"
                y="143"
                fontSize="10"
                fontWeight="bold"
                fill={palette.ink}
                textAnchor="middle"
              >
                {hdmiLinked ? 'HDMI ✓' : 'HDMI口'}
              </SvgText>

              <Rect
                x="124"
                y="124"
                width="54"
                height="30"
                rx="6"
                fill={palette.trayBg}
                stroke={palette.ink}
                strokeWidth={2}
              />
              <SvgText
                x="151"
                y="143"
                fontSize="9"
                fontWeight="bold"
                fill={palette.mutedInk}
                textAnchor="middle"
              >
                无DP槽
              </SvgText>

              <Rect
                x="66"
                y="164"
                width="108"
                height="32"
                rx="7"
                fill={consolePowered ? palette.primarySoft : palette.dangerSoft}
                stroke={palette.ink}
                strokeWidth={2}
              />
              <SvgText
                x="120"
                y="184"
                fontSize="10"
                fontWeight="bold"
                fill={palette.ink}
                textAnchor="middle"
              >
                {consolePowered ? '🔌 AC电源已接 ✓' : '🔌 AC电源未接'}
              </SvgText>
            </G>
          ) : (
            <G>
              <Rect
                x="74"
                y="54"
                width="42"
                height="62"
                rx="6"
                fill={palette.skySoft}
                stroke={palette.ink}
                strokeWidth={2}
              />
              <SvgText
                x="95"
                y="74"
                fontSize="10"
                fontWeight="bold"
                fill={palette.ink}
                textAnchor="middle"
              >
                主板
              </SvgText>
              <SvgText
                x="95"
                y="88"
                fontSize="9"
                fill={palette.mutedInk}
                textAnchor="middle"
              >
                I/O区
              </SvgText>

              <Rect
                x="70"
                y="126"
                width="48"
                height="32"
                rx="6"
                fill={hdmiLinked ? palette.primarySoft : palette.sunSoft}
                stroke={palette.ink}
                strokeWidth={2}
              />
              <SvgText
                x="94"
                y="146"
                fontSize="10"
                fontWeight="bold"
                fill={palette.ink}
                textAnchor="middle"
              >
                {hdmiLinked ? 'HDMI✓' : 'HDMI'}
              </SvgText>

              <Rect
                x="122"
                y="126"
                width="48"
                height="32"
                rx="6"
                fill={dpLinked ? palette.skySoft : palette.cardBg}
                stroke={palette.ink}
                strokeWidth={2}
              />
              <SvgText
                x="146"
                y="146"
                fontSize="10"
                fontWeight="bold"
                fill={palette.ink}
                textAnchor="middle"
              >
                {dpLinked ? 'DP✓' : 'DP口'}
              </SvgText>

              <Rect
                x="74"
                y="168"
                width="92"
                height="34"
                rx="6"
                fill={palette.trayBg}
                stroke={palette.ink}
                strokeWidth={2}
              />
              <SvgText
                x="120"
                y="189"
                fontSize="10"
                fontWeight="bold"
                fill={palette.ink}
                textAnchor="middle"
              >
                电源 AC + 总开关
              </SvgText>
            </G>
          )}

          {/* Monitor Rear Ports */}
          <Rect
            x="248"
            y="54"
            width="128"
            height="104"
            rx="14"
            fill={palette.cardBg}
            stroke={palette.ink}
            strokeWidth={2.5}
          />
          <Rect
            x="298"
            y="158"
            width="28"
            height="40"
            fill={palette.trayBg}
            stroke={palette.ink}
            strokeWidth={2}
          />
          <Rect
            x="276"
            y="196"
            width="72"
            height="16"
            rx="8"
            fill={palette.cardBg}
            stroke={palette.ink}
            strokeWidth={2}
          />
          <SvgText
            x="312"
            y="84"
            fontSize="11"
            fontWeight="bold"
            fill={palette.ink}
            textAnchor="middle"
          >
            显示器背面
          </SvgText>
          <Rect
            x="266"
            y="102"
            width="40"
            height="22"
            rx="5"
            fill={palette.primarySoft}
            stroke={palette.ink}
            strokeWidth={1.8}
          />
          <SvgText
            x="286"
            y="117"
            fontSize="9"
            fontWeight="bold"
            fill={palette.ink}
            textAnchor="middle"
          >
            HDMI
          </SvgText>
          <Rect
            x="318"
            y="102"
            width="40"
            height="22"
            rx="5"
            fill={palette.skySoft}
            stroke={palette.ink}
            strokeWidth={1.8}
          />
          <SvgText
            x="338"
            y="117"
            fontSize="9"
            fontWeight="bold"
            fill={palette.ink}
            textAnchor="middle"
          >
            DP
          </SvgText>

          {/* Connection Cable */}
          {hasMonitorLink ? (
            <Path
              d="M178 140 C216 140, 224 114, 266 114"
              fill="none"
              stroke={dpLinked ? palette.sky : palette.primary}
              strokeWidth={5}
              strokeLinecap="round"
            />
          ) : (
            <Path
              d="M178 140 C216 140, 224 114, 266 114"
              fill="none"
              stroke={palette.mutedInk}
              strokeWidth={2.5}
              strokeDasharray="6 6"
            />
          )}

          {showLabels ? (
            <G>
              <SvgPillTag
                x={120}
                y={isConsole ? 68 : 22}
                text={isConsole ? '游戏机背面' : '主机背面'}
                bg={palette.sunSoft}
                ink={palette.ink}
              />
              <SvgPillTag x={312} y={40} text="显示器输入口" bg={palette.skySoft} ink={palette.ink} />
            </G>
          ) : null}
        </Svg>

        {/* Interactive >=44pt Course Rear Hotspots */}
        <View
          style={[
            styles.rearHotspotGrid,
            { backgroundColor: palette.trayBg, borderTopColor: palette.ink },
          ]}
        >
          {isConsole ? (
            <>
              <Pressable
                onPress={() => onHotspot('course-console-hdmi', 'course-port-console-hdmi')}
                accessibilityRole="button"
                accessibilityLabel="游戏主机背面 HDMI 接口"
                style={[
                  styles.rearHotspotBtn,
                  { backgroundColor: palette.cardBg, borderColor: palette.ink },
                  hdmiLinked ? [styles.rearHotspotActive, { backgroundColor: palette.primarySoft }] : null,
                ]}
              >
                <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🎮 游戏机 HDMI</Text>
              </Pressable>
              <Pressable
                onPress={() => onHotspot('course-console-dp', 'course-port-console-dp')}
                accessibilityRole="button"
                accessibilityLabel="游戏主机背面 DP 预留槽"
                style={[
                  styles.rearHotspotBtn,
                  { backgroundColor: palette.cardBg, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🚫 DP 预留槽</Text>
              </Pressable>
              <Pressable
                onPress={() => onHotspot('course-console-power', 'course-console-power')}
                accessibilityRole="button"
                accessibilityLabel="游戏主机背面 AC 电源口"
                style={[
                  styles.rearHotspotBtn,
                  { backgroundColor: palette.cardBg, borderColor: palette.ink },
                  consolePowered
                    ? [styles.rearHotspotActive, { backgroundColor: palette.primarySoft }]
                    : null,
                ]}
              >
                <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>
                  {consolePowered ? '🔌 电源已接 ✓' : '🔌 接通电源'}
                </Text>
              </Pressable>
            </>
          ) : (
            <>
              <Pressable
                onPress={() => onHotspot('course-pc-hdmi', 'course-port-pc-hdmi')}
                accessibilityRole="button"
                accessibilityLabel="电脑背面 HDMI 接口"
                style={[
                  styles.rearHotspotBtn,
                  { backgroundColor: palette.cardBg, borderColor: palette.ink },
                  hdmiLinked ? [styles.rearHotspotActive, { backgroundColor: palette.primarySoft }] : null,
                ]}
              >
                <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🖥️ 电脑 HDMI</Text>
              </Pressable>
              <Pressable
                onPress={() => onHotspot('course-pc-dp', 'course-port-pc-dp')}
                accessibilityRole="button"
                accessibilityLabel="电脑背面 DP 接口"
                style={[
                  styles.rearHotspotBtn,
                  { backgroundColor: palette.cardBg, borderColor: palette.ink },
                  dpLinked ? [styles.rearHotspotActive, { backgroundColor: palette.primarySoft }] : null,
                ]}
              >
                <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🖥️ 电脑 DP</Text>
              </Pressable>
            </>
          )}
          <Pressable
            onPress={onCaseFlip}
            accessibilityRole="button"
            accessibilityLabel="翻转回机箱正面"
            style={[
              styles.rearHotspotBtn,
              { backgroundColor: palette.sunSoft, borderColor: palette.ink },
            ]}
          >
            <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🔄 翻回正面</Text>
          </Pressable>
        </View>
      </View>
    );
  }

  const monDy = exploded ? -12 : 0;
  const hostDx = exploded ? 12 : 0;
  const kbDy = exploded ? 10 : 0;
  const mouseDx = exploded ? 12 : 0;
  const activeBuildStep =
    exploded && typeof explodedStep === 'number'
      ? COURSE_BUILD_STEP_ORDER[explodedStep] ?? null
      : null;

  return (
    <View style={styles.svgCanvasInner}>
      <Svg width="100%" height="100%" viewBox="0 0 420 260">
        <Rect x="0" y="0" width="420" height="260" fill={palette.paperBg} />
        <Rect
          x="18"
          y="206"
          width="384"
          height="30"
          rx="12"
          fill={palette.trayBg}
          stroke={palette.ink}
          strokeWidth={2.5}
        />

        {lesson === 'intro' ? (
          <G>
            {/* Monitor */}
            <Rect
              x="128"
              y={36 + monDy}
              width="148"
              height="96"
              rx="12"
              fill={placed.has('monitor') ? palette.skySoft : palette.cardBg}
              stroke={palette.ink}
              strokeWidth={2.5}
              strokeDasharray={placed.has('monitor') ? undefined : '6 4'}
            />
            <Rect
              x="190"
              y={132 + monDy}
              width="24"
              height="26"
              fill={palette.trayBg}
              stroke={palette.ink}
              strokeWidth={2}
            />
            <Rect
              x="166"
              y={156 + monDy}
              width="72"
              height="12"
              rx="6"
              fill={palette.cardBg}
              stroke={palette.ink}
              strokeWidth={2}
            />
            <SvgText
              x="202"
              y={88 + monDy}
              fontSize="13"
              fontWeight="bold"
              fill={palette.ink}
              textAnchor="middle"
            >
              {placed.has('monitor')
                ? labelled.has('monitor')
                  ? '🖥️ 显示器 ✓'
                  : '🖥️ 已放显示器'
                : '显示器槽位'}
            </SvgText>

            {/* Host PC */}
            <Rect
              x={294 + hostDx}
              y="46"
              width="84"
              height="154"
              rx="14"
              fill={placed.has('host') ? palette.primarySoft : palette.cardBg}
              stroke={palette.ink}
              strokeWidth={2.5}
              strokeDasharray={placed.has('host') ? undefined : '6 4'}
            />
            <Circle
              cx={336 + hostDx}
              cy="74"
              r="14"
              fill={placed.has('host') ? palette.accent : palette.trayBg}
              stroke={palette.ink}
              strokeWidth={2}
            />
            <SvgText
              x={336 + hostDx}
              y="128"
              fontSize="12"
              fontWeight="bold"
              fill={palette.ink}
              textAnchor="middle"
            >
              {placed.has('host')
                ? labelled.has('host')
                  ? '🖳 主机 ✓'
                  : '🖳 主机'
                : '主机槽位'}
            </SvgText>

            {/* Keyboard & Mouse */}
            <Rect
              x="44"
              y={174 + kbDy}
              width="146"
              height="26"
              rx="8"
              fill={placed.has('keyboard') ? palette.sunSoft : palette.cardBg}
              stroke={palette.ink}
              strokeWidth={2.2}
              strokeDasharray={placed.has('keyboard') ? undefined : '5 4'}
            />
            <SvgText
              x="117"
              y={191 + kbDy}
              fontSize="11"
              fontWeight="bold"
              fill={palette.ink}
              textAnchor="middle"
            >
              {placed.has('keyboard') ? '⌨️ 键盘' : '键盘槽位'}
            </SvgText>

            <Rect
              x={206 + mouseDx}
              y={174 + kbDy}
              width="66"
              height="26"
              rx="12"
              fill={placed.has('mouse') ? palette.accentSoft : palette.cardBg}
              stroke={palette.ink}
              strokeWidth={2.2}
              strokeDasharray={placed.has('mouse') ? undefined : '5 4'}
            />
            <SvgText
              x={239 + mouseDx}
              y={191 + kbDy}
              fontSize="11"
              fontWeight="bold"
              fill={palette.ink}
              textAnchor="middle"
            >
              {placed.has('mouse') ? '🖱️ 鼠标' : '鼠标'}
            </SvgText>

            {showLabels ? (
              <G>
                <SvgPillTag x={202} y={24 + monDy} text="显示器 · 输出画面" bg={palette.skySoft} ink={palette.ink} />
                <SvgPillTag x={336 + hostDx} y={32} text="主机 · 核心运算" bg={palette.primarySoft} ink={palette.ink} />
                <SvgPillTag x={117} y={160 + kbDy} text="键盘" bg={palette.sunSoft} ink={palette.ink} />
                <SvgPillTag x={239 + mouseDx} y={160 + kbDy} text="鼠标" bg={palette.accentSoft} ink={palette.ink} />
              </G>
            ) : null}
          </G>
        ) : null}

        {lesson === 'connect' ? (
          <G>
            <Rect
              x={exploded ? 30 : 42}
              y="58"
              width="110"
              height="142"
              rx="14"
              fill={isConsole ? palette.accentSoft : palette.primarySoft}
              stroke={palette.ink}
              strokeWidth={2.5}
            />
            <SvgText
              x={exploded ? 85 : 97}
              y="96"
              fontSize="13"
              fontWeight="bold"
              fill={palette.ink}
              textAnchor="middle"
            >
              {isConsole ? '🎮 游戏机' : '🖳 台式主机'}
            </SvgText>
            <SvgText
              x={exploded ? 85 : 97}
              y="120"
              fontSize="10"
              fill={palette.mutedInk}
              textAnchor="middle"
            >
              {isConsole ? '仅 HDMI 接口' : 'HDMI + DP 接口'}
            </SvgText>

            <Rect
              x={exploded ? 252 : 242}
              y="42"
              width="136"
              height="98"
              rx="12"
              fill={palette.skySoft}
              stroke={palette.ink}
              strokeWidth={2.5}
            />
            <Rect
              x={exploded ? 308 : 298}
              y="140"
              width="24"
              height="32"
              fill={palette.trayBg}
              stroke={palette.ink}
              strokeWidth={2}
            />
            <Rect
              x={exploded ? 284 : 274}
              y="172"
              width="72"
              height="14"
              rx="7"
              fill={palette.cardBg}
              stroke={palette.ink}
              strokeWidth={2}
            />
            <SvgText
              x={exploded ? 320 : 310}
              y="94"
              fontSize="13"
              fontWeight="bold"
              fill={palette.ink}
              textAnchor="middle"
            >
              {hasMonitorLink ? '🖥️ 已收到画面！' : '🖥️ 等待信号线'}
            </SvgText>

            <Path
              d="M152 132 C196 132, 200 100, 242 100"
              fill="none"
              stroke={hasMonitorLink ? palette.primary : palette.mutedInk}
              strokeWidth={hasMonitorLink ? 5 : 2.5}
              strokeDasharray={hasMonitorLink ? undefined : '6 5'}
              strokeLinecap="round"
            />
            {showLabels ? (
              <G>
                <SvgPillTag
                  x={exploded ? 85 : 97}
                  y={44}
                  text={isConsole ? '游戏机 · 仅HDMI' : '主机 · 信号输出'}
                  bg={palette.primarySoft}
                  ink={palette.ink}
                />
                <SvgPillTag
                  x={exploded ? 320 : 310}
                  y={28}
                  text="显示器 · 画面输入"
                  bg={palette.skySoft}
                  ink={palette.ink}
                />
              </G>
            ) : null}
          </G>
        ) : null}

        {lesson === 'care' ? (
          <G>
            <Rect
              x="98"
              y="28"
              width="224"
              height="142"
              rx="14"
              fill={palette.cardBg}
              stroke={palette.ink}
              strokeWidth={2.5}
            />
            {(['top', 'mid', 'bottom'] as const).map((zone, idx) => {
              const status = course?.careZones?.[zone] ?? 'dirty';
              const fill =
                status === 'clean'
                  ? palette.primarySoft
                  : status === 'hazard'
                  ? palette.dangerSoft
                  : status === 'water'
                  ? palette.skySoft
                  : status === 'mark'
                  ? palette.accentSoft
                  : palette.trayBg;
              const label =
                status === 'clean'
                  ? '✨ 已擦净'
                  : status === 'hazard'
                  ? '⚠️ 危险'
                  : status === 'water'
                  ? '💧 渗水'
                  : status === 'mark'
                  ? '〰️ 划痕'
                  : '灰尘区';
              const explodeOffset = exploded ? (idx - 1) * 5 : 0;
              return (
                <G key={zone}>
                  <Rect
                    x="114"
                    y={40 + idx * 40 + explodeOffset}
                    width="192"
                    height="34"
                    rx="8"
                    fill={fill}
                    stroke={palette.ink}
                    strokeWidth={2}
                  />
                  <SvgText
                    x="210"
                    y={62 + idx * 40 + explodeOffset}
                    fontSize="12"
                    fontWeight="bold"
                    fill={palette.ink}
                    textAnchor="middle"
                  >
                    {label}
                  </SvgText>
                  {showLabels ? (
                    <SvgPillTag
                      x={348}
                      y={57 + idx * 40 + explodeOffset}
                      text={idx === 0 ? '上区' : idx === 1 ? '中区' : '下区'}
                      bg={palette.sunSoft}
                      ink={palette.ink}
                    />
                  ) : null}
                </G>
              );
            })}
            <Rect
              x="196"
              y="170"
              width="28"
              height="24"
              fill={palette.trayBg}
              stroke={palette.ink}
              strokeWidth={2}
            />
            <Rect
              x="166"
              y="194"
              width="88"
              height="12"
              rx="6"
              fill={palette.cardBg}
              stroke={palette.ink}
              strokeWidth={2}
            />
            <Circle
              cx="306"
              cy="160"
              r="5"
              fill={course?.carePowered ? palette.danger : palette.primary}
              stroke={palette.ink}
              strokeWidth={1.8}
            />
            <SvgText
              x="54"
              y="112"
              fontSize="11"
              fontWeight="bold"
              fill={palette.ink}
              textAnchor="middle"
            >
              {course?.carePlugged ? '🔌 已插电' : '🔌 已拔插头'}
            </SvgText>
          </G>
        ) : null}

        {lesson === 'build' ? (
          <G>
            <Rect
              x="84"
              y="24"
              width="252"
              height="176"
              rx="16"
              fill={palette.primarySoft}
              stroke={palette.ink}
              strokeWidth={2.5}
            />
            <SvgText
              x="210"
              y="46"
              fontSize="12"
              fontWeight="bold"
              fill={palette.ink}
              textAnchor="middle"
            >
              {exploded ? '💥 爆炸图拆解 · 教学主板' : '🧩 教学主板 (仅示意)'}
            </SvgText>

            {/* CPU Socket */}
            <Rect
              x={exploded ? 102 : 114}
              y={exploded ? 54 : 60}
              width="92"
              height="64"
              rx="10"
              fill={built.has('cpu') ? palette.sun : palette.cardBg}
              stroke={palette.ink}
              strokeWidth={2.2}
              strokeDasharray={built.has('cpu') ? undefined : '5 4'}
            />
            {errorSet.has('cpu') ? (
              <Rect
                x={(exploded ? 102 : 114) - 4}
                y={(exploded ? 54 : 60) - 4}
                width="100"
                height="72"
                rx="12"
                fill="none"
                stroke={ERROR_RING_COLOR}
                strokeWidth={3.5}
              />
            ) : activeBuildStep === 'cpu' ? (
              <Rect
                x={(exploded ? 102 : 114) - 4}
                y={(exploded ? 54 : 60) - 4}
                width="100"
                height="72"
                rx="12"
                fill="none"
                stroke={STEP_RING_COLOR}
                strokeWidth={3}
                strokeDasharray="6 4"
              />
            ) : null}
            <SvgText
              x={exploded ? 148 : 160}
              y={exploded ? 90 : 96}
              fontSize="12"
              fontWeight="bold"
              fill={built.has('cpu') ? CARTOON_PALETTE.ink : palette.ink}
              textAnchor="middle"
            >
              {built.has('cpu') ? '🧠 CPU ✓' : 'CPU 插槽'}
            </SvgText>

            {/* RAM Slot */}
            <Rect
              x={exploded ? 246 : 234}
              y={exploded ? 50 : 56}
              width="72"
              height="74"
              rx="10"
              fill={built.has('ram') ? palette.skySoft : palette.cardBg}
              stroke={palette.ink}
              strokeWidth={2.2}
              strokeDasharray={built.has('ram') ? undefined : '5 4'}
            />
            {errorSet.has('ram') ? (
              <Rect
                x={(exploded ? 246 : 234) - 4}
                y={(exploded ? 50 : 56) - 4}
                width="80"
                height="82"
                rx="12"
                fill="none"
                stroke={ERROR_RING_COLOR}
                strokeWidth={3.5}
              />
            ) : activeBuildStep === 'ram' ? (
              <Rect
                x={(exploded ? 246 : 234) - 4}
                y={(exploded ? 50 : 56) - 4}
                width="80"
                height="82"
                rx="12"
                fill="none"
                stroke={STEP_RING_COLOR}
                strokeWidth={3}
                strokeDasharray="6 4"
              />
            ) : null}
            <SvgText
              x={exploded ? 282 : 270}
              y={exploded ? 90 : 96}
              fontSize="12"
              fontWeight="bold"
              fill={palette.ink}
              textAnchor="middle"
            >
              {built.has('ram') ? '⚡ 内存 ✓' : '内存槽'}
            </SvgText>

            {/* GPU PCIe Slot */}
            <Rect
              x="114"
              y={exploded ? 152 : 142}
              width="192"
              height="40"
              rx="10"
              fill={built.has('gpu') ? palette.accentSoft : palette.cardBg}
              stroke={palette.ink}
              strokeWidth={2.2}
              strokeDasharray={built.has('gpu') ? undefined : '5 4'}
            />
            {errorSet.has('gpu') ? (
              <Rect
                x="110"
                y={(exploded ? 152 : 142) - 4}
                width="200"
                height="48"
                rx="12"
                fill="none"
                stroke={ERROR_RING_COLOR}
                strokeWidth={3.5}
              />
            ) : activeBuildStep === 'gpu' ? (
              <Rect
                x="110"
                y={(exploded ? 152 : 142) - 4}
                width="200"
                height="48"
                rx="12"
                fill="none"
                stroke={STEP_RING_COLOR}
                strokeWidth={3}
                strokeDasharray="6 4"
              />
            ) : null}
            <SvgText
              x="210"
              y={exploded ? 176 : 166}
              fontSize="12"
              fontWeight="bold"
              fill={palette.ink}
              textAnchor="middle"
            >
              {built.has('gpu') ? '🎮 显卡 ✓' : '显卡 PCIe 插槽'}
            </SvgText>

            {showLabels || exploded ? (
              <G>
                <SvgPillTag
                  x={exploded ? 148 : 160}
                  y={exploded ? 40 : 48}
                  text="CPU · 运算核心"
                  bg={palette.sunSoft}
                  ink={palette.ink}
                />
                <SvgPillTag
                  x={exploded ? 282 : 270}
                  y={exploded ? 38 : 44}
                  text="内存 · 临时工作台"
                  bg={palette.skySoft}
                  ink={palette.ink}
                />
                <SvgPillTag
                  x={210}
                  y={exploded ? 202 : 194}
                  text="显卡 · 图形输出"
                  bg={palette.accentSoft}
                  ink={palette.ink}
                />
              </G>
            ) : null}
          </G>
        ) : null}
      </Svg>

      {lesson === 'connect' ? (
        <Pressable
          onPress={onCaseFlip}
          accessibilityRole="button"
          accessibilityLabel="翻转查看主机背面接口"
          style={[
            styles.svgCornerAction,
            { backgroundColor: palette.sunSoft, borderColor: palette.ink, shadowColor: palette.ink },
          ]}
        >
          <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🔄 查看背面接口</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ProSvgIllustration({
  snapshot,
  isRear,
  palette,
  isDark,
  onCaseFlip,
  onHotspot,
}: {
  snapshot: ToonSceneSnapshot;
  isRear: boolean;
  palette: CartoonPalette;
  isDark: boolean;
  onCaseFlip: () => void;
  onHotspot: (id: CaseHotspotId, actionType: string) => void;
}) {
  const pro = snapshot.pro;
  const installed = new Set(pro?.installedCategories ?? []);
  const showLabels = Boolean(snapshot.showLabels);
  const exploded = Boolean(snapshot.exploded);
  const explodedStep = snapshot.explodedStep;
  const activeStepCat: PartCategory | null =
    exploded && typeof explodedStep === 'number'
      ? PRO_EXPLODE_ORDER[explodedStep] ?? null
      : null;
  const errorSet = new Set<PartCategory>(snapshot.highlightedErrors ?? []);

  const caseColor = pro?.caseProfile?.colorHex ?? (isDark ? '#383E4E' : '#F4EFE4');
  const caseLabel = pro?.caseProfile?.formFactor ?? 'ATX';
  const wiring = pro?.wiring ?? {
    psuCordPlugged: false,
    psuSwitchOn: false,
    displayCableTarget: 'none' as const,
    frontPanelPowerWired: false,
  };
  const hasDiscreteGpu = Boolean(pro?.hasDiscreteGpu || installed.has('gpu'));

  const shadowFill = isDark ? '#111319' : '#DDD3BE';
  const bevelTopFill = isDark ? '#333848' : '#E3DAC6';
  const bevelSideFill = isDark ? '#272C3A' : '#CFC4AE';
  const chamberInnerFill = isDark ? '#1F2430' : '#F9F4E8';
  const rearOuterFill = isDark ? '#343A4A' : '#DFD5C0';
  const rearInnerFill = isDark ? '#252A36' : '#EFE7D6';

  if (!isRear) {
    const caseOx = exploded ? -6 : 0;
    const mbOx = exploded ? -6 : 0;
    const mbOy = exploded ? -4 : 0;
    const cpuOx = exploded ? -12 : 0;
    const cpuOy = exploded ? -10 : 0;
    const ramOx = exploded ? 14 : 0;
    const ramOy = exploded ? -10 : 0;
    const ssdOx = exploded ? 16 : 0;
    const ssdOy = exploded ? 2 : 0;
    const gpuOx = exploded ? 10 : 0;
    const gpuOy = exploded ? 8 : 0;
    const psuOx = exploded ? -10 : 0;
    const psuOy = exploded ? 10 : 0;

    return (
      <View style={styles.svgCanvasInner}>
        <Svg width="100%" height="100%" viewBox="0 0 420 260">
          <Rect x="0" y="0" width="420" height="260" fill={palette.paperBg} />
          {/* 3D-style ground shadow */}
          <Polygon points="94,232 332,232 350,244 110,244" fill={shadowFill} />

          {/* Side depth bevel */}
          <Polygon
            points={`${92 + caseOx},26 ${116 + caseOx},14 ${334 + caseOx},14 ${310 + caseOx},26`}
            fill={bevelTopFill}
            stroke={palette.ink}
            strokeWidth={2.5}
          />
          <Polygon
            points={`${310 + caseOx},26 ${334 + caseOx},14 ${334 + caseOx},218 ${310 + caseOx},232`}
            fill={bevelSideFill}
            stroke={palette.ink}
            strokeWidth={2.5}
          />

          {/* Case main front-side chamber */}
          <Rect
            x={92 + caseOx}
            y="26"
            width="218"
            height="206"
            rx="14"
            fill={caseColor}
            stroke={palette.ink}
            strokeWidth={2.5}
          />
          {errorSet.has('case') ? (
            <Rect
              x={88 + caseOx}
              y="22"
              width="226"
              height="214"
              rx="16"
              fill="none"
              stroke={ERROR_RING_COLOR}
              strokeWidth={3.5}
            />
          ) : activeStepCat === 'case' ? (
            <Rect
              x={88 + caseOx}
              y="22"
              width="226"
              height="214"
              rx="16"
              fill="none"
              stroke={STEP_RING_COLOR}
              strokeWidth={3}
              strokeDasharray="6 4"
            />
          ) : null}

          <Rect
            x={104 + caseOx}
            y="38"
            width="194"
            height="182"
            rx="10"
            fill={chamberInnerFill}
            stroke={palette.ink}
            strokeWidth={2}
          />

          {/* Motherboard plate */}
          <Rect
            x={118 + mbOx}
            y={48 + mbOy}
            width="138"
            height="122"
            rx="8"
            fill={installed.has('motherboard') ? palette.primarySoft : palette.trayBg}
            stroke={palette.ink}
            strokeWidth={2}
          />
          {errorSet.has('motherboard') ? (
            <Rect
              x={114 + mbOx}
              y={44 + mbOy}
              width="146"
              height="130"
              rx="10"
              fill="none"
              stroke={ERROR_RING_COLOR}
              strokeWidth={3.5}
            />
          ) : activeStepCat === 'motherboard' ? (
            <Rect
              x={114 + mbOx}
              y={44 + mbOy}
              width="146"
              height="130"
              rx="10"
              fill="none"
              stroke={STEP_RING_COLOR}
              strokeWidth={3}
              strokeDasharray="6 4"
            />
          ) : null}

          {/* CPU + Cooler */}
          <Rect
            x={132 + cpuOx}
            y={62 + cpuOy}
            width="62"
            height="52"
            rx="8"
            fill={
              installed.has('cooler')
                ? palette.skySoft
                : installed.has('cpu')
                ? palette.sun
                : palette.cardBg
            }
            stroke={palette.ink}
            strokeWidth={2}
          />
          {errorSet.has('cpu') || errorSet.has('cooler') ? (
            <Rect
              x={128 + cpuOx}
              y={58 + cpuOy}
              width="70"
              height="60"
              rx="10"
              fill="none"
              stroke={ERROR_RING_COLOR}
              strokeWidth={3.5}
            />
          ) : activeStepCat === 'cpu' || activeStepCat === 'cooler' ? (
            <Rect
              x={128 + cpuOx}
              y={58 + cpuOy}
              width="70"
              height="60"
              rx="10"
              fill="none"
              stroke={STEP_RING_COLOR}
              strokeWidth={3}
              strokeDasharray="6 4"
            />
          ) : null}
          <SvgText
            x={163 + cpuOx}
            y={92 + cpuOy}
            fontSize="10"
            fontWeight="bold"
            fill={!installed.has('cooler') && installed.has('cpu') ? CARTOON_PALETTE.ink : palette.ink}
            textAnchor="middle"
          >
            {installed.has('cooler')
              ? `🌀 散热 ${pro?.coolerDeg ?? 0}°`
              : installed.has('cpu')
              ? '🧠 CPU'
              : 'CPU位'}
          </SvgText>

          {/* RAM */}
          <Rect
            x={206 + ramOx}
            y={58 + ramOy}
            width="36"
            height="56"
            rx="6"
            fill={installed.has('ram') ? palette.sunSoft : palette.cardBg}
            stroke={palette.ink}
            strokeWidth={2}
          />
          {errorSet.has('ram') ? (
            <Rect
              x={202 + ramOx}
              y={54 + ramOy}
              width="44"
              height="64"
              rx="8"
              fill="none"
              stroke={ERROR_RING_COLOR}
              strokeWidth={3.5}
            />
          ) : activeStepCat === 'ram' ? (
            <Rect
              x={202 + ramOx}
              y={54 + ramOy}
              width="44"
              height="64"
              rx="8"
              fill="none"
              stroke={STEP_RING_COLOR}
              strokeWidth={3}
              strokeDasharray="6 4"
            />
          ) : null}
          <SvgText
            x={224 + ramOx}
            y={90 + ramOy}
            fontSize="9"
            fontWeight="bold"
            fill={palette.ink}
            textAnchor="middle"
          >
            {installed.has('ram') ? '内存✓' : '内存'}
          </SvgText>

          {/* M.2 Storage */}
          <Rect
            x={134 + ssdOx}
            y={122 + ssdOy}
            width="52"
            height="14"
            rx="4"
            fill={installed.has('storage') ? palette.primary : palette.cardBg}
            stroke={palette.ink}
            strokeWidth={1.5}
          />
          {errorSet.has('storage') ? (
            <Rect
              x={130 + ssdOx}
              y={118 + ssdOy}
              width="60"
              height="22"
              rx="6"
              fill="none"
              stroke={ERROR_RING_COLOR}
              strokeWidth={3}
            />
          ) : activeStepCat === 'storage' ? (
            <Rect
              x={130 + ssdOx}
              y={118 + ssdOy}
              width="60"
              height="22"
              rx="6"
              fill="none"
              stroke={STEP_RING_COLOR}
              strokeWidth={2.5}
              strokeDasharray="5 3"
            />
          ) : null}

          {/* GPU */}
          <Rect
            x={124 + gpuOx}
            y={142 + gpuOy}
            width="160"
            height="26"
            rx="7"
            fill={installed.has('gpu') ? palette.accent : palette.cardBg}
            stroke={palette.ink}
            strokeWidth={2}
          />
          {errorSet.has('gpu') ? (
            <Rect
              x={120 + gpuOx}
              y={138 + gpuOy}
              width="168"
              height="34"
              rx="9"
              fill="none"
              stroke={ERROR_RING_COLOR}
              strokeWidth={3.5}
            />
          ) : activeStepCat === 'gpu' ? (
            <Rect
              x={120 + gpuOx}
              y={138 + gpuOy}
              width="168"
              height="34"
              rx="9"
              fill="none"
              stroke={STEP_RING_COLOR}
              strokeWidth={3}
              strokeDasharray="6 4"
            />
          ) : null}
          <SvgText
            x={204 + gpuOx}
            y={159 + gpuOy}
            fontSize="10"
            fontWeight="bold"
            fill={installed.has('gpu') ? palette.white : palette.ink}
            textAnchor="middle"
          >
            {installed.has('gpu') ? '🎮 独立显卡已装' : '显卡槽'}
          </SvgText>

          {/* PSU Shroud */}
          <Rect
            x={114 + psuOx}
            y={178 + psuOy}
            width="174"
            height="32"
            rx="8"
            fill={installed.has('psu') ? palette.trayBg : palette.cardBg}
            stroke={palette.ink}
            strokeWidth={2}
          />
          {errorSet.has('psu') ? (
            <Rect
              x={110 + psuOx}
              y={174 + psuOy}
              width="182"
              height="40"
              rx="10"
              fill="none"
              stroke={ERROR_RING_COLOR}
              strokeWidth={3.5}
            />
          ) : activeStepCat === 'psu' ? (
            <Rect
              x={110 + psuOx}
              y={174 + psuOy}
              width="182"
              height="40"
              rx="10"
              fill="none"
              stroke={STEP_RING_COLOR}
              strokeWidth={3}
              strokeDasharray="6 4"
            />
          ) : null}
          <SvgText
            x={201 + psuOx}
            y={198 + psuOy}
            fontSize="10"
            fontWeight="bold"
            fill={palette.ink}
            textAnchor="middle"
          >
            {installed.has('psu') ? `⚡ 电源 (${pro?.psuDeg ?? 0}° 风道)` : '电源仓'}
          </SvgText>

          {/* Glass reflection streak & POST status dot */}
          <Line
            x1={116 + (exploded ? 14 : 0)}
            y1="54"
            x2={148 + (exploded ? 14 : 0)}
            y2="38"
            stroke={palette.white}
            strokeWidth={4}
            strokeLinecap="round"
            opacity={0.75}
          />
          <Circle
            cx={284 + caseOx}
            cy="52"
            r="6"
            fill={pro?.postBooted ? palette.primary : palette.sun}
            stroke={palette.ink}
            strokeWidth={2}
          />
          <SvgText
            x="46"
            y="48"
            fontSize="11"
            fontWeight="bold"
            fill={palette.ink}
            textAnchor="middle"
          >
            {caseLabel}
          </SvgText>

          {showLabels ? (
            <G>
              <SvgPillTag
                x={54}
                y={82}
                text="机箱"
                bg={errorSet.has('case') ? palette.dangerSoft : palette.cardBg}
                ink={palette.ink}
              />
              <SvgPillTag
                x={163 + cpuOx}
                y={46 + cpuOy}
                text="CPU/散热"
                bg={errorSet.has('cpu') || errorSet.has('cooler') ? palette.dangerSoft : palette.skySoft}
                ink={palette.ink}
              />
              <SvgPillTag
                x={278 + ramOx}
                y={74 + ramOy}
                text="内存"
                bg={errorSet.has('ram') ? palette.dangerSoft : palette.sunSoft}
                ink={palette.ink}
              />
              <SvgPillTag
                x={348}
                y={128 + ssdOy}
                text="M.2 硬盘"
                bg={errorSet.has('storage') ? palette.dangerSoft : palette.primarySoft}
                ink={palette.ink}
              />
              <SvgPillTag
                x={354}
                y={156 + gpuOy}
                text="独立显卡"
                bg={errorSet.has('gpu') ? palette.dangerSoft : palette.accentSoft}
                ink={palette.ink}
              />
              <SvgPillTag
                x={52}
                y={194 + psuOy}
                text="电源"
                bg={errorSet.has('psu') ? palette.dangerSoft : palette.trayBg}
                ink={palette.ink}
              />
            </G>
          ) : null}
        </Svg>

        {/* Tap case body to flip (>=44pt) */}
        <Pressable
          onPress={onCaseFlip}
          accessibilityRole="button"
          accessibilityLabel="点击机箱翻转到背面插线面"
          style={[
            styles.svgCornerAction,
            { backgroundColor: palette.sunSoft, borderColor: palette.ink, shadowColor: palette.ink },
          ]}
        >
          <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🔄 点击翻到背面</Text>
        </Pressable>
      </View>
    );
  }

  // Rear Wiring Face
  const mbWrongWarn = wiring.displayCableTarget === 'motherboard' && hasDiscreteGpu;
  return (
    <View style={styles.svgCanvasInner}>
      <Svg width="100%" height="100%" viewBox="0 0 420 260">
        <Rect x="0" y="0" width="420" height="260" fill={palette.paperBg} />
        <Polygon points="94,232 332,232 350,244 110,244" fill={shadowFill} />

        {/* Rear Case Chassis */}
        <Rect
          x="108"
          y="20"
          width="204"
          height="214"
          rx="14"
          fill={rearOuterFill}
          stroke={palette.ink}
          strokeWidth={2.5}
        />
        {errorSet.has('case') ? (
          <Rect
            x="104"
            y="16"
            width="212"
            height="222"
            rx="16"
            fill="none"
            stroke={ERROR_RING_COLOR}
            strokeWidth={3.5}
          />
        ) : null}
        <Rect
          x="120"
          y="30"
          width="180"
          height="194"
          rx="10"
          fill={rearInnerFill}
          stroke={palette.ink}
          strokeWidth={2}
        />

        {/* Rear Motherboard I/O */}
        <Rect
          x="132"
          y="40"
          width="54"
          height="78"
          rx="8"
          fill={
            mbWrongWarn
              ? palette.dangerSoft
              : wiring.displayCableTarget === 'motherboard'
              ? palette.primarySoft
              : palette.skySoft
          }
          stroke={palette.ink}
          strokeWidth={2.2}
        />
        {errorSet.has('motherboard') ? (
          <Rect
            x="128"
            y="36"
            width="62"
            height="86"
            rx="10"
            fill="none"
            stroke={ERROR_RING_COLOR}
            strokeWidth={3.5}
          />
        ) : null}
        <SvgText x="159" y="60" fontSize="10" fontWeight="bold" fill={palette.ink} textAnchor="middle">
          主板I/O
        </SvgText>
        <SvgText x="159" y="76" fontSize="9" fill={palette.mutedInk} textAnchor="middle">
          核显口
        </SvgText>
        {wiring.displayCableTarget === 'motherboard' ? (
          <Circle
            cx="159"
            cy="96"
            r="6"
            fill={mbWrongWarn ? palette.danger : palette.primary}
            stroke={palette.ink}
            strokeWidth={1.8}
          />
        ) : null}

        {/* Rear Exhaust Fan */}
        <Circle cx="242" cy="76" r="28" fill={palette.cardBg} stroke={palette.ink} strokeWidth={2} />
        <Circle cx="242" cy="76" r="10" fill={palette.trayBg} stroke={palette.ink} strokeWidth={1.8} />

        {/* Discrete GPU Rear Output */}
        <Rect
          x="132"
          y="128"
          width="156"
          height="30"
          rx="7"
          fill={wiring.displayCableTarget === 'gpu' ? palette.primarySoft : palette.sunSoft}
          stroke={palette.ink}
          strokeWidth={2.2}
        />
        {errorSet.has('gpu') ? (
          <Rect
            x="128"
            y="124"
            width="164"
            height="38"
            rx="9"
            fill="none"
            stroke={ERROR_RING_COLOR}
            strokeWidth={3.5}
          />
        ) : null}
        <SvgText x="210" y="147" fontSize="10" fontWeight="bold" fill={palette.ink} textAnchor="middle">
          {wiring.displayCableTarget === 'gpu' ? '🎮 显卡口 ✓ 已插显示线' : '🎮 独立显卡输出口 (DP/HDMI)'}
        </SvgText>

        {/* PSU Inlet & Rocker Switch */}
        <Rect
          x="132"
          y="168"
          width="156"
          height="46"
          rx="8"
          fill={palette.cardBg}
          stroke={palette.ink}
          strokeWidth={2.2}
        />
        {errorSet.has('psu') ? (
          <Rect
            x="128"
            y="164"
            width="164"
            height="54"
            rx="10"
            fill="none"
            stroke={ERROR_RING_COLOR}
            strokeWidth={3.5}
          />
        ) : null}
        <Rect
          x="144"
          y="177"
          width="58"
          height="28"
          rx="6"
          fill={wiring.psuCordPlugged ? palette.primarySoft : palette.trayBg}
          stroke={palette.ink}
          strokeWidth={2}
        />
        <SvgText x="173" y="195" fontSize="9" fontWeight="bold" fill={palette.ink} textAnchor="middle">
          {wiring.psuCordPlugged ? '🔌 AC已插' : 'AC插座'}
        </SvgText>

        <Rect
          x="216"
          y="177"
          width="58"
          height="28"
          rx="6"
          fill={wiring.psuSwitchOn ? palette.primary : palette.danger}
          stroke={palette.ink}
          strokeWidth={2}
        />
        <SvgText x="245" y="195" fontSize="10" fontWeight="bold" fill={palette.white} textAnchor="middle">
          {wiring.psuSwitchOn ? '开关 I' : '开关 O'}
        </SvgText>

        {/* Front panel jumper badge */}
        <Rect
          x="20"
          y="148"
          width="78"
          height="50"
          rx="10"
          fill={wiring.frontPanelPowerWired ? palette.primarySoft : palette.dangerSoft}
          stroke={palette.ink}
          strokeWidth={2}
        />
        <SvgText x="59" y="170" fontSize="9" fontWeight="bold" fill={palette.ink} textAnchor="middle">
          开机跳线
        </SvgText>
        <SvgText x="59" y="186" fontSize="10" fontWeight="bold" fill={palette.ink} textAnchor="middle">
          {wiring.frontPanelPowerWired ? '✓ 已接' : '✕ 未接'}
        </SvgText>

        {showLabels ? (
          <G>
            <SvgPillTag x={360} y={76} text="后置出风风扇" bg={palette.cardBg} ink={palette.ink} />
            <SvgPillTag x={360} y={143} text="独显接口区" bg={palette.sunSoft} ink={palette.ink} />
            <SvgPillTag x={360} y={191} text="电源开关 I/O" bg={palette.trayBg} ink={palette.ink} />
          </G>
        ) : null}
      </Svg>

      {/* Interactive >=44pt touch hotspots for rear wiring */}
      <View
        style={[
          styles.rearHotspotGrid,
          { backgroundColor: palette.trayBg, borderTopColor: palette.ink },
        ]}
      >
        <Pressable
          onPress={() => onHotspot('rear-mb-io', 'set-display-motherboard')}
          accessibilityRole="button"
          accessibilityLabel="主板后置 I/O 区"
          style={[
            styles.rearHotspotBtn,
            { backgroundColor: palette.cardBg, borderColor: palette.ink },
            wiring.displayCableTarget === 'motherboard'
              ? [styles.rearHotspotActive, { backgroundColor: palette.primarySoft }]
              : null,
          ]}
        >
          <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🖥️ 主板I/O</Text>
        </Pressable>
        <Pressable
          onPress={() => onHotspot('rear-gpu-port', 'set-display-gpu')}
          accessibilityRole="button"
          accessibilityLabel="独立显卡输出口"
          style={[
            styles.rearHotspotBtn,
            { backgroundColor: palette.cardBg, borderColor: palette.ink },
            wiring.displayCableTarget === 'gpu'
              ? [styles.rearHotspotActive, { backgroundColor: palette.primarySoft }]
              : null,
          ]}
        >
          <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🎮 独显口</Text>
        </Pressable>
        <Pressable
          onPress={() => onHotspot('rear-psu-inlet', 'toggle-psu-cord')}
          accessibilityRole="button"
          accessibilityLabel="电源 AC 三相插座"
          style={[
            styles.rearHotspotBtn,
            { backgroundColor: palette.cardBg, borderColor: palette.ink },
            wiring.psuCordPlugged
              ? [styles.rearHotspotActive, { backgroundColor: palette.primarySoft }]
              : null,
          ]}
        >
          <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🔌 AC电源线</Text>
        </Pressable>
        <Pressable
          onPress={() => onHotspot('rear-psu-switch', 'toggle-psu-switch')}
          accessibilityRole="button"
          accessibilityLabel="电源背面总开关"
          style={[
            styles.rearHotspotBtn,
            { backgroundColor: palette.cardBg, borderColor: palette.ink },
            wiring.psuSwitchOn
              ? [styles.rearHotspotActive, { backgroundColor: palette.primarySoft }]
              : null,
          ]}
        >
          <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>⏻ 开关(I/O)</Text>
        </Pressable>
        <Pressable
          onPress={() => onHotspot('rear-front-panel', 'toggle-front-panel-power')}
          accessibilityRole="button"
          accessibilityLabel="机箱开机跳线"
          style={[
            styles.rearHotspotBtn,
            { backgroundColor: palette.cardBg, borderColor: palette.ink },
            wiring.frontPanelPowerWired
              ? [styles.rearHotspotActive, { backgroundColor: palette.primarySoft }]
              : null,
          ]}
        >
          <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🔘 开机跳线</Text>
        </Pressable>
        <Pressable
          onPress={onCaseFlip}
          accessibilityRole="button"
          accessibilityLabel="翻回正面玻璃仓"
          style={[
            styles.rearHotspotBtn,
            { backgroundColor: palette.sunSoft, borderColor: palette.ink },
          ]}
        >
          <Text style={[styles.svgHotspotBtnText, { color: palette.ink }]}>🔄 翻回正面</Text>
        </Pressable>
      </View>
    </View>
  );
}

function SvgCartoonStage({
  snapshot,
  flipState,
  height,
  palette,
  isDark,
  onCaseFlip,
  onHotspot,
}: SvgStageProps) {
  const isRear = flipState.targetFace === 'rear' || flipState.face === 'rear';
  return (
    <View style={[styles.svgContainer, { minHeight: height, backgroundColor: palette.paperBg }]}>
      {snapshot.mode === 'course' ? (
        <CourseSvgIllustration
          snapshot={snapshot}
          isRear={isRear}
          palette={palette}
          isDark={isDark}
          onCaseFlip={onCaseFlip}
          onHotspot={onHotspot}
        />
      ) : (
        <ProSvgIllustration
          snapshot={snapshot}
          isRear={isRear}
          palette={palette}
          isDark={isDark}
          onCaseFlip={onCaseFlip}
          onHotspot={onHotspot}
        />
      )}
    </View>
  );
}

export function Cartoon3DStage({
  snapshot,
  flipState,
  onFlipToggle,
  onHotspotPress,
  height = 330,
  themeMode,
  showLabels,
  exploded,
  explodedStep,
  highlightedErrors,
  soundEnabled,
  beepTrigger,
  stageProgress,
  onLightbulbHint,
}: Cartoon3DStageProps) {
  const isWeb = Platform.OS === 'web';
  const [preferSvg, setPreferSvg] = useState<boolean>(false);
  const [webViewFailed, setWebViewFailed] = useState<boolean>(false);
  const webViewRef = useRef<WebView | null>(null);
  const iframeRef = useRef<WebIframeHandle | null>(null);

  const effectiveThemeMode: ThemeMode = themeMode ?? snapshot.themeMode ?? 'light';
  const effectiveSoundEnabled = soundEnabled ?? snapshot.soundEnabled ?? true;
  const effectiveShowLabels = showLabels ?? snapshot.showLabels;
  const effectiveExploded = exploded ?? snapshot.exploded;
  const effectiveExplodedStep = explodedStep ?? snapshot.explodedStep;
  const effectiveHighlightedErrors = highlightedErrors ?? snapshot.highlightedErrors;
  const effectiveBeepEvent = beepTrigger ?? snapshot.beepEvent;

  const palette = getCartoonPalette(effectiveThemeMode);
  const isDark = effectiveThemeMode === 'dark';

  const effectiveSnapshot = useMemo<ToonSceneSnapshot>(
    () => ({
      ...snapshot,
      themeMode: effectiveThemeMode,
      showLabels: effectiveShowLabels,
      exploded: effectiveExploded,
      explodedStep: effectiveExplodedStep,
      soundEnabled: effectiveSoundEnabled,
      highlightedErrors: effectiveHighlightedErrors,
      beepEvent: effectiveBeepEvent,
    }),
    [
      snapshot,
      effectiveThemeMode,
      effectiveShowLabels,
      effectiveExploded,
      effectiveExplodedStep,
      effectiveSoundEnabled,
      effectiveHighlightedErrors,
      effectiveBeepEvent,
    ]
  );

  const initialSnapshotRef = useRef<ToonSceneSnapshot>(effectiveSnapshot);
  const latestStateRef = useRef({ snapshot: effectiveSnapshot, flipState });
  latestStateRef.current = { snapshot: effectiveSnapshot, flipState };

  const initialHtml = useMemo(
    () => buildToonSceneHtml(initialSnapshotRef.current),
    []
  );

  const activeFace = flipState.targetFace;
  const isRear = activeFace === 'rear';
  const showSvgStage = preferSvg || webViewFailed;

  const lastSvgBeepSeqRef = useRef<number | null>(
    typeof effectiveBeepEvent?.seq === 'number' ? effectiveBeepEvent.seq : null
  );
  const svgAudioCtxRef = useRef<WebAudioContextLike | null>(null);

  useEffect(() => {
    if (!effectiveBeepEvent || typeof effectiveBeepEvent.seq !== 'number') {
      return;
    }
    if (effectiveBeepEvent.seq === lastSvgBeepSeqRef.current) {
      return;
    }
    lastSvgBeepSeqRef.current = effectiveBeepEvent.seq;
    if (isWeb && showSvgStage && effectiveSoundEnabled) {
      playWebSvgBeep(effectiveBeepEvent.kind, svgAudioCtxRef);
    }
  }, [effectiveBeepEvent, isWeb, showSvgStage, effectiveSoundEnabled]);

  function postStateToIframe() {
    try {
      iframeRef.current?.contentWindow?.postMessage?.(
        JSON.stringify(latestStateRef.current),
        '*'
      );
    } catch {
      // Ignore transient iframe readiness errors
    }
  }

  useEffect(() => {
    if (showSvgStage) return;
    if (isWeb) {
      postStateToIframe();
      return;
    }
    if (!webViewRef.current) return;
    const payload = escapeJsonForInlineJs({ snapshot: effectiveSnapshot, flipState });
    const script = `
      (function () {
        try {
          if (typeof window.__PC_COACH_UPDATE__ === 'function') {
            window.__PC_COACH_UPDATE__(${payload});
          } else {
            window.dispatchEvent(new CustomEvent('pc-coach-update', { detail: ${payload} }));
          }
        } catch (e) {}
      })();
      true;
    `;
    webViewRef.current.injectJavaScript(script);
  }, [effectiveSnapshot, flipState, showSvgStage, isWeb]);

  function handleFlipPress() {
    triggerSelectionHaptic();
    onFlipToggle();
  }

  function handleHotspot(id: CaseHotspotId, actionType: string) {
    triggerSelectionHaptic();
    if (id === 'case-body') {
      onFlipToggle();
      return;
    }
    onHotspotPress(id, actionType);
  }

  function handleRawMessageData(rawData: unknown) {
    try {
      const parsed: unknown = typeof rawData === 'string' ? JSON.parse(rawData) : rawData;
      if (!parsed || typeof parsed !== 'object') return;
      const msg = parsed as { type?: unknown; id?: unknown; actionType?: unknown };

      if (msg.type === 'flip' || msg.type === 'case-flip' || msg.type === 'toggle-flip') {
        handleFlipPress();
        return;
      }

      if (msg.type === 'hotspot' && isAllowedHotspotId(msg.id)) {
        if (msg.id === 'case-body') {
          handleFlipPress();
          return;
        }
        const safeAction =
          typeof msg.actionType === 'string' && msg.actionType.length > 0
            ? msg.actionType
            : DEFAULT_ACTION_BY_HOTSPOT[msg.id];
        handleHotspot(msg.id, safeAction);
      }
    } catch {
      // Ignore malformed WebView/iframe messages safely
    }
  }

  const rawMsgHandlerRef = useRef(handleRawMessageData);
  rawMsgHandlerRef.current = handleRawMessageData;

  useEffect(() => {
    if (!isWeb) return;
    const win = globalThis as unknown as {
      addEventListener?: (
        type: string,
        listener: (ev: { data?: unknown; source?: unknown }) => void
      ) => void;
      removeEventListener?: (
        type: string,
        listener: (ev: { data?: unknown; source?: unknown }) => void
      ) => void;
    };
    if (typeof win.addEventListener !== 'function') return;

    const listener = (ev: { data?: unknown; source?: unknown }) => {
      const cw = iframeRef.current?.contentWindow;
      if (cw && ev.source && ev.source !== cw) {
        return;
      }
      rawMsgHandlerRef.current(ev.data);
    };

    win.addEventListener('message', listener);
    return () => {
      win.removeEventListener?.('message', listener);
    };
  }, [isWeb]);

  function handleWebViewMessage(event: WebViewMessageEvent) {
    handleRawMessageData(event.nativeEvent.data);
  }

  const hotspots = visibleCaseHotspots(
    activeFace,
    effectiveSnapshot.mode,
    effectiveSnapshot.course?.connectScene
  );
  const showRearHotspots =
    isRear && (effectiveSnapshot.mode === 'pro' || effectiveSnapshot.lesson === 'connect');

  const progressTotal = Math.max(1, stageProgress?.total ?? 1);
  const progressCurrent = Math.max(0, Math.min(stageProgress?.current ?? 0, progressTotal));
  const progressPct = Math.round((progressCurrent / progressTotal) * 100);

  return (
    <View
      style={[
        styles.wrapper,
        {
          backgroundColor: palette.cardBg,
          borderColor: palette.ink,
          shadowColor: palette.ink,
        },
      ]}
    >
      {/* Top HUD Bar */}
      <View style={styles.hudRow}>
        <View
          style={[
            styles.faceBadge,
            isRear
              ? [styles.faceBadgeRear, { backgroundColor: palette.accentSoft }]
              : [styles.faceBadgeFront, { backgroundColor: palette.skySoft }],
            { borderColor: palette.ink },
          ]}
        >
          <Text style={[styles.faceBadgeText, { color: palette.ink }]}>
            {isRear ? '🔌 背面插线面' : '🪟 正面玻璃仓'}
          </Text>
        </View>

        <View style={styles.hudButtons}>
          <Pressable
            onPress={() => {
              triggerSelectionHaptic();
              setPreferSvg((prev) => !prev);
            }}
            accessibilityRole="button"
            accessibilityLabel="切换矢量卡通或3D视图"
            style={({ pressed }) => [
              styles.hudBtn,
              styles.modeBtn,
              {
                backgroundColor: palette.sunSoft,
                borderColor: palette.ink,
                shadowColor: palette.ink,
              },
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={[styles.hudBtnText, { color: palette.ink }]}>
              {showSvgStage ? '🧊 切回 3D 视图' : '🎨 矢量卡通 / 3D 视图'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Main Viewport */}
      <View
        style={[
          styles.viewportFrame,
          {
            minHeight: height,
            borderColor: palette.ink,
            backgroundColor: palette.paperBg,
          },
        ]}
      >
        {showSvgStage ? (
          <SvgCartoonStage
            snapshot={effectiveSnapshot}
            flipState={flipState}
            height={height}
            palette={palette}
            isDark={isDark}
            onCaseFlip={handleFlipPress}
            onHotspot={handleHotspot}
          />
        ) : isWeb ? (
          createElement('iframe', {
            ref: iframeRef,
            srcDoc: initialHtml,
            title: '装机小机灵 3渲2 舞台',
            onLoad: postStateToIframe,
            style: {
              width: '100%',
              height,
              border: 'none',
              display: 'block',
              backgroundColor: palette.paperBg,
            },
          })
        ) : (
          <WebView
            ref={webViewRef}
            source={{ html: initialHtml }}
            originWhitelist={['*']}
            style={[styles.webView, { height, backgroundColor: palette.paperBg }]}
            javaScriptEnabled
            domStorageEnabled
            scrollEnabled={false}
            bounces={false}
            onMessage={handleWebViewMessage}
            onError={() => setWebViewFailed(true)}
            onHttpError={() => setWebViewFailed(true)}
            onRenderProcessGone={() => setWebViewFailed(true)}
          />
        )}
      </View>

      {/* Stage-Bottom Progress Bar + Lightbulb Hint Strip (12-02 图 1) */}
      {stageProgress || onLightbulbHint ? (
        <View
          style={[
            styles.progressHintStrip,
            {
              backgroundColor: palette.trayBg,
              borderColor: palette.ink,
            },
          ]}
        >
          {stageProgress ? (
            <View style={styles.progressBarCol}>
              <View style={styles.progressLabelRow}>
                <Text style={[styles.progressLabelText, { color: palette.ink }]} numberOfLines={1}>
                  {stageProgress.label}
                </Text>
                <Text style={[styles.progressCountText, { color: palette.mutedInk }]}>
                  {stageProgress.current}/{stageProgress.total}
                </Text>
              </View>
              <View
                style={[
                  styles.progressTrack,
                  { backgroundColor: palette.cardBg, borderColor: palette.ink },
                ]}
              >
                <View
                  style={[
                    styles.progressFill,
                    {
                      width: `${progressPct}%`,
                      backgroundColor: progressPct >= 100 ? palette.primary : palette.accent,
                    },
                  ]}
                />
              </View>
            </View>
          ) : null}

          {onLightbulbHint ? (
            <Pressable
              onPress={() => {
                triggerSelectionHaptic();
                onLightbulbHint();
              }}
              accessibilityRole="button"
              accessibilityLabel="查看小灯泡提示"
              style={({ pressed }) => [
                styles.lightbulbBtn,
                {
                  backgroundColor: palette.sunSoft,
                  borderColor: palette.ink,
                  shadowColor: palette.ink,
                },
                pressed ? styles.btnPressed : null,
              ]}
            >
              <Text style={[styles.lightbulbBtnText, { color: palette.ink }]}>💡 提示</Text>
            </Pressable>
          ) : null}
        </View>
      ) : null}

      {/* Bottom Accessible Flip + Rear Hotspot Bar (>=44pt) */}
      <View style={styles.bottomHud}>
        <Pressable
          onPress={handleFlipPress}
          accessibilityRole="button"
          accessibilityLabel="点击机箱翻转（正面与背面插线面切换）"
          style={({ pressed }) => [
            styles.flipBtn,
            {
              backgroundColor: palette.accentSoft,
              borderColor: palette.ink,
              shadowColor: palette.ink,
            },
            pressed ? styles.btnPressed : null,
          ]}
        >
          <Text style={[styles.flipBtnText, { color: palette.ink }]}>
            🔄 点击机箱翻转（正面 ⇄ 背面插线面）
          </Text>
        </Pressable>

        {showRearHotspots ? (
          showSvgStage ? (
            <Text style={[styles.svgRearHintText, { color: palette.mutedInk }]}>
              👆 直接点击上方矢量背面按钮完成插线与开关操作
            </Text>
          ) : (
            <View style={styles.quickHotspotsRow}>
              {hotspots
                .filter((h) => h.id !== 'case-body')
                .map((hotspot) => (
                  <Pressable
                    key={hotspot.id}
                    onPress={() => handleHotspot(hotspot.id, hotspot.actionType)}
                    accessibilityRole="button"
                    accessibilityLabel={hotspot.label}
                    style={({ pressed }) => [
                      styles.hotspotChip,
                      {
                        backgroundColor: palette.trayBg,
                        borderColor: palette.ink,
                      },
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={[styles.hotspotChipText, { color: palette.ink }]}>
                      {hotspot.label}
                    </Text>
                  </Pressable>
                ))}
            </View>
          )
        ) : null}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    backgroundColor: CARTOON_PALETTE.cardBg,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.lg,
    padding: CARTOON_SPACING.sm,
    gap: CARTOON_SPACING.sm,
    ...CARTOON_HARD_SHADOW,
  },
  hudRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 8,
  },
  faceBadge: {
    minHeight: MIN_TAP_TARGET - 8,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: CARTOON_RADIUS.pill,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    justifyContent: 'center',
  },
  faceBadgeFront: {
    backgroundColor: CARTOON_PALETTE.skySoft,
  },
  faceBadgeRear: {
    backgroundColor: CARTOON_PALETTE.accentSoft,
  },
  faceBadgeText: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  hudButtons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  hudBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  modeBtn: {
    backgroundColor: CARTOON_PALETTE.sunSoft,
  },
  hudBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  viewportFrame: {
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.paperBg,
    overflow: 'hidden',
  },
  webView: {
    width: '100%',
    backgroundColor: CARTOON_PALETTE.paperBg,
  },
  svgContainer: {
    width: '100%',
    backgroundColor: CARTOON_PALETTE.paperBg,
    justifyContent: 'space-between',
  },
  svgCanvasInner: {
    width: '100%',
    minHeight: 250,
    position: 'relative',
  },
  svgCornerAction: {
    position: 'absolute',
    right: 10,
    top: 10,
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.sunSoft,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  rearHotspotGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    padding: CARTOON_SPACING.xs,
    backgroundColor: CARTOON_PALETTE.trayBg,
    borderTopWidth: 2,
    borderTopColor: CARTOON_PALETTE.ink,
  },
  rearHotspotBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.sm,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.cardBg,
    justifyContent: 'center',
    alignItems: 'center',
  },
  rearHotspotActive: {
    backgroundColor: CARTOON_PALETTE.primarySoft,
  },
  svgHotspotBtnText: {
    fontSize: 13,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  progressHintStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.trayBg,
  },
  progressBarCol: {
    flex: 1,
    gap: 4,
  },
  progressLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  progressLabelText: {
    flex: 1,
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  progressCountText: {
    fontSize: CARTOON_TYPOGRAPHY.badge,
    fontWeight: '800',
    color: CARTOON_PALETTE.mutedInk,
  },
  progressTrack: {
    height: 12,
    borderRadius: CARTOON_RADIUS.pill,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.cardBg,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: CARTOON_RADIUS.pill,
    backgroundColor: CARTOON_PALETTE.accent,
  },
  lightbulbBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.sunSoft,
    justifyContent: 'center',
    alignItems: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  lightbulbBtnText: {
    fontSize: 13,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  bottomHud: {
    gap: 8,
  },
  flipBtn: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: CARTOON_RADIUS.md,
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.accentSoft,
    alignItems: 'center',
    justifyContent: 'center',
    ...CARTOON_HARD_SHADOW_SM,
  },
  flipBtnText: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    fontWeight: '900',
    color: CARTOON_PALETTE.ink,
  },
  quickHotspotsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  hotspotChip: {
    minHeight: MIN_TAP_TARGET,
    minWidth: MIN_TAP_TARGET,
    paddingHorizontal: 10,
    paddingVertical: 8,
    borderRadius: CARTOON_RADIUS.sm,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    backgroundColor: CARTOON_PALETTE.trayBg,
    justifyContent: 'center',
  },
  hotspotChipText: {
    fontSize: 12,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
  svgRearHintText: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
    textAlign: 'center',
  },
  btnPressed: {
    transform: [{ translateY: 2 }],
  },
});
