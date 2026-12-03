import { Pressable, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, G, Line, Path, Rect } from 'react-native-svg';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW,
  CARTOON_HARD_SHADOW_SM,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
  MASCOT_MOOD_STYLES,
  MIN_TAP_TARGET,
  feedbackKindToMood,
  type MascotMood,
} from '../theme/cartoonTokens.ts';

export interface MascotBannerProps {
  mood?: MascotMood;
  text?: string;
  feedback?: { kind: 'ok' | 'error' | 'info'; text: string };
  celebrate?: boolean;
  subtitle?: string;
  onAskCoach?: () => void;
  coachButtonLabel?: string;
  style?: StyleProp<ViewStyle>;
}

function MascotAvatar({ mood, accentColor }: { mood: MascotMood; accentColor: string }) {
  return (
    <View style={styles.avatarWrap} accessible={false}>
      <Svg width={52} height={52} viewBox="0 0 56 56">
        {/* Antenna */}
        <Line
          x1="28"
          y1="5"
          x2="28"
          y2="13"
          stroke={CARTOON_PALETTE.ink}
          strokeWidth={2.5}
          strokeLinecap="round"
        />
        <Circle
          cx="28"
          cy="5"
          r="3.5"
          fill={mood === 'celebrate' ? CARTOON_PALETTE.sun : accentColor}
          stroke={CARTOON_PALETTE.ink}
          strokeWidth={2}
        />

        {/* Head shell (mini PC monitor mascot "小机灵") */}
        <Rect
          x="8"
          y="13"
          width="40"
          height="33"
          rx="10"
          fill={CARTOON_PALETTE.cardBg}
          stroke={CARTOON_PALETTE.ink}
          strokeWidth={2.5}
        />

        {/* Screen face */}
        <Rect
          x="13"
          y="18"
          width="30"
          height="21"
          rx="6"
          fill={mood === 'oops' ? CARTOON_PALETTE.dangerSoft : CARTOON_PALETTE.skySoft}
          stroke={CARTOON_PALETTE.ink}
          strokeWidth={2}
        />

        {/* Eyes & Mouth by mood */}
        {mood === 'happy' ? (
          <G>
            <Path
              d="M19 27 Q21.5 23.5 24 27"
              fill="none"
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Path
              d="M32 27 Q34.5 23.5 37 27"
              fill="none"
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
            <Path
              d="M23 32 Q28 36.5 33 32"
              fill="none"
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.4}
              strokeLinecap="round"
            />
          </G>
        ) : null}

        {mood === 'celebrate' ? (
          <G>
            <Circle cx="21" cy="26" r="2.3" fill={CARTOON_PALETTE.ink} />
            <Circle cx="35" cy="26" r="2.3" fill={CARTOON_PALETTE.ink} />
            <Path
              d="M22 31 Q28 37.5 34 31 Z"
              fill={CARTOON_PALETTE.accent}
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={1.8}
            />
            <Circle cx="11" cy="14" r="2" fill={CARTOON_PALETTE.sun} />
            <Circle cx="46" cy="14" r="2" fill={CARTOON_PALETTE.accent} />
          </G>
        ) : null}

        {mood === 'oops' ? (
          <G>
            <Line
              x1="19"
              y1="24"
              x2="23.5"
              y2="28"
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
            <Line
              x1="23.5"
              y1="24"
              x2="19"
              y2="28"
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
            <Line
              x1="32.5"
              y1="24"
              x2="37"
              y2="28"
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
            <Line
              x1="37"
              y1="24"
              x2="32.5"
              y2="28"
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
            <Path
              d="M23 34 Q28 30.5 33 34"
              fill="none"
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          </G>
        ) : null}

        {mood === 'thinking' ? (
          <G>
            <Circle cx="21.5" cy="26.5" r="2.2" fill={CARTOON_PALETTE.ink} />
            <Circle cx="34.5" cy="26.5" r="2.2" fill={CARTOON_PALETTE.ink} />
            <Line
              x1="24"
              y1="33"
              x2="32"
              y2="33"
              stroke={CARTOON_PALETTE.ink}
              strokeWidth={2.2}
              strokeLinecap="round"
            />
          </G>
        ) : null}

        {/* Base stand */}
        <Rect
          x="21"
          y="46"
          width="14"
          height="5"
          rx="2.5"
          fill={accentColor}
          stroke={CARTOON_PALETTE.ink}
          strokeWidth={2}
        />
      </Svg>
    </View>
  );
}

export function MascotBanner({
  mood,
  text,
  feedback,
  celebrate = false,
  subtitle,
  onAskCoach,
  coachButtonLabel = '🤖 问问小机灵 (DeepSeek)',
  style,
}: MascotBannerProps) {
  const resolvedMood: MascotMood =
    mood ?? (feedback ? feedbackKindToMood(feedback.kind, celebrate) : celebrate ? 'celebrate' : 'thinking');
  const resolvedText = text ?? feedback?.text ?? '点一点部件或按钮，小机灵陪你一步步装机！';
  const meta = MASCOT_MOOD_STYLES[resolvedMood];

  return (
    <View
      style={[
        styles.banner,
        { backgroundColor: meta.bgColor },
        style,
      ]}
      accessibilityRole="summary"
      accessibilityLabel={`小机灵${meta.badgeText}：${resolvedText}`}
    >
      <View style={styles.mainRow}>
        <MascotAvatar mood={resolvedMood} accentColor={meta.accentColor} />

        <View style={styles.content}>
          <View style={styles.topRow}>
            <View style={[styles.badge, { backgroundColor: meta.accentColor }]}>
              <Text style={styles.badgeText}>
                {meta.icon} 小机灵 · {meta.badgeText}
              </Text>
            </View>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </View>

          <Text style={styles.message}>{resolvedText}</Text>
        </View>
      </View>

      {onAskCoach ? (
        <Pressable
          onPress={onAskCoach}
          accessibilityRole="button"
          accessibilityLabel={coachButtonLabel}
          style={({ pressed }) => [
            styles.coachBtn,
            pressed ? styles.coachBtnPressed : null,
          ]}
        >
          <Text style={styles.coachBtnText}>{coachButtonLabel}</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.lg,
    padding: CARTOON_SPACING.md,
    gap: CARTOON_SPACING.sm,
    ...CARTOON_HARD_SHADOW,
  },
  mainRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: CARTOON_SPACING.sm,
  },
  avatarWrap: {
    width: 56,
    height: 56,
    borderRadius: CARTOON_RADIUS.md,
    backgroundColor: CARTOON_PALETTE.paperBg,
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  content: {
    flex: 1,
    gap: 5,
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  badge: {
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  badgeText: {
    color: CARTOON_PALETTE.white,
    fontSize: CARTOON_TYPOGRAPHY.badge,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: CARTOON_TYPOGRAPHY.caption,
    fontWeight: '700',
    color: CARTOON_PALETTE.mutedInk,
  },
  message: {
    fontSize: CARTOON_TYPOGRAPHY.body,
    lineHeight: 22,
    fontWeight: '700',
    color: CARTOON_PALETTE.ink,
  },
  coachBtn: {
    alignSelf: 'flex-start',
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
  coachBtnPressed: {
    transform: [{ translateY: 2 }],
    backgroundColor: CARTOON_PALETTE.sunSoft,
  },
  coachBtnText: {
    fontSize: 14,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
  },
});
