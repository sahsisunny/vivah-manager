export const Colors = {
  // Brand & Festive Palette
  primary: '#9F1239',       // Deep Sindoor Crimson
  primaryLight: '#BE123C',
  primarySoft: '#FFF1F2',
  accent: '#D97706',        // Marigold / Haldi Gold
  accentSoft: '#FEF3C7',
  gold: '#B45309',

  // Surfaces
  background: '#FFFBF5',    // Warm Ivory
  surface: '#FFFFFF',
  surfaceAlt: '#FAF5EE',
  border: '#EDE4D8',
  borderStrong: '#D6C8B8',

  // Text
  text: '#1C1917',
  textSecondary: '#57534E',
  textMuted: '#8C847C',
  textInverse: '#FFFFFF',

  // Semantic
  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  info: '#1D4ED8',
  infoSoft: '#DBEAFE',
} as const;

export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 28,
} as const;

export const Radius = {
  sm: 8,
  md: 12,
  lg: 16,
  xl: 22,
  pill: 999,
} as const;

export const Layout = {
  screenPadding: 16,
  sectionGap: 20,
  cardGap: 12,
  rowGap: 8,
  tightGap: 6,
  chipHeight: 34,
  inputHeight: 46,
  buttonHeight: 48,
  buttonCompactHeight: 40,
  fabClearance: 136,
  tabClearance: 120,
  stackBottom: 32,
} as const;

export const Shadows = {
  card: {
    shadowColor: '#442C1E',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  elevated: {
    shadowColor: '#442C1E',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 4,
  },
} as const;
