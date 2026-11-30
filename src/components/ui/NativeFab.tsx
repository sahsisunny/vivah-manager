import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Shadows } from '@/theme/tokens';
import { useThemePalette } from '@/stores/useAppStore';

interface NativeFabProps {
  icon?: keyof typeof MaterialCommunityIcons.glyphMap;
  onPress: () => void;
  accessibilityLabel?: string;
  inTab?: boolean;
}

export function NativeFab({
  icon = 'plus',
  onPress,
  accessibilityLabel = 'Add',
  inTab = false,
}: NativeFabProps) {
  const insets = useSafeAreaInsets();
  const palette = useThemePalette();
  const bottom = inTab
    ? Math.max(insets.bottom, 12) + 14
    : Math.max(insets.bottom, 12) + 10;

  return (
    <Pressable
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      android_ripple={{ color: '#FFFFFF44', borderless: false }}
      style={({ pressed }) => [
        styles.fab,
        { bottom, backgroundColor: palette.primary },
        pressed && styles.pressed,
      ]}
    >
      <MaterialCommunityIcons name={icon} size={26} color={Colors.textInverse} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  fab: {
    position: 'absolute',
    right: 18,
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: Colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 100,
    ...Shadows.elevated,
    elevation: 8,
  },
  pressed: {
    opacity: 0.9,
    transform: [{ scale: 0.96 }],
  },
});
