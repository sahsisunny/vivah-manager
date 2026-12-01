import { useColorScheme } from 'react-native';
import { create } from 'zustand';
import i18n from '@/i18n';
import {
  MotifId,
  PaletteId,
  resolveThemePalette,
  ThemeMode,
  ThemePalette,
} from '@/theme/palettes';

export interface ActiveWedding {
  id: string;
  title: string;
  brideName: string | null;
  groomName: string | null;
  brideFamily: string | null;
  groomFamily: string | null;
  mySide: 'ladki' | 'ladka';
  mainVenue: string | null;
  vivahDate: number | null;
  totalBudget: number;
  lang: 'hi' | 'en';
}

export type GuestSideMode = 'ladki' | 'ladka' | 'both';

interface AppState {
  isReady: boolean;
  activeWeddingId: string | null;
  activeWedding: ActiveWedding | null;
  lang: 'hi' | 'en';
  isLocked: boolean;
  vyavharUnlocked: boolean;
  refreshTick: number;
  paletteId: PaletteId;
  motifId: MotifId;
  themeMode: ThemeMode;
  guestSideMode: GuestSideMode;

  setReady: (ready: boolean) => void;
  setActiveWedding: (wedding: ActiveWedding | null) => void;
  setLang: (lang: 'hi' | 'en') => void;
  setLocked: (locked: boolean) => void;
  setVyavharUnlocked: (unlocked: boolean) => void;
  bumpRefresh: () => void;
  setPaletteId: (paletteId: PaletteId) => void;
  setMotifId: (motifId: MotifId) => void;
  setThemeMode: (themeMode: ThemeMode) => void;
  setGuestSideMode: (mode: GuestSideMode) => void;
}

export const useAppStore = create<AppState>((set) => ({
  isReady: false,
  activeWeddingId: null,
  activeWedding: null,
  lang: 'hi',
  isLocked: false,
  vyavharUnlocked: false,
  refreshTick: 0,
  paletteId: 'sindoor',
  motifId: 'ganesh',
  themeMode: 'default',
  guestSideMode: 'both',

  setReady: (isReady) => set({ isReady }),
  setActiveWedding: (activeWedding) =>
    set(() => {
      if (activeWedding?.lang) {
        i18n.changeLanguage(activeWedding.lang);
      }
      return {
        activeWedding,
        activeWeddingId: activeWedding?.id ?? null,
        lang: activeWedding?.lang ?? 'hi',
      };
    }),
  setLang: (lang) => {
    i18n.changeLanguage(lang);
    set({ lang });
  },
  setLocked: (isLocked) => set({ isLocked }),
  setVyavharUnlocked: (vyavharUnlocked) => set({ vyavharUnlocked }),
  bumpRefresh: () => set((s) => ({ refreshTick: s.refreshTick + 1 })),
  setPaletteId: (paletteId) => set({ paletteId }),
  setMotifId: (motifId) => set({ motifId }),
  setThemeMode: (themeMode) => set({ themeMode }),
  setGuestSideMode: (guestSideMode) => set({ guestSideMode }),
}));

export function useResolvedColorScheme(): 'light' | 'dark' {
  const themeMode = useAppStore((s) => s.themeMode);
  const systemScheme = useColorScheme();
  if (themeMode === 'light') return 'light';
  if (themeMode === 'dark') return 'dark';
  return systemScheme === 'dark' ? 'dark' : 'light';
}

export function useThemePalette(): ThemePalette {
  const paletteId = useAppStore((s) => s.paletteId);
  const scheme = useResolvedColorScheme();
  return resolveThemePalette(paletteId, scheme);
}
