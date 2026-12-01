import React from 'react';
import { ActivityIndicator, Pressable, Text, ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Layout, Radius, Spacing } from '@/theme/tokens';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

type Variant = 'primary' | 'secondary' | 'outline' | 'danger' | 'ghost';

interface ButtonProps {
  title: string;
  onPress: () => void;
  variant?: Variant;
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  loading?: boolean;
  disabled?: boolean;
  style?: ViewStyle;
  compact?: boolean;
}

export function Button({
  title,
  onPress,
  variant = 'primary',
  icon,
  loading = false,
  disabled = false,
  style,
  compact = false,
}: ButtonProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const isDisabled = disabled || loading;

  const outlineColor = palette.isDark ? palette.primaryLight : palette.primary;

  const bgMap: Record<Variant, string> = {
    primary: palette.primary,
    secondary: palette.accent,
    outline: 'transparent',
    danger: palette.danger,
    ghost: 'transparent',
  };

  const textMap: Record<Variant, string> = {
    primary: palette.textInverse,
    secondary: palette.textInverse,
    outline: outlineColor,
    danger: palette.textInverse,
    ghost: outlineColor,
  };

  return (
    <Pressable
      onPress={onPress}
      disabled={isDisabled}
      style={({ pressed }) => [
        styles.base,
        compact ? styles.compact : styles.regular,
        {
          backgroundColor: bgMap[variant],
          borderColor: variant === 'outline' ? outlineColor : 'transparent',
          borderWidth: variant === 'outline' ? 1.5 : 0,
          opacity: isDisabled ? 0.5 : pressed ? 0.85 : 1,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={textMap[variant]} size="small" />
      ) : (
        <>
          {icon && (
            <MaterialCommunityIcons
              name={icon}
              size={compact ? 17 : 20}
              color={textMap[variant]}
            />
          )}
          <Text
            style={[
              styles.label,
              compact && styles.compactLabel,
              { color: textMap[variant] },
            ]}
            numberOfLines={1}
          >
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const makeStyles = () => ({
  base: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: Spacing.sm,
    borderRadius: Radius.md,
  },
  regular: {
    minHeight: Layout.buttonHeight,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
  },
  compact: {
    minHeight: Layout.buttonCompactHeight,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  label: {
    fontSize: 15,
    fontWeight: '700' as const,
    letterSpacing: 0.2,
  },
  compactLabel: {
    fontSize: 13,
  },
});
