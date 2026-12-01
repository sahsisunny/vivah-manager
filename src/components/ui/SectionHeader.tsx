import React from 'react';
import { Pressable, Text, View } from 'react-native';
import { Layout, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

interface SectionHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function SectionHeader({ title, actionLabel, onAction }: SectionHeaderProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.row}>
      <Text style={styles.title}>{title}</Text>
      {actionLabel && onAction ? (
        <Pressable onPress={onAction} hitSlop={8}>
          <Text
            style={[
              styles.action,
              { color: palette.isDark ? palette.primaryLight : palette.primary },
            ]}
          >
            {actionLabel}
          </Text>
        </Pressable>
      ) : null}
    </View>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  row: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    marginTop: Layout.sectionGap,
    marginBottom: Spacing.sm,
  },
  title: {
    fontSize: 17,
    fontWeight: '700' as const,
    color: palette.text,
  },
  action: {
    fontSize: 14,
    fontWeight: '700' as const,
    color: palette.primary,
  },
});
