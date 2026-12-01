import React, { useRef } from 'react';
import {
  GestureResponderEvent,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Layout, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { SacredBackground } from './SacredBackground';

interface ScreenContainerProps {
  children: React.ReactNode;
  scroll?: boolean;
  safeTop?: boolean;
  headerTitle?: string;
  style?: ViewStyle;
  contentStyle?: ViewStyle;
}

export function ScreenContainer({
  children,
  scroll = false,
  safeTop = false,
  headerTitle,
  style,
  contentStyle,
}: ScreenContainerProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const touchStartY = useRef<number | null>(null);
  const touchStartX = useRef<number | null>(null);

  const edges = safeTop
    ? (['top', 'left', 'right'] as const)
    : (['left', 'right'] as const);

  const scrollBottomPad = safeTop
    ? Math.max(insets.bottom, Spacing.lg) + 104
    : Math.max(insets.bottom, Spacing.lg) + Layout.stackBottom;
  const viewBottomPad = safeTop ? 0 : insets.bottom;

  const handleTouchStart = (e: GestureResponderEvent) => {
    touchStartY.current = e.nativeEvent.pageY;
    touchStartX.current = e.nativeEvent.pageX;
  };

  const handleTouchMove = (e: GestureResponderEvent) => {
    if (touchStartY.current === null || touchStartX.current === null) return;
    const dy = e.nativeEvent.pageY - touchStartY.current;
    const dx = e.nativeEvent.pageX - touchStartX.current;
    if (dy > 45 && Math.abs(dy) > Math.abs(dx) * 1.2) {
      Keyboard.dismiss();
      touchStartY.current = null;
      touchStartX.current = null;
    }
  };

  return (
    <SafeAreaView
      style={[styles.safe, { backgroundColor: palette.background }, style]}
      edges={edges}
      onTouchStart={handleTouchStart}
      onTouchMove={handleTouchMove}
    >
      <SacredBackground />
      {headerTitle ? (
        <View style={styles.header}>
          <Text style={styles.headerTitle}>{headerTitle}</Text>
        </View>
      ) : null}
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        keyboardVerticalOffset={safeTop ? 0 : Platform.OS === 'ios' ? 88 : 20}
      >
        {scroll ? (
          <ScrollView
            style={styles.flex}
            contentContainerStyle={[
              styles.scrollContent,
              contentStyle,
              { paddingBottom: scrollBottomPad },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
          >
            {children}
          </ScrollView>
        ) : (
          <View
            style={[
              styles.flex,
              styles.padded,
              contentStyle,
              viewBottomPad > 0 ? { paddingBottom: viewBottomPad } : null,
            ]}
          >
            {children}
          </View>
        )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  safe: {
    flex: 1,
  },
  flex: {
    flex: 1,
  },
  header: {
    paddingHorizontal: Layout.screenPadding,
    paddingTop: Spacing.xs,
    paddingBottom: Spacing.sm,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: '800' as const,
    color: palette.text,
    letterSpacing: -0.3,
  },
  padded: {
    paddingHorizontal: Layout.screenPadding,
    paddingTop: Spacing.sm,
  },
  scrollContent: {
    paddingHorizontal: Layout.screenPadding,
    paddingTop: Spacing.sm,
    paddingBottom: Layout.stackBottom,
  },
});
