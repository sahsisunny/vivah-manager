import React from 'react';
import { Pressable, StyleSheet, View, ViewStyle } from 'react-native';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

interface CardProps {
  children: React.ReactNode;
  onPress?: () => void;
  style?: ViewStyle;
  accentColor?: string;
  padded?: boolean;
}

export function Card({ children, onPress, style, accentColor, padded = true }: CardProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const content = (
    <View
      style={[
        styles.card,
        padded && styles.padded,
        accentColor ? { borderLeftWidth: 4, borderLeftColor: accentColor } : null,
        style,
      ]}
    >
      {children}
    </View>
  );

  if (onPress) {
    return (
      <Pressable
        onPress={onPress}
        style={({ pressed }) => [pressed && styles.pressed]}
        android_ripple={{ color: palette.primarySoft }}
      >
        {content}
      </Pressable>
    );
  }

  return content;
}

const makeStyles = (palette: ThemePalette) => ({
  card: {
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
    ...Shadows.card,
  },
  padded: {
    padding: Spacing.lg,
  },
  pressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
});
