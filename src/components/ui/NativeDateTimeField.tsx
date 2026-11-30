import React, { useState } from 'react';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker, {
  DateTimePickerEvent,
} from '@react-native-community/datetimepicker';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Colors, Radius, Spacing } from '@/theme/tokens';
import { useThemePalette } from '@/stores/useAppStore';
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

const styles = StyleSheet.create({
  container: {
    marginBottom: Spacing.md,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: Colors.textSecondary,
    marginBottom: 6,
  },
  iosRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 48,
  },
  iosPicker: {
    flex: 1,
  },
  androidBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    backgroundColor: Colors.surface,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    minHeight: 48,
  },
  androidText: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.text,
  },
});

