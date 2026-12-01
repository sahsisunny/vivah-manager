import React from 'react';
import { Text, View, ViewStyle } from 'react-native';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

export type BadgeTone = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  style?: ViewStyle;
}

function resolveToneColors(palette: ThemePalette, tone: BadgeTone) {
  switch (tone) {
    case 'primary':
      return { bg: palette.primarySoft, fg: palette.isDark ? palette.primaryLight : palette.primary };
    case 'success':
      return { bg: palette.successSoft, fg: palette.success };
    case 'warning':
      return { bg: palette.warningSoft, fg: palette.warning };
    case 'danger':
      return { bg: palette.dangerSoft, fg: palette.danger };
    case 'info':
      return { bg: palette.infoSoft, fg: palette.info };
    case 'neutral':
    default:
      return { bg: palette.surfaceAlt, fg: palette.textSecondary };
  }
}

export function Badge({ label, tone = 'neutral', style }: BadgeProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const { bg, fg } = resolveToneColors(palette, tone);
  return (
    <View style={[styles.badge, { backgroundColor: bg }, style]}>
      <Text style={[styles.text, { color: fg }]}>{label}</Text>
    </View>
  );
}

const makeStyles = () => ({
  badge: {
    alignSelf: 'flex-start' as const,
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  text: {
    fontSize: 12,
    fontWeight: '700' as const,
  },
});
