export type PaletteId = 'sindoor' | 'peacock' | 'vrindavan' | 'banarasi';
export type MotifId = 'ganesh' | 'radha_krishna' | 'mandala' | 'none';
export type ThemeMode = 'default' | 'light' | 'dark';

export interface ThemePalette {
  id: PaletteId;
  isDark: boolean;
  name: string;
  nameHi: string;
  primary: string;
  primaryLight: string;
  primarySoft: string;
  accent: string;
  accentSoft: string;
  gold: string;
  background: string;
  surface: string;
  surfaceAlt: string;
  border: string;
  borderStrong: string;
  text: string;
  textSecondary: string;
  textMuted: string;
  textInverse: string;
  motifColor: string;
  overlay: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
}

const LIGHT_SHARED = {
  isDark: false,
  surface: '#FFFFFF',
  border: '#EDE4D8',
  borderStrong: '#D6C8B8',
  text: '#1C1917',
  textSecondary: '#57534E',
  textMuted: '#8C847C',
  textInverse: '#FFFFFF',
  overlay: 'rgba(28, 25, 23, 0.45)',
  gold: '#B45309',
  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#DC2626',
  dangerSoft: '#FEE2E2',
  info: '#1D4ED8',
  infoSoft: '#DBEAFE',
} as const;

const DARK_SHARED = {
  isDark: true,
  text: '#F5EFEA',
  textSecondary: '#C7BDB6',
  textMuted: '#968B84',
  textInverse: '#FFFFFF',
  overlay: 'rgba(0, 0, 0, 0.72)',
  gold: '#F59E0B',
  success: '#22C55E',
  successSoft: '#123320',
  warning: '#F59E0B',
  warningSoft: '#3A2607',
  danger: '#EF4444',
  dangerSoft: '#3D1518',
  info: '#3B82F6',
  infoSoft: '#16284A',
} as const;

export const THEME_PALETTES: Record<PaletteId, ThemePalette> = {
  sindoor: {
    ...LIGHT_SHARED,
    id: 'sindoor',
    name: 'Sindoor & Marigold',
    nameHi: 'सिंदूर और गेंदा',
    primary: '#9F1239',
    primaryLight: '#BE123C',
    primarySoft: '#FFF1F2',
    accent: '#D97706',
    accentSoft: '#FEF3C7',
    background: '#FFFBF5',
    surfaceAlt: '#FAF5EE',
    motifColor: '#9F1239',
  },
  peacock: {
    ...LIGHT_SHARED,
    id: 'peacock',
    name: 'Peacock & Haldi',
    nameHi: 'मोर और हल्दी',
    primary: '#0F766E',
    primaryLight: '#0D9488',
    primarySoft: '#CCFBF1',
    accent: '#CA8A04',
    accentSoft: '#FEF9C3',
    background: '#F7FBF9',
    surfaceAlt: '#ECF7F3',
    motifColor: '#0F766E',
  },
  vrindavan: {
    ...LIGHT_SHARED,
    id: 'vrindavan',
    name: 'Radha Krishna Vrindavan',
    nameHi: 'राधा कृष्ण वृंदावन',
    primary: '#3730A3',
    primaryLight: '#4F46E5',
    primarySoft: '#E0E7FF',
    accent: '#D97706',
    accentSoft: '#FEF3C7',
    background: '#F9F8FF',
    surfaceAlt: '#F1EFFF',
    motifColor: '#3730A3',
  },
  banarasi: {
    ...LIGHT_SHARED,
    id: 'banarasi',
    name: 'Banarasi Rani & Gold',
    nameHi: 'बनारसी रानी और स्वर्ण',
    primary: '#BE185D',
    primaryLight: '#DB2777',
    primarySoft: '#FCE7F3',
    accent: '#B45309',
    accentSoft: '#FEF3C7',
    background: '#FFF8FB',
    surfaceAlt: '#FDF0F6',
    motifColor: '#BE185D',
  },
};

export const DARK_THEME_PALETTES: Record<PaletteId, ThemePalette> = {
  sindoor: {
    ...DARK_SHARED,
    id: 'sindoor',
    name: 'Sindoor & Marigold',
    nameHi: 'सिंदूर और गेंदा',
    primary: '#E11D48',
    primaryLight: '#FB7185',
    primarySoft: '#3B121D',
    accent: '#F59E0B',
    accentSoft: '#3B2506',
    background: '#130D0E',
    surface: '#1E1517',
    surfaceAlt: '#2A1D20',
    border: '#3C2A2E',
    borderStrong: '#563D42',
    motifColor: '#FB7185',
  },
  peacock: {
    ...DARK_SHARED,
    id: 'peacock',
    name: 'Peacock & Haldi',
    nameHi: 'मोर और हल्दी',
    primary: '#0D9488',
    primaryLight: '#2DD4BF',
    primarySoft: '#0D332F',
    accent: '#EAB308',
    accentSoft: '#382B06',
    background: '#0B1312',
    surface: '#131F1D',
    surfaceAlt: '#1B2D2A',
    border: '#273F3B',
    borderStrong: '#395A54',
    motifColor: '#2DD4BF',
  },
  vrindavan: {
    ...DARK_SHARED,
    id: 'vrindavan',
    name: 'Radha Krishna Vrindavan',
    nameHi: 'राधा कृष्ण वृंदावन',
    primary: '#6366F1',
    primaryLight: '#818CF8',
    primarySoft: '#1E1B4B',
    accent: '#F59E0B',
    accentSoft: '#3B2506',
    background: '#0D0D18',
    surface: '#151526',
    surfaceAlt: '#1F1F36',
    border: '#2D2D4D',
    borderStrong: '#41416B',
    motifColor: '#818CF8',
  },
  banarasi: {
    ...DARK_SHARED,
    id: 'banarasi',
    name: 'Banarasi Rani & Gold',
    nameHi: 'बनारसी रानी और स्वर्ण',
    primary: '#DB2777',
    primaryLight: '#F472B6',
    primarySoft: '#3D1128',
    accent: '#D97706',
    accentSoft: '#3A2107',
    background: '#140C11',
    surface: '#1F141B',
    surfaceAlt: '#2C1C26',
    border: '#402937',
    borderStrong: '#5B3A4E',
    motifColor: '#F472B6',
  },
};

export function resolveThemePalette(
  paletteId: PaletteId,
  scheme: 'light' | 'dark'
): ThemePalette {
  const source = scheme === 'dark' ? DARK_THEME_PALETTES : THEME_PALETTES;
  return source[paletteId] ?? source.sindoor;
}

export const THEME_MODE_OPTIONS: Array<{
  id: ThemeMode;
  label: string;
  labelHi: string;
  sub: string;
  subHi: string;
  icon: 'theme-light-dark' | 'white-balance-sunny' | 'weather-night';
}> = [
  {
    id: 'default',
    label: 'Default',
    labelHi: 'डिफ़ॉल्ट',
    sub: 'Follow phone system',
    subHi: 'फ़ोन सिस्टम के अनुसार',
    icon: 'theme-light-dark',
  },
  {
    id: 'light',
    label: 'Light',
    labelHi: 'लाइट',
    sub: 'Warm festive day',
    subHi: 'हल्का उत्सवी रंग',
    icon: 'white-balance-sunny',
  },
  {
    id: 'dark',
    label: 'Dark',
    labelHi: 'डार्क',
    sub: 'Rich night mode',
    subHi: 'गहरा रात्रि मोड',
    icon: 'weather-night',
  },
];

export const MOTIF_OPTIONS: Array<{ id: MotifId; label: string; labelHi: string }> = [
  { id: 'ganesh', label: 'Shree Ganesh', labelHi: 'श्री गणेश' },
  { id: 'radha_krishna', label: 'Radha Krishna', labelHi: 'राधा कृष्ण' },
  { id: 'mandala', label: 'Vivah Mandala', labelHi: 'विवाह मंडल' },
  { id: 'none', label: 'Clean', labelHi: 'सादा' },
];
