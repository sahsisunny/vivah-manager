import { useMemo } from 'react';
import { ThemePalette } from './palettes';
import { useThemePalette } from '@/stores/useAppStore';

/**
 * Memoizes a StyleSheet factory against the active Light/Dark theme palette so
 * colors update immediately when switching appearance mode or palette.
 */
export function useThemedStyles<T>(factory: (palette: ThemePalette) => T): T {
  const palette = useThemePalette();
  return useMemo(() => factory(palette), [factory, palette]);
}
