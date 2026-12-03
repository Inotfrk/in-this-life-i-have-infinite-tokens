import * as Haptics from 'expo-haptics';
import { createElement, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import Svg, { Circle, G, Line, Path, Polygon, Rect, Text as SvgText } from 'react-native-svg';
import { WebView, type WebViewMessageEvent } from 'react-native-webview';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW,
  CARTOON_HARD_SHADOW_SM,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
  MIN_TAP_TARGET,
} from '../theme/cartoonTokens.ts';
import {
  visibleCaseHotspots,
  type CaseFlipState,
  type CaseHotspotId,
} from '../three/caseFlip.ts';
import {
  buildToonSceneHtml,
  type ToonSceneSnapshot,
} from '../three/toonSceneHtml.ts';

export interface Cartoon3DStageProps {
  snapshot: ToonSceneSnapshot;
  flipState: CaseFlipState;
  onFlipToggle: () => void;
  onHotspotPress: (id: CaseHotspotId, actionType: string) => void;
  height?: number;
}

interface WebIframeHandle {
  contentWindow?: {
    postMessage?: (message: unknown, targetOrigin: string) => void;
  } | null;
}

const ALLOWED_HOTSPOT_IDS: ReadonlySet<CaseHotspotId> = new Set<CaseHotspotId>([
  'case-body',
  'rear-mb-io',
  'rear-gpu-port',
  'rear-psu-inlet',
  'rear-psu-switch',
  'rear-front-panel',
]);

const DEFAULT_ACTION_BY_HOTSPOT: Record<CaseHotspotId, string> = {
  'case-body': 'toggle-flip',
  'rear-mb-io': 'set-display-motherboard',
  'rear-gpu-port': 'set-display-gpu',
  'rear-psu-inlet': 'toggle-psu-cord',
  'rear-psu-switch': 'toggle-psu-switch',
  'rear-front-panel': 'toggle-front-panel-power',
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

function escapeJsonForInlineJs(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

interface SvgStageProps {
  snapshot: ToonSceneSnapshot;
  flipState: CaseFlipState;
  height: number;
  onCaseFlip: () => void;
  onHotspot: (id: CaseHotspotId, actionType: string) => void;
}

function CourseSvgIllustration({
  snapshot,
  isRear,
  onCaseFlip,
}: {
  snapshot: ToonSceneSnapshot;
  isRear: boolean;
  onCaseFlip: () => void;
}) {
  const course = snapshot.course;
  const lesson = snapshot.lesson ?? 'intro';
  const placed = new Set(course?.placedDesk ?? []);
  const labelled = new Set(course?.labelledDesk ?? []);
  const built = new Set(course?.buildInstalled ?? []);
  const links = course?.connectLinks ?? [];
  const sourceDevice = course?.connectScene === 'console' ? 'console' : 'pc';
  const hasMonitorLink = links.some(
    (l) =>
      (l.to === 'monitor' || l.from === 'monitor') &&
      (l.from === sourceDevice || l.to === sourceDevice)
  );

  if (isRear) {
    const hasGpuLink = hasMonitorLink;
    return (
      <View style={styles.svgCanvasInner}>
        <Svg width="100%" height="100%" viewBox="0 0 420 260">
          {/* Paper backdrop & shadow */}
          <Rect x="0" y="0" width="420" height="260" fill={CARTOON_PALETTE.paperBg} />
          <Rect x="20" y="218" width="380" height="24" rx="10" fill={CARTOON_PALETTE.trayBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2.5} />

          {/* Rear PC Host */}
          <Rect x="54" y="34" width="132" height="186" rx="14" fill="#E3DAC6" stroke={CARTOON_PALETTE.ink} strokeWidth={2.5} />
          <Rect x="62" y="42" width="116" height="170" rx="10" fill="#F2ECE0" stroke={CARTOON_PALETTE.ink} strokeWidth={2} />

          {/* Motherboard I/O */}
          <Rect x="74" y="54" width="42" height="62" rx="6" fill={CARTOON_PALETTE.skySoft} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
          <SvgText x="95" y="72" fontSize="10" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">主板</SvgText>
          <SvgText x="95" y="86" fontSize="9" fill={CARTOON_PALETTE.mutedInk} textAnchor="middle">I/O区</SvgText>
          <Rect x="82" y="96" width="26" height="10" rx="3" fill={CARTOON_PALETTE.sky} stroke={CARTOON_PALETTE.ink} strokeWidth={1.5} />

          {/* Discrete GPU HDMI/DP */}
          <Rect x="74" y="128" width="92" height="28" rx="6" fill={hasGpuLink ? CARTOON_PALETTE.primarySoft : CARTOON_PALETTE.sunSoft} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
          <SvgText x="120" y="146" fontSize="10" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">显卡视频口 (HDMI/DP)</SvgText>

          {/* PSU Rear */}
          <Rect x="74" y="168" width="92" height="36" rx="6" fill={CARTOON_PALETTE.trayBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
          <SvgText x="120" y="190" fontSize="10" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">电源 AC + 总开关</SvgText>

          {/* Monitor Rear Ports */}
          <Rect x="248" y="54" width="128" height="104" rx="14" fill={CARTOON_PALETTE.cardBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2.5} />
          <Rect x="298" y="158" width="28" height="40" fill={CARTOON_PALETTE.trayBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
          <Rect x="276" y="196" width="72" height="16" rx="8" fill={CARTOON_PALETTE.cardBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
          <SvgText x="312" y="84" fontSize="11" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">显示器背面</SvgText>
          <Rect x="266" y="102" width="40" height="22" rx="5" fill={CARTOON_PALETTE.primarySoft} stroke={CARTOON_PALETTE.ink} strokeWidth={1.8} />
          <SvgText x="286" y="117" fontSize="9" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">HDMI</SvgText>
          <Rect x="318" y="102" width="40" height="22" rx="5" fill={CARTOON_PALETTE.skySoft} stroke={CARTOON_PALETTE.ink} strokeWidth={1.8} />
          <SvgText x="338" y="117" fontSize="9" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">DP</SvgText>

          {/* Connection Cable */}
          {hasGpuLink ? (
            <Path
              d="M166 142 C208 142, 224 114, 266 114"
              fill="none"
              stroke={CARTOON_PALETTE.primary}
              strokeWidth={5}
              strokeLinecap="round"
            />
          ) : (
            <Path
              d="M166 142 C208 142, 224 114, 266 114"
              fill="none"
              stroke={CARTOON_PALETTE.mutedInk}
              strokeWidth={2.5}
              strokeDasharray="6 6"
            />
          )}
        </Svg>

        <Pressable
          onPress={onCaseFlip}
          accessibilityRole="button"
          accessibilityLabel="翻转回机箱正面"
          style={styles.svgCornerAction}
        >
          <Text style={styles.svgHotspotBtnText}>🔄 翻回正面</Text>
        </Pressable>
      </View>
    );
  }

  return (
    <View style={styles.svgCanvasInner}>
      <Svg width="100%" height="100%" viewBox="0 0 420 260">
        <Rect x="0" y="0" width="420" height="260" fill={CARTOON_PALETTE.paperBg} />

        {/* Desk surface */}
        <Rect x="18" y="206" width="384" height="30" rx="12" fill={CARTOON_PALETTE.trayBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2.5} />

        {lesson === 'intro' ? (
          <G>
            {/* Monitor */}
            <Rect
              x="128"
              y="36"
              width="148"
              height="96"
              rx="12"
              fill={placed.has('monitor') ? CARTOON_PALETTE.skySoft : CARTOON_PALETTE.cardBg}
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.5}
              strokeDasharray={placed.has('monitor') ? undefined : '6 4'}
            />
            <Rect x="190" y="132" width="24" height="26" fill={CARTOON_PALETTE.trayBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
            <Rect x="166" y="156" width="72" height="12" rx="6" fill={CARTOON_PALETTE.cardBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
            <SvgText x="202" y="88" fontSize="13" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
              {placed.has('monitor') ? (labelled.has('monitor') ? '🖥️ 显示器 ✓' : '🖥️ 已放显示器') : '显示器槽位'}
            </SvgText>

            {/* Host PC */}
            <Rect
              x="294"
              y="46"
              width="84"
              height="154"
              rx="14"
              fill={placed.has('host') ? CARTOON_PALETTE.primarySoft : CARTOON_PALETTE.cardBg}
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.5}
              strokeDasharray={placed.has('host') ? undefined : '6 4'}
            />
            <Circle cx="336" cy="74" r="14" fill={placed.has('host') ? CARTOON_PALETTE.accent : CARTOON_PALETTE.trayBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
            <SvgText x="336" y="128" fontSize="12" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
              {placed.has('host') ? (labelled.has('host') ? '🖳 主机 ✓' : '🖳 主机') : '主机槽位'}
            </SvgText>

            {/* Keyboard & Mouse */}
            <Rect
              x="44"
              y="174"
              width="146"
              height="26"
              rx="8"
              fill={placed.has('keyboard') ? CARTOON_PALETTE.sunSoft : CARTOON_PALETTE.cardBg}
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.2}
              strokeDasharray={placed.has('keyboard') ? undefined : '5 4'}
            />
            <SvgText x="117" y="191" fontSize="11" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
              {placed.has('keyboard') ? '⌨️ 键盘' : '键盘槽位'}
            </SvgText>

            <Rect
              x="206"
              y="174"
              width="66"
              height="26"
              rx="12"
              fill={placed.has('mouse') ? CARTOON_PALETTE.accentSoft : CARTOON_PALETTE.cardBg}
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.2}
              strokeDasharray={placed.has('mouse') ? undefined : '5 4'}
            />
            <SvgText x="239" y="191" fontSize="11" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
              {placed.has('mouse') ? '🖱️ 鼠标' : '鼠标'}
            </SvgText>
          </G>
        ) : null}

        {lesson === 'connect' ? (
          <G>
            {/* Source device (PC or Console) */}
            <Rect
              x="42"
              y="58"
              width="110"
              height="142"
              rx="14"
              fill={course?.connectScene === 'console' ? CARTOON_PALETTE.accentSoft : CARTOON_PALETTE.primarySoft}
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.5}
            />
            <SvgText x="97" y="96" fontSize="13" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
              {course?.connectScene === 'console' ? '🎮 游戏机' : '🖳 台式主机'}
            </SvgText>
            <SvgText x="97" y="120" fontSize="10" fill={CARTOON_PALETTE.mutedInk} textAnchor="middle">
              {course?.connectScene === 'console' ? '仅 HDMI 接口' : 'HDMI + DP 接口'}
            </SvgText>

            {/* Monitor */}
            <Rect x="242" y="42" width="136" height="98" rx="12" fill={CARTOON_PALETTE.skySoft} stroke={CARTOON_PALETTE.ink} strokeWidth={2.5} />
            <Rect x="298" y="140" width="24" height="32" fill={CARTOON_PALETTE.trayBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
            <Rect x="274" y="172" width="72" height="14" rx="7" fill={CARTOON_PALETTE.cardBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
            <SvgText x="310" y="94" fontSize="13" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
              {hasMonitorLink ? '🖥️ 已收到画面！' : '🖥️ 等待信号线'}
            </SvgText>

            {/* Animated-feel cable */}
            <Path
              d="M152 132 C196 132, 200 100, 242 100"
              fill="none"
              stroke={hasMonitorLink ? CARTOON_PALETTE.primary : CARTOON_PALETTE.mutedInk}
              strokeWidth={hasMonitorLink ? 5 : 2.5}
              strokeDasharray={hasMonitorLink ? undefined : '6 5'}
              strokeLinecap="round"
            />
          </G>
        ) : null}

        {lesson === 'care' ? (
          <G>
            {/* Monitor with 3 wipe zones */}
            <Rect x="98" y="28" width="224" height="142" rx="14" fill={CARTOON_PALETTE.cardBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2.5} />
            {(['top', 'mid', 'bottom'] as const).map((zone, idx) => {
              const status = course?.careZones?.[zone] ?? 'dirty';
              const fill =
                status === 'clean'
                  ? CARTOON_PALETTE.primarySoft
                  : status === 'hazard'
                  ? CARTOON_PALETTE.dangerSoft
                  : status === 'water'
                  ? CARTOON_PALETTE.skySoft
                  : status === 'mark'
                  ? CARTOON_PALETTE.accentSoft
                  : CARTOON_PALETTE.trayBg;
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
              return (
                <G key={zone}>
                  <Rect
                    x="114"
                    y={40 + idx * 40}
                    width="192"
                    height="34"
                    rx="8"
                    fill={fill}
                    stroke={CARTOON_PALETTE.ink}
                    strokeWidth={2}
                  />
                  <SvgText x="210" y={62 + idx * 40} fontSize="12" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
                    {label}
                  </SvgText>
                </G>
              );
            })}
            <Rect x="196" y="170" width="28" height="24" fill={CARTOON_PALETTE.trayBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
            <Rect x="166" y="194" width="88" height="12" rx="6" fill={CARTOON_PALETTE.cardBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
            <Circle
              cx="306"
              cy="160"
              r="5"
              fill={course?.carePowered ? CARTOON_PALETTE.danger : CARTOON_PALETTE.primary}
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={1.8}
            />
            <SvgText x="62" y="112" fontSize="11" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
              {course?.carePlugged ? '🔌 已插电' : '🔌 已拔插头'}
            </SvgText>
          </G>
        ) : null}

        {lesson === 'build' ? (
          <G>
            {/* Open Motherboard */}
            <Rect x="84" y="24" width="252" height="176" rx="16" fill={CARTOON_PALETTE.primarySoft} stroke={CARTOON_PALETTE.ink} strokeWidth={2.5} />
            <SvgText x="210" y="46" fontSize="12" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
              🧩 教学主板 (仅示意)
            </SvgText>

            {/* CPU Socket */}
            <Rect
              x="114"
              y="60"
              width="92"
              height="64"
              rx="10"
              fill={built.has('cpu') ? CARTOON_PALETTE.sun : CARTOON_PALETTE.cardBg}
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.2}
              strokeDasharray={built.has('cpu') ? undefined : '5 4'}
            />
            <SvgText x="160" y="96" fontSize="12" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
              {built.has('cpu') ? '🧠 CPU ✓' : 'CPU 插槽'}
            </SvgText>

            {/* RAM Slot */}
            <Rect
              x="234"
              y="56"
              width="72"
              height="74"
              rx="10"
              fill={built.has('ram') ? CARTOON_PALETTE.skySoft : CARTOON_PALETTE.cardBg}
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.2}
              strokeDasharray={built.has('ram') ? undefined : '5 4'}
            />
            <SvgText x="270" y="96" fontSize="12" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
              {built.has('ram') ? '⚡ 内存 ✓' : '内存槽'}
            </SvgText>

            {/* GPU PCIe Slot */}
            <Rect
              x="114"
              y="142"
              width="192"
              height="40"
              rx="10"
              fill={built.has('gpu') ? CARTOON_PALETTE.accentSoft : CARTOON_PALETTE.cardBg}
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.2}
              strokeDasharray={built.has('gpu') ? undefined : '5 4'}
            />
            <SvgText x="210" y="166" fontSize="12" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
              {built.has('gpu') ? '🎮 显卡 ✓' : '显卡 PCIe 插槽'}
            </SvgText>
          </G>
        ) : null}
      </Svg>

      {lesson === 'connect' ? (
        <Pressable
          onPress={onCaseFlip}
          accessibilityRole="button"
          accessibilityLabel="翻转查看主机背面接口"
          style={styles.svgCornerAction}
        >
          <Text style={styles.svgHotspotBtnText}>🔄 查看背面接口</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

function ProSvgIllustration({
  snapshot,
  isRear,
  onCaseFlip,
  onHotspot,
}: {
  snapshot: ToonSceneSnapshot;
  isRear: boolean;
  onCaseFlip: () => void;
  onHotspot: (id: CaseHotspotId, actionType: string) => void;
}) {
  const pro = snapshot.pro;
  const installed = new Set(pro?.installedCategories ?? []);
  const caseColor = pro?.caseProfile?.colorHex ?? '#F4EFE4';
  const caseLabel = pro?.caseProfile?.formFactor ?? 'ATX';
  const wiring = pro?.wiring ?? {
    psuCordPlugged: false,
    psuSwitchOn: false,
    displayCableTarget: 'none' as const,
    frontPanelPowerWired: false,
  };
  const hasDiscreteGpu = Boolean(pro?.hasDiscreteGpu || installed.has('gpu'));

  if (!isRear) {
    return (
      <View style={styles.svgCanvasInner}>
        <Svg width="100%" height="100%" viewBox="0 0 420 260">
          <Rect x="0" y="0" width="420" height="260" fill={CARTOON_PALETTE.paperBg} />
          {/* 3D-style ground shadow */}
          <Polygon points="94,232 332,232 350,244 110,244" fill="#DDD3BE" />

          {/* Side depth bevel (2.5D 3渲2 silhouette) */}
          <Polygon
            points="92,26 116,14 334,14 310,26"
            fill="#E3DAC6"
            stroke={CARTOON_PALETTE.ink}
            strokeWidth={2.5}
          />
          <Polygon
            points="310,26 334,14 334,218 310,232"
            fill="#CFC4AE"
            stroke={CARTOON_PALETTE.ink}
            strokeWidth={2.5}
          />

          {/* Case main front-side tempered glass chamber */}
          <Rect x="92" y="26" width="218" height="206" rx="14" fill={caseColor} stroke={CARTOON_PALETTE.ink} strokeWidth={2.5} />
          <Rect x="104" y="38" width="194" height="182" rx="10" fill="#F9F4E8" stroke={CARTOON_PALETTE.ink} strokeWidth={2} />

          {/* Motherboard plate */}
          <Rect
            x="118"
            y="48"
            width="138"
            height="122"
            rx="8"
            fill={installed.has('motherboard') ? CARTOON_PALETTE.primarySoft : CARTOON_PALETTE.trayBg}
            stroke={CARTOON_PALETTE.ink}
            strokeWidth={2}
          />

          {/* CPU + Cooler */}
          <Rect
            x="132"
            y="62"
            width="62"
            height="52"
            rx="8"
            fill={installed.has('cooler') ? CARTOON_PALETTE.skySoft : installed.has('cpu') ? CARTOON_PALETTE.sun : CARTOON_PALETTE.cardBg}
            stroke={CARTOON_PALETTE.ink}
            strokeWidth={2}
          />
          <SvgText x="163" y="92" fontSize="10" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
            {installed.has('cooler') ? `🌀 散热 ${pro?.coolerDeg ?? 0}°` : installed.has('cpu') ? '🧠 CPU' : 'CPU位'}
          </SvgText>

          {/* RAM */}
          <Rect
            x="206"
            y="58"
            width="36"
            height="56"
            rx="6"
            fill={installed.has('ram') ? CARTOON_PALETTE.sunSoft : CARTOON_PALETTE.cardBg}
            stroke={CARTOON_PALETTE.ink}
            strokeWidth={2}
          />
          <SvgText x="224" y="90" fontSize="9" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
            {installed.has('ram') ? '内存✓' : '内存'}
          </SvgText>

          {/* M.2 Storage */}
          <Rect
            x="134"
            y="122"
            width="52"
            height="14"
            rx="4"
            fill={installed.has('storage') ? CARTOON_PALETTE.primary : CARTOON_PALETTE.cardBg}
            stroke={CARTOON_PALETTE.ink}
            strokeWidth={1.5}
          />

          {/* GPU */}
          <Rect
            x="124"
            y="142"
            width="160"
            height="26"
            rx="7"
            fill={installed.has('gpu') ? CARTOON_PALETTE.accent : CARTOON_PALETTE.cardBg}
            stroke={CARTOON_PALETTE.ink}
            strokeWidth={2}
          />
          <SvgText x="204" y="159" fontSize="10" fontWeight="bold" fill={installed.has('gpu') ? CARTOON_PALETTE.white : CARTOON_PALETTE.ink} textAnchor="middle">
            {installed.has('gpu') ? '🎮 独立显卡已装' : '显卡槽'}
          </SvgText>

          {/* PSU Shroud */}
          <Rect
            x="114"
            y="178"
            width="174"
            height="32"
            rx="8"
            fill={installed.has('psu') ? CARTOON_PALETTE.trayBg : CARTOON_PALETTE.cardBg}
            stroke={CARTOON_PALETTE.ink}
            strokeWidth={2}
          />
          <SvgText x="201" y="198" fontSize="10" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
            {installed.has('psu') ? `⚡ 电源 (${pro?.psuDeg ?? 0}° 风道)` : '电源仓'}
          </SvgText>

          {/* Glass reflection streak & POST status dot */}
          <Line x1="116" y1="54" x2="148" y2="38" stroke={CARTOON_PALETTE.white} strokeWidth={4} strokeLinecap="round" opacity={0.75} />
          <Circle
            cx="284"
            cy="52"
            r="6"
            fill={pro?.postBooted ? CARTOON_PALETTE.primary : CARTOON_PALETTE.sun}
            stroke={CARTOON_PALETTE.ink}
            strokeWidth={2}
          />
          <SvgText x="46" y="48" fontSize="11" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
            {caseLabel}
          </SvgText>
        </Svg>

        {/* Tap case body to flip (>=44pt) */}
        <Pressable
          onPress={onCaseFlip}
          accessibilityRole="button"
          accessibilityLabel="点击机箱翻转到背面插线面"
          style={styles.svgCornerAction}
        >
          <Text style={styles.svgHotspotBtnText}>🔄 点击翻到背面</Text>
        </Pressable>
      </View>
    );
  }

  // Rear Wiring Face ("后面插线那个面")
  const mbWrongWarn = wiring.displayCableTarget === 'motherboard' && hasDiscreteGpu;
  return (
    <View style={styles.svgCanvasInner}>
      <Svg width="100%" height="100%" viewBox="0 0 420 260">
        <Rect x="0" y="0" width="420" height="260" fill={CARTOON_PALETTE.paperBg} />
        <Polygon points="94,232 332,232 350,244 110,244" fill="#DDD3BE" />

        {/* Rear Case Chassis */}
        <Rect x="108" y="20" width="204" height="214" rx="14" fill="#DFD5C0" stroke={CARTOON_PALETTE.ink} strokeWidth={2.5} />
        <Rect x="120" y="30" width="180" height="194" rx="10" fill="#EFE7D6" stroke={CARTOON_PALETTE.ink} strokeWidth={2} />

        {/* Rear Motherboard I/O */}
        <Rect
          x="132"
          y="40"
          width="54"
          height="78"
          rx="8"
          fill={
            mbWrongWarn
              ? CARTOON_PALETTE.dangerSoft
              : wiring.displayCableTarget === 'motherboard'
              ? CARTOON_PALETTE.primarySoft
              : CARTOON_PALETTE.skySoft
          }
          stroke={CARTOON_PALETTE.ink}
          strokeWidth={2.2}
        />
        <SvgText x="159" y="60" fontSize="10" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">主板I/O</SvgText>
        <SvgText x="159" y="76" fontSize="9" fill={CARTOON_PALETTE.mutedInk} textAnchor="middle">核显口</SvgText>
        {wiring.displayCableTarget === 'motherboard' ? (
          <Circle cx="159" cy="96" r="6" fill={mbWrongWarn ? CARTOON_PALETTE.danger : CARTOON_PALETTE.primary} stroke={CARTOON_PALETTE.ink} strokeWidth={1.8} />
        ) : null}

        {/* Rear Exhaust Fan */}
        <Circle cx="242" cy="76" r="28" fill={CARTOON_PALETTE.cardBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2} />
        <Circle cx="242" cy="76" r="10" fill={CARTOON_PALETTE.trayBg} stroke={CARTOON_PALETTE.ink} strokeWidth={1.8} />

        {/* Discrete GPU Rear Output */}
        <Rect
          x="132"
          y="128"
          width="156"
          height="30"
          rx="7"
          fill={wiring.displayCableTarget === 'gpu' ? CARTOON_PALETTE.primarySoft : CARTOON_PALETTE.sunSoft}
          stroke={CARTOON_PALETTE.ink}
          strokeWidth={2.2}
        />
        <SvgText x="210" y="147" fontSize="10" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
          {wiring.displayCableTarget === 'gpu' ? '🎮 显卡口 ✓ 已插显示线' : '🎮 独立显卡输出口 (DP/HDMI)'}
        </SvgText>

        {/* PSU Inlet & Rocker Switch */}
        <Rect x="132" y="168" width="156" height="46" rx="8" fill={CARTOON_PALETTE.cardBg} stroke={CARTOON_PALETTE.ink} strokeWidth={2.2} />
        <Rect
          x="144"
          y="177"
          width="58"
          height="28"
          rx="6"
          fill={wiring.psuCordPlugged ? CARTOON_PALETTE.primarySoft : CARTOON_PALETTE.trayBg}
          stroke={CARTOON_PALETTE.ink}
          strokeWidth={2}
        />
        <SvgText x="173" y="195" fontSize="9" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
          {wiring.psuCordPlugged ? '🔌 AC已插' : 'AC插座'}
        </SvgText>

        <Rect
          x="216"
          y="177"
          width="58"
          height="28"
          rx="6"
          fill={wiring.psuSwitchOn ? CARTOON_PALETTE.primary : CARTOON_PALETTE.danger}
          stroke={CARTOON_PALETTE.ink}
          strokeWidth={2}
        />
        <SvgText x="245" y="195" fontSize="10" fontWeight="bold" fill={CARTOON_PALETTE.white} textAnchor="middle">
          {wiring.psuSwitchOn ? '开关 I' : '开关 O'}
        </SvgText>

        {/* Front panel jumper badge */}
        <Rect
          x="20"
          y="148"
          width="78"
          height="50"
          rx="10"
          fill={wiring.frontPanelPowerWired ? CARTOON_PALETTE.primarySoft : CARTOON_PALETTE.dangerSoft}
          stroke={CARTOON_PALETTE.ink}
          strokeWidth={2}
        />
        <SvgText x="59" y="170" fontSize="9" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">开机跳线</SvgText>
        <SvgText x="59" y="186" fontSize="10" fontWeight="bold" fill={CARTOON_PALETTE.ink} textAnchor="middle">
          {wiring.frontPanelPowerWired ? '✓ 已接' : '✕ 未接'}
        </SvgText>
      </Svg>

      {/* Interactive >=44pt touch hotspots for rear wiring */}
      <View style={styles.rearHotspotGrid}>
        <Pressable
          onPress={() => onHotspot('rear-mb-io', 'set-display-motherboard')}
          accessibilityRole="button"
          accessibilityLabel="主板后置 I/O 区"
          style={[
            styles.rearHotspotBtn,
            wiring.displayCableTarget === 'motherboard' ? styles.rearHotspotActive : null,
          ]}
        >
          <Text style={styles.svgHotspotBtnText}>🖥️ 主板I/O</Text>
        </Pressable>
        <Pressable
          onPress={() => onHotspot('rear-gpu-port', 'set-display-gpu')}
          accessibilityRole="button"
          accessibilityLabel="独立显卡输出口"
          style={[
            styles.rearHotspotBtn,
            wiring.displayCableTarget === 'gpu' ? styles.rearHotspotActive : null,
          ]}
        >
          <Text style={styles.svgHotspotBtnText}>🎮 独显口</Text>
        </Pressable>
        <Pressable
          onPress={() => onHotspot('rear-psu-inlet', 'toggle-psu-cord')}
          accessibilityRole="button"
          accessibilityLabel="电源 AC 三相插座"
          style={[
            styles.rearHotspotBtn,
            wiring.psuCordPlugged ? styles.rearHotspotActive : null,
          ]}
        >
          <Text style={styles.svgHotspotBtnText}>🔌 AC电源线</Text>
        </Pressable>
        <Pressable
          onPress={() => onHotspot('rear-psu-switch', 'toggle-psu-switch')}
          accessibilityRole="button"
          accessibilityLabel="电源背面总开关"
          style={[
            styles.rearHotspotBtn,
            wiring.psuSwitchOn ? styles.rearHotspotActive : null,
          ]}
        >
          <Text style={styles.svgHotspotBtnText}>⏻ 开关(I/O)</Text>
        </Pressable>
        <Pressable
          onPress={() => onHotspot('rear-front-panel', 'toggle-front-panel-power')}
          accessibilityRole="button"
          accessibilityLabel="机箱开机跳线"
          style={[
            styles.rearHotspotBtn,
            wiring.frontPanelPowerWired ? styles.rearHotspotActive : null,
          ]}
        >
          <Text style={styles.svgHotspotBtnText}>🔘 开机跳线</Text>
        </Pressable>
        <Pressable
          onPress={onCaseFlip}
          accessibilityRole="button"
          accessibilityLabel="翻回正面玻璃仓"
          style={styles.rearHotspotBtn}
        >
          <Text style={styles.svgHotspotBtnText}>🔄 翻回正面</Text>
        </Pressable>
      </View>
    </View>
  );
}

function SvgCartoonStage({
  snapshot,
  flipState,
  height,
  onCaseFlip,
  onHotspot,
}: SvgStageProps) {
  const isRear = flipState.targetFace === 'rear' || flipState.face === 'rear';
  return (
    <View style={[styles.svgContainer, { minHeight: height }]}>
      {snapshot.mode === 'course' ? (
        <CourseSvgIllustration
          snapshot={snapshot}
          isRear={isRear}
          onCaseFlip={onCaseFlip}
        />
      ) : (
        <ProSvgIllustration
          snapshot={snapshot}
          isRear={isRear}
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
}: Cartoon3DStageProps) {
  const isWeb = Platform.OS === 'web';
  const [preferSvg, setPreferSvg] = useState<boolean>(false);
  const [webViewFailed, setWebViewFailed] = useState<boolean>(false);
  const webViewRef = useRef<WebView | null>(null);
  const iframeRef = useRef<WebIframeHandle | null>(null);
  const initialSnapshotRef = useRef<ToonSceneSnapshot>(snapshot);
  const latestStateRef = useRef({ snapshot, flipState });
  latestStateRef.current = { snapshot, flipState };

  const initialHtml = useMemo(
    () => buildToonSceneHtml(initialSnapshotRef.current),
    []
  );

  const activeFace = flipState.targetFace;
  const isRear = activeFace === 'rear';
  const showSvgStage = preferSvg || webViewFailed;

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
    const payload = escapeJsonForInlineJs({ snapshot, flipState });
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
  }, [snapshot, flipState, showSvgStage, isWeb]);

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

  const hotspots = visibleCaseHotspots(activeFace);

  return (
    <View style={styles.wrapper}>
      {/* Top HUD Bar */}
      <View style={styles.hudRow}>
        <View style={[styles.faceBadge, isRear ? styles.faceBadgeRear : styles.faceBadgeFront]}>
          <Text style={styles.faceBadgeText}>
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
              pressed ? styles.btnPressed : null,
            ]}
          >
            <Text style={styles.hudBtnText}>
              {showSvgStage ? '🧊 切回 3D 视图' : '🎨 矢量卡通 / 3D 视图'}
            </Text>
          </Pressable>
        </View>
      </View>

      {/* Main Viewport */}
      <View style={[styles.viewportFrame, { minHeight: height }]}>
        {showSvgStage ? (
          <SvgCartoonStage
            snapshot={snapshot}
            flipState={flipState}
            height={height}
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
              backgroundColor: CARTOON_PALETTE.paperBg,
            },
          })
        ) : (
          <WebView
            ref={webViewRef}
            source={{ html: initialHtml }}
            originWhitelist={['*']}
            style={[styles.webView, { height }]}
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

      {/* Bottom Accessible Flip + Rear Hotspot Bar (>=44pt) */}
      <View style={styles.bottomHud}>
        <Pressable
          onPress={handleFlipPress}
          accessibilityRole="button"
          accessibilityLabel="点击机箱翻转（正面与背面插线面切换）"
          style={({ pressed }) => [
            styles.flipBtn,
            pressed ? styles.btnPressed : null,
          ]}
        >
          <Text style={styles.flipBtnText}>🔄 点击机箱翻转（正面 ⇄ 背面插线面）</Text>
        </Pressable>

        {isRear && snapshot.mode === 'pro' ? (
          showSvgStage ? (
            <Text style={styles.svgRearHintText}>
              👆 直接点击上方矢量机箱背面按钮完成插线与开关操作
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
                      pressed ? styles.btnPressed : null,
                    ]}
                  >
                    <Text style={styles.hotspotChipText}>{hotspot.label}</Text>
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
