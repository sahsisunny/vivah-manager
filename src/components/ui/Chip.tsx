import React from 'react';
import { Pressable, Text, ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Layout, Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

interface ChipProps {
  label: string;
  selected?: boolean;
  onPress: () => void;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  dashed?: boolean;
  style?: ViewStyle;
}

/**
 * Standardized pill filter / selector chip used across lists, filters, and modals.
 */
export function Chip({
  label,
  selected = false,
  onPress,
  icon,
  dashed = false,
  style,
}: ChipProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const fg = selected
    ? palette.textInverse
    : dashed
      ? palette.primary
      : palette.textSecondary;

  return (
    <Pressable
      onPress={onPress}
      android_ripple={{ color: palette.primarySoft }}
      style={({ pressed }) => [
        styles.chip,
        dashed && styles.dashed,
        selected && styles.selected,
        pressed && styles.pressed,
        style,
      ]}
    >
      {icon ? <MaterialCommunityIcons name={icon} size={15} color={fg} /> : null}
      <Text style={[styles.label, { color: fg }]} numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  chip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    alignSelf: 'flex-start' as const,
    gap: Layout.tightGap,
    minHeight: Layout.chipHeight,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
  },
  dashed: {
    borderStyle: 'dashed' as const,
    borderColor: palette.primary,
  },
  selected: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  pressed: {
    opacity: 0.85,
  },
  label: {
    fontSize: 13,
    fontWeight: '700' as const,
  },
});

