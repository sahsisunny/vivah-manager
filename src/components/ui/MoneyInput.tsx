import React, { useMemo } from 'react';
import { Text, TextInput, View } from 'react-native';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { formatIndianNumber } from '@/utils/money';
import { amountInWords } from '@/utils/amountInWords';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

interface MoneyInputProps {
  label: string;
  valueRupeesText: string;
  onChangeRupeesText: (text: string) => void;
  placeholder?: string;
  error?: string;
}

export function MoneyInput({
  label,
  valueRupeesText,
  onChangeRupeesText,
  placeholder = '0',
  error,
}: MoneyInputProps) {
  const lang = useAppStore((s) => s.lang);
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const numericValue = useMemo(() => {
    const cleaned = valueRupeesText.replace(/[^0-9]/g, '');
    return cleaned ? parseInt(cleaned, 10) : 0;
  }, [valueRupeesText]);

  const handleChange = (text: string) => {
    const digitsOnly = text.replace(/[^0-9]/g, '');
    onChangeRupeesText(digitsOnly);
  };

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      <View style={[styles.inputRow, error ? styles.inputError : null]}>
        <Text style={styles.currency}>₹</Text>
        <TextInput
          style={styles.input}
          value={valueRupeesText}
          onChangeText={handleChange}
          keyboardType="number-pad"
          placeholder={placeholder}
          placeholderTextColor={palette.textMuted}
        />
        {numericValue > 0 && (
          <Text style={styles.groupedPreview}>
            ₹{formatIndianNumber(numericValue)}
          </Text>
        )}
      </View>
      <Text style={styles.words}>
        {numericValue > 0 ? amountInWords(numericValue, lang) : ''}
      </Text>
      {error ? <Text style={styles.errorText}>{error}</Text> : null}
    </View>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  container: {
    marginBottom: Spacing.md,
  },
  label: {
    fontSize: 14,
    fontWeight: '600' as const,
    color: palette.textSecondary,
    marginBottom: 6,
  },
  inputRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    backgroundColor: palette.surface,
    borderWidth: 1.5,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 52,
  },
  inputError: {
    borderColor: palette.danger,
  },
  currency: {
    fontSize: 20,
    fontWeight: '700' as const,
    color: palette.primary,
    marginRight: Spacing.sm,
  },
  input: {
    flex: 1,
    fontSize: 20,
    fontWeight: '700' as const,
    color: palette.text,
    paddingVertical: Spacing.sm,
  },
  groupedPreview: {
    fontSize: 13,
    fontWeight: '600' as const,
    color: palette.accent,
    backgroundColor: palette.accentSoft,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radius.sm,
  },
  words: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 4,
    fontStyle: 'italic' as const,
    minHeight: 16,
  },
  errorText: {
    fontSize: 12,
    color: palette.danger,
    marginTop: 2,
  },
});
