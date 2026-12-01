import React, { useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

interface PinLockModalProps {
  visible: boolean;
  title?: string;
  subtitle?: string;
  onVerify: (pin: string) => Promise<boolean>;
  onBiometric?: () => Promise<boolean>;
  onSuccess: () => void;
  onCancel?: () => void;
}

export function PinLockModal({
  visible,
  title = 'Enter App PIN',
  subtitle = 'Unlock Vivah Manager',
  onVerify,
  onBiometric,
  onSuccess,
  onCancel,
}: PinLockModalProps) {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const handleDigit = async (d: string) => {
    setError('');
    if (pin.length >= 6) return;
    const next = pin + d;
    setPin(next);
    if (next.length >= 4) {
      const ok = await onVerify(next);
      if (ok) {
        setPin('');
        onSuccess();
      } else if (next.length === 6) {
        setError('Incorrect PIN');
        setPin('');
      }
    }
  };

  const handleSubmit = async () => {
    if (pin.length < 4) return;
    const ok = await onVerify(pin);
    if (ok) {
      setPin('');
      onSuccess();
    } else {
      setError('Incorrect PIN');
      setPin('');
    }
  };

  return (
    <Modal visible={visible} animationType="fade" transparent={false}>
      <View style={styles.container}>
        <View style={styles.iconCircle}>
          <MaterialCommunityIcons name="lock-outline" size={34} color={palette.primary} />
        </View>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.subtitle}>{subtitle}</Text>

        <View style={styles.dotsRow}>
          {[0, 1, 2, 3, 4, 5].map((idx) => (
            <View
              key={idx}
              style={[
                styles.dot,
                idx < pin.length ? styles.dotFilled : null,
              ]}
            />
          ))}
        </View>

        {error ? <Text style={styles.error}>{error}</Text> : <View style={{ height: 20 }} />}

        <View style={styles.keypad}>
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <Pressable key={d} style={styles.key} onPress={() => handleDigit(d)}>
              <Text style={styles.keyText}>{d}</Text>
            </Pressable>
          ))}
          <Pressable
            style={styles.key}
            onPress={async () => {
              if (onBiometric) {
                const ok = await onBiometric();
                if (ok) onSuccess();
              }
            }}
          >
            {onBiometric ? (
              <MaterialCommunityIcons name="fingerprint" size={28} color={palette.primary} />
            ) : null}
          </Pressable>
          <Pressable style={styles.key} onPress={() => handleDigit('0')}>
            <Text style={styles.keyText}>0</Text>
          </Pressable>
          <Pressable
            style={styles.key}
            onPress={() => setPin((p) => p.slice(0, -1))}
          >
            <MaterialCommunityIcons name="backspace-outline" size={24} color={palette.textSecondary} />
          </Pressable>
        </View>

        <View style={styles.footerRow}>
          {onCancel ? (
            <Pressable onPress={onCancel} style={styles.footerBtn}>
              <Text style={styles.cancelText}>Cancel</Text>
            </Pressable>
          ) : null}
          {pin.length >= 4 ? (
            <Pressable onPress={handleSubmit} style={styles.unlockBtn}>
              <Text style={styles.unlockText}>Unlock</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
    </Modal>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  container: {
    flex: 1,
    backgroundColor: palette.background,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    padding: Spacing.xl,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: palette.primarySoft,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    marginBottom: Spacing.md,
  },
  title: { fontSize: 22, fontWeight: '800' as const, color: palette.text },
  subtitle: { fontSize: 14, color: palette.textSecondary, marginTop: 4 },
  dotsRow: {
    flexDirection: 'row' as const,
    gap: 12,
    marginTop: Spacing.xl,
    marginBottom: Spacing.sm,
  },
  dot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: palette.primary,
  },
  dotFilled: {
    backgroundColor: palette.primary,
  },
  error: { color: palette.danger, fontSize: 13, fontWeight: '600' as const, height: 20 },
  keypad: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    width: 264,
    justifyContent: 'center' as const,
    gap: 14,
    marginTop: Spacing.lg,
  },
  key: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  keyText: { fontSize: 24, fontWeight: '700' as const, color: palette.text },
  footerRow: { flexDirection: 'row' as const, gap: 16, marginTop: Spacing.xl },
  footerBtn: { padding: Spacing.md },
  cancelText: { color: palette.textSecondary, fontWeight: '600' as const, fontSize: 15 },
  unlockBtn: {
    backgroundColor: palette.primary,
    paddingHorizontal: Spacing.xl,
    paddingVertical: Spacing.md,
    borderRadius: Radius.pill,
  },
  unlockText: { color: palette.textInverse, fontWeight: '700' as const, fontSize: 15 },
});
