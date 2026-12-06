/**
 * Beginner-friendly cartoon ("3渲2" / warm paper + ink) design tokens.
 *
 * Pure TypeScript with ZERO external node_modules imports so Node 24 native
 * test suites can import this module offline if needed.
 */

export const MIN_TAP_TARGET = 44 as const;

export type ThemeMode = 'light' | 'dark';

export const CARTOON_PALETTE = {
  paperBg: '#FAF5E8',
  cardBg: '#FFFDF7',
  trayBg: '#EFE6D2',
  ink: '#2A2721',
  mutedInk: '#6B6356',
  primary: '#3B8F63',
  primarySoft: '#E4F6EB',
  accent: '#EE8B47',
  accentSoft: '#FFF0E3',
  sun: '#F6C851',
  sunSoft: '#FFF8DF',
  sky: '#4C89C8',
  skySoft: '#E8F2FC',
  danger: '#D9534F',
  dangerSoft: '#FCEBE9',
  white: '#FFFFFF',
} as const;

export const CARTOON_DARK_PALETTE: Record<keyof typeof CARTOON_PALETTE, string> = {
  paperBg: '#1B1D24',
  cardBg: '#252833',
  trayBg: '#2F3341',
  ink: '#F2EAD7',
  mutedInk: '#B8B09E',
  primary: '#4BB37D',
  primarySoft: '#1E3A2D',
  accent: '#F09859',
  accentSoft: '#3D281A',
  sun: '#F6C851',
  sunSoft: '#3B3218',
  sky: '#63A1E0',
  skySoft: '#1D2F45',
  danger: '#E36B67',
  dangerSoft: '#3E1F20',
  white: '#FFFFFF',
};

export function getCartoonPalette(mode: ThemeMode): Record<keyof typeof CARTOON_PALETTE, string> {
  return mode === 'dark' ? CARTOON_DARK_PALETTE : CARTOON_PALETTE;
}

export const FOCUS_RING_STYLE = {
  borderColor: '#4C89C8',
  shadowColor: '#4C89C8',
  shadowOffset: { width: 0, height: 0 },
  shadowOpacity: 1,
  shadowRadius: 3,
} as const;

export const CARTOON_BORDER_WIDTH = 2.5 as const;

export const CARTOON_BORDER = {
  borderWidth: CARTOON_BORDER_WIDTH,
  borderColor: CARTOON_PALETTE.ink,
} as const;

export const CARTOON_RADIUS = {
  sm: 12,
  md: 18,
  lg: 24,
  pill: 999,
} as const;

export const CARTOON_SPACING = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 18,
  xl: 24,
} as const;

export const CARTOON_HARD_SHADOW = {
  shadowColor: CARTOON_PALETTE.ink,
  shadowOffset: { width: 0, height: 4 },
  shadowOpacity: 1,
  shadowRadius: 0,
  elevation: 4,
} as const;

export const CARTOON_HARD_SHADOW_SM = {
  shadowColor: CARTOON_PALETTE.ink,
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 1,
  shadowRadius: 0,
  elevation: 2,
} as const;

export const CARTOON_TYPOGRAPHY = {
  titleLg: 20,
  titleMd: 17,
  body: 15,
  caption: 13,
  badge: 12,
} as const;

export type MascotMood = 'thinking' | 'happy' | 'oops' | 'celebrate';

export interface MascotMoodStyle {
  mood: MascotMood;
  icon: string;
  badgeText: string;
  title: string;
  bgColor: string;
  accentColor: string;
}

export const MASCOT_MOOD_STYLES: Record<MascotMood, MascotMoodStyle> = {
  thinking: {
    mood: 'thinking',
    icon: '🤔',
    badgeText: '思考引导',
    title: '小机灵提示中',
    bgColor: CARTOON_PALETTE.skySoft,
    accentColor: CARTOON_PALETTE.sky,
  },
  happy: {
    mood: 'happy',
    icon: '😄',
    badgeText: '操作正确',
    title: '小机灵点赞',
    bgColor: CARTOON_PALETTE.primarySoft,
    accentColor: CARTOON_PALETTE.primary,
  },
  oops: {
    mood: 'oops',
    icon: '😅',
    badgeText: '安全提醒',
    title: '小机灵提醒你',
    bgColor: CARTOON_PALETTE.dangerSoft,
    accentColor: CARTOON_PALETTE.danger,
  },
  celebrate: {
    mood: 'celebrate',
    icon: '🎉',
    badgeText: '本关达成',
    title: '太棒啦！全部完成',
    bgColor: CARTOON_PALETTE.sunSoft,
    accentColor: CARTOON_PALETTE.accent,
  },
} as const;

export function feedbackKindToMood(
  kind: 'ok' | 'error' | 'info',
  isCelebration = false
): MascotMood {
  if (isCelebration && kind !== 'error') {
    return 'celebrate';
  }
  if (kind === 'ok') {
    return 'happy';
  }
  if (kind === 'error') {
    return 'oops';
  }
  return 'thinking';
}

export const CARTOON_TOKENS = {
  palette: CARTOON_PALETTE,
  borderWidth: CARTOON_BORDER_WIDTH,
  border: CARTOON_BORDER,
  radius: CARTOON_RADIUS,
  spacing: CARTOON_SPACING,
  hardShadow: CARTOON_HARD_SHADOW,
  hardShadowSm: CARTOON_HARD_SHADOW_SM,
  typography: CARTOON_TYPOGRAPHY,
  minTapTarget: MIN_TAP_TARGET,
  mascotMoods: MASCOT_MOOD_STYLES,
} as const;
