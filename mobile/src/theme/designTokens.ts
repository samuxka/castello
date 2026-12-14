// ============================================================================
// CASTELLO DESIGN SYSTEM v1.0 — TOKENS OFICIAIS (MOBILE / EXPO)
// ============================================================================

export const colors = {
  brand: {
    50: '#EEF1FF',
    100: '#DCE4FF',
    200: '#B9C8FF',
    300: '#8FA6FF',
    400: '#5C7FFB',
    500: '#304CF0',
    600: '#0015D4',
    700: '#0112A3',
    800: '#010F6B',
    900: '#01083D',
    950: '#010106',
  },
  primary: '#0015D4',
  secondary: '#010F6B',
  accent: '#5C7FFB',
  black: '#010106',
  white: '#FFFFFF',
  gray: '#D2D8E4',
  success: '#16A34A',
  successBg: '#DCFCE7',
  warning: '#D97706',
  warningBg: '#FEF3C7',
  danger: '#DC2626',
  dangerBg: '#FEE2E2',
  info: '#0015D4',
  infoBg: '#EEF1FF',
} as const;

export const typography = {
  fontFamily: 'Outfit',
  fontSize: {
    xs: 12,
    sm: 14,
    base: 16,
    lg: 18,
    xl: 20,
    '2xl': 24,
    '3xl': 32,
    '4xl': 40,
    '5xl': 48,
  },
  fontWeight: {
    light: '300',
    regular: '400',
    medium: '500',
    semibold: '600',
    bold: '700',
  },
} as const;

export const spacing = {
  0: 0,
  1: 4,
  2: 8,
  3: 12,
  4: 16,
  5: 20,
  6: 24,
  8: 32,
  10: 40,
  12: 48,
  16: 64,
} as const;

export const radius = {
  xs: 4,
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
  '2xl': 24,
  full: 9999,
} as const;

export const themes = {
  light: {
    background: '#F5F7FB',
    surface: '#FFFFFF',
    text: '#010106',
    textSecondary: '#5B6980',
    border: '#D2D8E4',
    primary: '#0015D4',
    onPrimary: '#FFFFFF',
    primaryHover: '#0112A3',
    primarySubtle: '#EEF1FF',
  },
  dark: {
    background: '#121416',
    surface: '#1B1E22',
    text: '#F2F4F7',
    textSecondary: '#B1BAC6',
    border: '#373D45',
    primary: '#A9C3F4',
    onPrimary: '#121416',
    primaryHover: '#C0D4F8',
    primarySubtle: '#293548',
  },
} as const;

const accents: Record<string, { light: readonly [string, string, string, string]; dark: readonly [string, string, string, string] }> = {
  azul: { light: ['#0015D4', '#0015D4', '#EEF1FF', '#B9C8FF'], dark: ['#A9C3F4', '#354F8C', '#293548', '#536B92'] },
  vermelho: { light: ['#B91C1C', '#B91C1C', '#FEF2F2', '#FECACA'], dark: ['#F2A5A9', '#883742', '#3D292D', '#795058'] },
  verde: { light: ['#166534', '#166534', '#F0FDF4', '#BBF7D0'], dark: ['#8AD5AD', '#276746', '#22372E', '#406452'] },
  amarelo: { light: ['#854D0E', '#854D0E', '#FFFBEB', '#FDE68A'], dark: ['#EBC585', '#79521B', '#3A3023', '#745D3E'] },
  laranja: { light: ['#9A3412', '#9A3412', '#FFF7ED', '#FED7AA'], dark: ['#F2AD85', '#853F22', '#3F2F29', '#795540'] },
};

export function getMobileThemeColors(isDark: boolean, themeColor?: string | null) {
  const theme = isDark ? themes.dark : themes.light;
  const accent = accents[themeColor ?? 'azul'] ?? accents.azul;
  const [primary, action, primarySubtle, primaryBorder] = isDark ? accent.dark : accent.light;
  return {
    bg: theme.background,
    card: theme.surface,
    border: theme.border,
    textMain: theme.text,
    textMuted: theme.textSecondary,
    primary,
    action,
    primarySubtle,
    primaryBorder,
    cardSubtle: isDark ? '#24282D' : '#F4F6FA',
    success: isDark ? '#8AD5AD' : '#166534',
    successSubtle: isDark ? '#22372E' : '#DCFCE7',
    warning: isDark ? '#EBC585' : '#92400E',
    warningSubtle: isDark ? '#3A3023' : '#FEF3C7',
    danger: isDark ? '#F2A5A9' : '#B91C1C',
    dangerSubtle: isDark ? '#3D292D' : '#FEE2E2',
  };
}
