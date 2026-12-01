import React, { useEffect, useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { NativeDateTimeField } from '@/components/ui/NativeDateTimeField';
import { Button } from '@/components/ui/Button';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import {
  buildScheduleDays,
  WeddingScheduleRange,
} from '@/repositories/eventRepo';
import { addDaysMs, formatDateShort, getStartOfDayMs } from '@/utils/dates';

interface ScheduleRangeModalProps {
  visible: boolean;
  initialRange: WeddingScheduleRange | null;
  defaultAnchorMs?: number | null;
  onClose: () => void;
  onSave: (range: WeddingScheduleRange) => Promise<void>;
}

const BUFFER_PRESETS = [0, 1, 2, 3];

export function ScheduleRangeModal({
  visible,
  initialRange,
  defaultAnchorMs,
  onClose,
  onSave,
}: ScheduleRangeModalProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const [coreStartMs, setCoreStartMs] = useState<number>(Date.now());
  const [coreEndMs, setCoreEndMs] = useState<number>(Date.now());
  const [bufferBeforeDays, setBufferBeforeDays] = useState<number>(2);
  const [bufferAfterDays, setBufferAfterDays] = useState<number>(2);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!visible) return;
    if (initialRange) {
      setCoreStartMs(initialRange.coreStartMs);
      setCoreEndMs(initialRange.coreEndMs);
      setBufferBeforeDays(initialRange.bufferBeforeDays);
      setBufferAfterDays(initialRange.bufferAfterDays);
    } else {
      const anchor = getStartOfDayMs(defaultAnchorMs ?? Date.now());
      // Typical 4-day wedding span ending on Vivah date (e.g. 18th to 21st)
      setCoreStartMs(addDaysMs(anchor, -3));
      setCoreEndMs(anchor);
      setBufferBeforeDays(2);
      setBufferAfterDays(2);
    }
  }, [visible, initialRange, defaultAnchorMs]);

  const previewDays = useMemo(
    () =>
      buildScheduleDays({
        coreStartMs,
        coreEndMs: Math.max(coreStartMs, coreEndMs),
        bufferBeforeDays,
        bufferAfterDays,
      }),
    [coreStartMs, coreEndMs, bufferBeforeDays, bufferAfterDays]
  );

  const coreDayCount = previewDays.filter((d) => !d.isBuffer).length;
  const fullStart = previewDays[0];
  const fullEnd = previewDays[previewDays.length - 1];

  const handleSave = async () => {
    setSaving(true);
    try {
      await onSave({
        coreStartMs,
        coreEndMs: Math.max(coreStartMs, coreEndMs),
        bufferBeforeDays,
        bufferAfterDays,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardModal visible={visible} onClose={onClose} align="bottom">
      <View style={styles.card}>
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.title}>Wedding Event Date Range</Text>
            <Text style={styles.sub}>
              Pick your main ritual dates (e.g. Tilak 18th to Baraat 21st) plus extra prep/post buffer days.
            </Text>
          </View>
          <Pressable onPress={onClose} hitSlop={8}>
            <MaterialCommunityIcons name="close" size={22} color={palette.textSecondary} />
          </Pressable>
        </View>

        <View style={styles.datesRow}>
          <View style={{ flex: 1 }}>
            <NativeDateTimeField
              label="First Ritual Date"
              valueMs={coreStartMs}
              mode="date"
              onChangeMs={(nextMs) => {
                const normalized = getStartOfDayMs(nextMs);
                setCoreStartMs(normalized);
                if (coreEndMs < normalized) {
                  setCoreEndMs(normalized);
                }
              }}
            />
          </View>
          <View style={{ flex: 1 }}>
            <NativeDateTimeField
              label="Last Ritual Date"
              valueMs={coreEndMs}
              mode="date"
              onChangeMs={(nextMs) => {
                const normalized = getStartOfDayMs(nextMs);
                setCoreEndMs(Math.max(coreStartMs, normalized));
              }}
            />
          </View>
        </View>

        <Text style={styles.sectionLabel}>Extra Buffer Days (Before & After)</Text>
        <View style={styles.presetRow}>
          {BUFFER_PRESETS.map((n) => {
            const active = bufferBeforeDays === n && bufferAfterDays === n;
            return (
              <Pressable
                key={n}
                onPress={() => {
                  setBufferBeforeDays(n);
                  setBufferAfterDays(n);
                }}
                style={[styles.presetChip, active && styles.presetChipActive]}
              >
                <Text
                  style={[
                    styles.presetChipText,
                    active && styles.presetChipTextActive,
                  ]}
                >
                  {n === 0 ? 'None (0d)' : `±${n} Day${n > 1 ? 's' : ''}`}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <View style={styles.stepperRow}>
          <View style={styles.stepperBox}>
            <Text style={styles.stepperLabel}>Days Before</Text>
            <View style={styles.stepperControls}>
              <Pressable
                onPress={() => setBufferBeforeDays((v) => Math.max(0, v - 1))}
                style={styles.stepBtn}
              >
                <MaterialCommunityIcons name="minus" size={16} color={palette.text} />
              </Pressable>
              <Text style={styles.stepVal}>{bufferBeforeDays}d</Text>
              <Pressable
                onPress={() => setBufferBeforeDays((v) => Math.min(7, v + 1))}
                style={styles.stepBtn}
              >
                <MaterialCommunityIcons name="plus" size={16} color={palette.text} />
              </Pressable>
            </View>
          </View>

          <View style={styles.stepperBox}>
            <Text style={styles.stepperLabel}>Days After</Text>
            <View style={styles.stepperControls}>
              <Pressable
                onPress={() => setBufferAfterDays((v) => Math.max(0, v - 1))}
                style={styles.stepBtn}
              >
                <MaterialCommunityIcons name="minus" size={16} color={palette.text} />
              </Pressable>
              <Text style={styles.stepVal}>{bufferAfterDays}d</Text>
              <Pressable
                onPress={() => setBufferAfterDays((v) => Math.min(7, v + 1))}
                style={styles.stepBtn}
              >
                <MaterialCommunityIcons name="plus" size={16} color={palette.text} />
              </Pressable>
            </View>
          </View>
        </View>

        <View style={styles.previewBox}>
          <Text style={styles.previewTitle}>
            Core: {formatDateShort(coreStartMs)} – {formatDateShort(coreEndMs)} ({coreDayCount}{' '}
            {coreDayCount === 1 ? 'Day' : 'Days'})
          </Text>
          {fullStart && fullEnd ? (
            <Text style={styles.previewSub}>
              Full Day-Wise Planner: {fullStart.shortDate} – {fullEnd.shortDate} (
              {previewDays.length} Days total)
            </Text>
          ) : null}
        </View>

        <View style={styles.footer}>
          <Button
            title="Cancel"
            variant="outline"
            compact
            onPress={onClose}
            style={{ flex: 1 }}
          />
          <Button
            title="Save Date Range"
            icon="calendar-check"
            compact
            loading={saving}
            onPress={handleSave}
            style={{ flex: 1.4 }}
          />
        </View>
      </View>
    </KeyboardModal>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  card: {
    backgroundColor: palette.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    gap: Spacing.sm,
    ...Shadows.elevated,
  },
  header: {
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
    gap: Spacing.md,
    marginBottom: Spacing.xs,
  },
  title: {
    fontSize: 18,
    fontWeight: '800' as const,
    color: palette.text,
  },
  sub: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  datesRow: {
    flexDirection: 'row' as const,
    gap: Spacing.sm,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: palette.textSecondary,
    marginTop: Spacing.xs,
  },
  presetRow: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    gap: Spacing.xs,
  },
  presetChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    backgroundColor: palette.surface,
  },
  presetChipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  presetChipText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: palette.textSecondary,
  },
  presetChipTextActive: {
    color: palette.textInverse,
  },
  stepperRow: {
    flexDirection: 'row' as const,
    gap: Spacing.sm,
    marginTop: 2,
  },
  stepperBox: {
    flex: 1,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    backgroundColor: palette.surface,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: palette.border,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 8,
  },
  stepperLabel: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: palette.textSecondary,
  },
  stepperControls: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
  },
  stepBtn: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: palette.surfaceAlt,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
  stepVal: {
    fontSize: 13,
    fontWeight: '800' as const,
    color: palette.text,
    minWidth: 22,
    textAlign: 'center' as const,
  },
  previewBox: {
    backgroundColor: palette.primarySoft,
    borderRadius: Radius.md,
    padding: Spacing.md,
    gap: 2,
    marginTop: Spacing.xs,
  },
  previewTitle: {
    fontSize: 13,
    fontWeight: '800' as const,
    color: palette.isDark ? palette.primaryLight : palette.primary,
  },
  previewSub: {
    fontSize: 12,
    color: palette.textSecondary,
  },
  footer: {
    flexDirection: 'row' as const,
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
});

