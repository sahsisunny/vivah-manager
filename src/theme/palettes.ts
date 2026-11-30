export type PaletteId = 'sindoor' | 'peacock' | 'vrindavan' | 'banarasi';
export type MotifId = 'ganesh' | 'radha_krishna' | 'mandala' | 'none';

export interface ThemePalette {
  id: PaletteId;
  name: string;
  nameHi: string;
  primary: string;
  primarySoft: string;
  accent: string;
  accentSoft: string;
  background: string;
  surfaceAlt: string;
  motifColor: string;
}

export const THEME_PALETTES: Record<PaletteId, ThemePalette> = {
  sindoor: {
    id: 'sindoor',
    name: 'Sindoor & Marigold',
    nameHi: 'सिंदूर और गेंदा',
    primary: '#9F1239',
    primarySoft: '#FFF1F2',
    accent: '#D97706',
    accentSoft: '#FEF3C7',
    background: '#FFFBF5',
    surfaceAlt: '#FAF5EE',
    motifColor: '#9F1239',
  },
  peacock: {
    id: 'peacock',
    name: 'Peacock & Haldi',
    nameHi: 'मोर और हल्दी',
    primary: '#0F766E',
    primarySoft: '#CCFBF1',
    accent: '#CA8A04',
    accentSoft: '#FEF9C3',
    background: '#F7FBF9',
    surfaceAlt: '#ECF7F3',
    motifColor: '#0F766E',
  },
  vrindavan: {
    id: 'vrindavan',
    name: 'Radha Krishna Vrindavan',
    nameHi: 'राधा कृष्ण वृंदावन',
    primary: '#3730A3',
    primarySoft: '#E0E7FF',
    accent: '#D97706',
    accentSoft: '#FEF3C7',
    background: '#F9F8FF',
    surfaceAlt: '#F1EFFF',
    motifColor: '#3730A3',
  },
  banarasi: {
    id: 'banarasi',
    name: 'Banarasi Rani & Gold',
    nameHi: 'बनारसी रानी और स्वर्ण',
    primary: '#BE185D',
    primarySoft: '#FCE7F3',
    accent: '#B45309',
    accentSoft: '#FEF3C7',
    background: '#FFF8FB',
    surfaceAlt: '#FDF0F6',
    motifColor: '#BE185D',
  },
};

export const MOTIF_OPTIONS: Array<{ id: MotifId; label: string; labelHi: string }> = [
  { id: 'ganesh', label: 'Shree Ganesh', labelHi: 'श्री गणेश' },
  { id: 'radha_krishna', label: 'Radha Krishna', labelHi: 'राधा कृष्ण' },
  { id: 'mandala', label: 'Vivah Mandala', labelHi: 'विवाह मंडल' },
  { id: 'none', label: 'Clean', labelHi: 'सादा' },
];

