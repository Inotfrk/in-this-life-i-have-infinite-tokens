import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
} from '../theme/cartoonTokens.ts';

export type CartoonCardTone =
  | 'default'
  | 'tray'
  | 'primary'
  | 'accent'
  | 'sun'
  | 'sky'
  | 'danger';

export interface CartoonCardProps {
  title?: string;
  icon?: string;
  badge?: string;
  tone?: CartoonCardTone;
  padding?: number;
  style?: StyleProp<ViewStyle>;
  headerRight?: ReactNode;
  children?: ReactNode;
}

const TONE_BG_MAP: Record<CartoonCardTone, string> = {
  default: CARTOON_PALETTE.cardBg,
  tray: CARTOON_PALETTE.trayBg,
  primary: CARTOON_PALETTE.primarySoft,
  accent: CARTOON_PALETTE.accentSoft,
  sun: CARTOON_PALETTE.sunSoft,
  sky: CARTOON_PALETTE.skySoft,
  danger: CARTOON_PALETTE.dangerSoft,
};

const TONE_BADGE_MAP: Record<CartoonCardTone, string> = {
  default: CARTOON_PALETTE.trayBg,
  tray: CARTOON_PALETTE.cardBg,
  primary: CARTOON_PALETTE.primary,
  accent: CARTOON_PALETTE.accent,
  sun: CARTOON_PALETTE.sun,
  sky: CARTOON_PALETTE.sky,
  danger: CARTOON_PALETTE.danger,
};

const DARK_TEXT_TONES: Record<CartoonCardTone, boolean> = {
  default: true,
  tray: true,
  primary: false,
  accent: false,
  sun: true,
  sky: false,
  danger: false,
};

export function CartoonCard({
  title,
  icon,
  badge,
  tone = 'default',
  padding = CARTOON_SPACING.md,
  style,
  headerRight,
  children,
}: CartoonCardProps) {
  const backgroundColor = TONE_BG_MAP[tone];
  const badgeBackground = TONE_BADGE_MAP[tone];
  const badgeTextColor = DARK_TEXT_TONES[tone] ? CARTOON_PALETTE.ink : CARTOON_PALETTE.white;
  const hasHeader = Boolean(title || icon || badge || headerRight);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor,
          padding,
        },
        style,
      ]}
    >
      {hasHeader ? (
        <View style={styles.header}>
          <View style={styles.titleRow}>
            {icon ? (
              <Text style={styles.icon} accessible={false}>
                {icon}
              </Text>
            ) : null}
            {title ? <Text style={styles.title}>{title}</Text> : null}
            {badge ? (
              <View style={[styles.badge, { backgroundColor: badgeBackground }]}>
                <Text style={[styles.badgeText, { color: badgeTextColor }]}>{badge}</Text>
              </View>
            ) : null}
          </View>
          {headerRight ? <View style={styles.headerRight}>{headerRight}</View> : null}
        </View>
      ) : null}
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    borderWidth: CARTOON_BORDER_WIDTH,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.lg,
    ...CARTOON_HARD_SHADOW,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.xs,
    marginBottom: CARTOON_SPACING.sm,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: CARTOON_SPACING.xs,
    flexShrink: 1,
  },
  icon: {
    fontSize: 18,
  },
  title: {
    fontSize: CARTOON_TYPOGRAPHY.titleMd,
    fontWeight: '800',
    color: CARTOON_PALETTE.ink,
    letterSpacing: 0.2,
  },
  badge: {
    borderWidth: 2,
    borderColor: CARTOON_PALETTE.ink,
    borderRadius: CARTOON_RADIUS.pill,
    paddingHorizontal: 10,
    paddingVertical: 3,
  },
  badgeText: {
    fontSize: CARTOON_TYPOGRAPHY.badge,
    fontWeight: '800',
  },
  headerRight: {
    flexDirection: 'row',
    alignItems: 'center',
  },
});
