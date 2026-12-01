import React from 'react';
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  ModalProps,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Spacing } from '@/theme/tokens';
import { useThemePalette } from '@/stores/useAppStore';

interface KeyboardModalProps extends Omit<ModalProps, 'children'> {
  children: React.ReactNode;
  align?: 'bottom' | 'center';
  onClose?: () => void;
}

/**
 * Drop-in replacement for React Native <Modal> that keeps focused inputs
 * above the soft keyboard on both iOS and Android, and supports swipe-to-dismiss.
 */
export function KeyboardModal({
  children,
  align = 'bottom',
  onClose,
  visible,
  transparent = true,
  animationType = 'slide',
  onRequestClose,
  ...rest
}: KeyboardModalProps) {
  const palette = useThemePalette();
  const insets = useSafeAreaInsets();
  return (
    <Modal
      visible={visible}
      transparent={transparent}
      animationType={animationType}
      onRequestClose={onRequestClose ?? onClose}
      {...rest}
    >
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View
          style={[
            styles.overlay,
            { backgroundColor: palette.overlay },
            align === 'center' ? styles.center : styles.bottom,
          ]}
        >
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              Keyboard.dismiss();
              onClose?.();
            }}
          />
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={[
              styles.scrollContent,
              align === 'center'
                ? styles.center
                : [styles.bottom, { paddingBottom: Math.max(insets.bottom, Spacing.sm) }],
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode={Platform.OS === 'ios' ? 'interactive' : 'on-drag'}
            automaticallyAdjustKeyboardInsets
            showsVerticalScrollIndicator={false}
            bounces={false}
          >
            {children}
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  overlay: {
    flex: 1,
    backgroundColor: 'rgba(28, 25, 23, 0.45)',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
  },
  bottom: {
    justifyContent: 'flex-end',
  },
  center: {
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
});

