import React from 'react';
import {
  NativeSyntheticEvent,
  Platform,
  StyleSheet,
  View,
  ViewStyle,
} from 'react-native';
import RawSegmentedControl from '@react-native-segmented-control/segmented-control';
import { Spacing } from '@/theme/tokens';
import { useThemePalette } from '@/stores/useAppStore';

interface SegmentedControlEvent {
  selectedSegmentIndex: number;
}

const SegmentedControl = RawSegmentedControl as unknown as React.ComponentType<{
  values: string[];
  selectedIndex: number;
  onChange: (event: NativeSyntheticEvent<SegmentedControlEvent>) => void;
  tintColor?: string;
  backgroundColor?: string;
  appearance?: 'light' | 'dark';
  fontStyle?: { color?: string; fontWeight?: string; fontSize?: number };
  activeFontStyle?: { color?: string; fontWeight?: string; fontSize?: number };
  style?: ViewStyle;
}>;

interface NativeSegmentedControlProps {
  values: string[];
  selectedIndex: number;
  onChange: (index: number) => void;
}

export function NativeSegmentedControl({
  values,
  selectedIndex,
  onChange,
}: NativeSegmentedControlProps) {
  const palette = useThemePalette();
  return (
    <View style={styles.wrap}>
      <SegmentedControl
        values={values}
        selectedIndex={selectedIndex}
        onChange={(event) => onChange(event.nativeEvent.selectedSegmentIndex)}
        appearance={palette.isDark ? 'dark' : 'light'}
        tintColor={Platform.OS === 'ios' ? palette.surface : palette.primary}
        backgroundColor={palette.surfaceAlt}
        fontStyle={{ color: palette.textSecondary, fontWeight: '600', fontSize: 13 }}
        activeFontStyle={{
          color: Platform.OS === 'ios' ? (palette.isDark ? palette.primaryLight : palette.primary) : palette.textInverse,
          fontWeight: '700',
          fontSize: 13,
        }}
        style={styles.control}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: Spacing.md,
  },
  control: {
    height: 36,
  },
});
