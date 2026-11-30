import React from 'react';
import { StyleSheet, Text, View, ViewStyle } from 'react-native';
import { Colors, Radius, Spacing } from '@/theme/tokens';
import { useThemePalette } from '@/stores/useAppStore';

export type BadgeTone = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

interface BadgeProps {
  label: string;
  tone?: BadgeTone;
  style?: ViewStyle;
}

const TONE_MAP: Record<BadgeTone, { bg: string; fg: string }> = {
  primary: { bg: Colors.primarySoft, fg: Colors.primary },
  success: { bg: Colors.successSoft, fg: Colors.success },
  warning: { bg: Colors.warningSoft, fg: Colors.warning },
  danger: { bg: Colors.dangerSoft, fg: Colors.danger },
  info: { bg: Colors.infoSoft, fg: Colors.info },
  neutral: { bg: Colors.surfaceAlt, fg: Colors.textSecondary },
};

export function Badge({ label, tone = 'neutral', style }: BadgeProps) {
  const palette = useThemePalette();
  const { bg, fg } =
    tone === 'primary'
      ? { bg: palette.primarySoft, fg: palette.primary }
      : tone === 'neutral'
        ? { bg: palette.surfaceAlt, fg: Colors.textSecondary }
        : TONE_MAP[tone];
  return (
    <View style={[styles.badge, { backgroundColor: bg }, style]}>
      <Text style={[styles.text, { color: fg }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  text: {
    fontSize: 12,
    fontWeight: '700',
  },
});

