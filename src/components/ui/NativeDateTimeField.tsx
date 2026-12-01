import React, { useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { formatDateShort, formatTime } from '@/utils/dates';

interface NativeDateTimeFieldProps {
  label: string;
  valueMs: number;
  mode?: 'date' | 'time';
  onChangeMs: (nextMs: number) => void;
}

export function NativeDateTimeField({
  label,
  valueMs,
  mode = 'date',
  onChangeMs,
}: NativeDateTimeFieldProps) {
  const [show, setShow] = useState(false);
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const handleChange = (event: DateTimePickerEvent, selected?: Date) => {
    if (Platform.OS === 'android') {
      setShow(false);
    }
    if (event.type === 'set' && selected) {
      onChangeMs(selected.getTime());
    }
  };

  const displayText =
    mode === 'time' ? formatTime(valueMs) : formatDateShort(valueMs);

  return (
    <View style={styles.container}>
      <Text style={styles.label}>{label}</Text>
      {Platform.OS === 'ios' ? (
        <View style={styles.iosRow}>
          <MaterialCommunityIcons
            name={mode === 'time' ? 'clock-outline' : 'calendar-outline'}
            size={18}
            color={palette.primary}
          />
          <DateTimePicker
            value={new Date(valueMs)}
            mode={mode}
            display="compact"
            locale="en_US"
            themeVariant={palette.isDark ? 'dark' : 'light'}
            onChange={handleChange}
            accentColor={palette.primary}
            style={styles.iosPicker}
          />
        </View>
      ) : (
        <>
          <Pressable
            onPress={() => setShow(true)}
            android_ripple={{ color: palette.primarySoft }}
            style={styles.androidBtn}
          >
            <MaterialCommunityIcons
              name={mode === 'time' ? 'clock-outline' : 'calendar-outline'}
              size={18}
              color={palette.primary}
            />
            <Text style={styles.androidText}>{displayText}</Text>
          </Pressable>
          {show ? (
            <DateTimePicker
              value={new Date(valueMs)}
              mode={mode}
              display="default"
              is24Hour={false}
              onChange={handleChange}
            />
          ) : null}
        </>
      )}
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
  iosRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 46,
  },
  iosPicker: {
    flex: 1,
  },
  androidBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: Spacing.sm,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 46,
  },
  androidText: {
    fontSize: 15,
    fontWeight: '600' as const,
    color: palette.text,
  },
});
