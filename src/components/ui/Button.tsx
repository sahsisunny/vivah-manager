import React from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, ViewStyle } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Radius, Spacing } from '@/theme/tokens';
import { useThemePalette } from '@/stores/useAppStore';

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
  const isDisabled = disabled || loading;

  const bgMap: Record<Variant, string> = {
    primary: palette.primary,
    secondary: palette.accent,
    outline: 'transparent',
    danger: Colors.danger,
    ghost: 'transparent',
  };

  const textMap: Record<Variant, string> = {
    primary: Colors.textInverse,
    secondary: Colors.textInverse,
    outline: palette.primary,
    danger: Colors.textInverse,
    ghost: palette.primary,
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
          borderColor: variant === 'outline' ? palette.primary : 'transparent',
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
              size={compact ? 18 : 20}
              color={textMap[variant]}
              style={styles.icon}
            />
          )}
          <Text style={[styles.label, compact && styles.compactLabel, { color: textMap[variant] }]}>
            {title}
          </Text>
        </>
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.md,
  },
  regular: {
    minHeight: 48,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
  },
  compact: {
    minHeight: 40,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  icon: {
    marginRight: Spacing.sm,
  },
  label: {
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.2,
  },
  compactLabel: {
    fontSize: 14,
  },
});

