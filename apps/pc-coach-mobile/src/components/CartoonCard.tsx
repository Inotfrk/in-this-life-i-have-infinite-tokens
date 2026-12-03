import type { ReactNode } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import {
  CARTOON_BORDER_WIDTH,
  CARTOON_HARD_SHADOW,
  CARTOON_PALETTE,
  CARTOON_RADIUS,
  CARTOON_SPACING,
  CARTOON_TYPOGRAPHY,
  getCartoonPalette,
  type ThemeMode,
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
  themeMode?: ThemeMode;
  padding?: number;
  style?: StyleProp<ViewStyle>;
  headerRight?: ReactNode;
  children?: ReactNode;
}

function getToneColors(
  tone: CartoonCardTone,
  palette: Record<keyof typeof CARTOON_PALETTE, string>
): { bg: string; badgeBg: string; badgeFg: string } {
  switch (tone) {
    case 'tray':
      return { bg: palette.trayBg, badgeBg: palette.cardBg, badgeFg: palette.ink };
    case 'primary':
      return { bg: palette.primarySoft, badgeBg: palette.primary, badgeFg: palette.white };
    case 'accent':
      return { bg: palette.accentSoft, badgeBg: palette.accent, badgeFg: palette.white };
    case 'sun':
      return { bg: palette.sunSoft, badgeBg: palette.sun, badgeFg: CARTOON_PALETTE.ink };
    case 'sky':
      return { bg: palette.skySoft, badgeBg: palette.sky, badgeFg: palette.white };
    case 'danger':
      return { bg: palette.dangerSoft, badgeBg: palette.danger, badgeFg: palette.white };
    case 'default':
    default:
      return { bg: palette.cardBg, badgeBg: palette.trayBg, badgeFg: palette.ink };
  }
}

export function CartoonCard({
  title,
  icon,
  badge,
  tone = 'default',
  themeMode = 'light',
  padding = CARTOON_SPACING.md,
  style,
  headerRight,
  children,
}: CartoonCardProps) {
  const palette = getCartoonPalette(themeMode);
  const toneColors = getToneColors(tone, palette);
  const hasHeader = Boolean(title || icon || badge || headerRight);

  return (
    <View
      style={[
        styles.card,
        {
          backgroundColor: toneColors.bg,
          borderColor: palette.ink,
          shadowColor: palette.ink,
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
            {title ? <Text style={[styles.title, { color: palette.ink }]}>{title}</Text> : null}
            {badge ? (
              <View
                style={[
                  styles.badge,
                  { backgroundColor: toneColors.badgeBg, borderColor: palette.ink },
                ]}
              >
                <Text style={[styles.badgeText, { color: toneColors.badgeFg }]}>{badge}</Text>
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
