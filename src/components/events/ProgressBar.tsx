import React from 'react';
import { Text, View, ViewStyle } from 'react-native';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';

interface ProgressBarProps {
  done: number;
  total: number;
  label?: string;
  emptyLabel?: string;
  tone?: 'auto' | 'primary' | 'success' | 'warning';
  compact?: boolean;
  showStatusChip?: boolean;
  completedStatus?: boolean;
  style?: ViewStyle;
}

/**
 * Reusable progress bar for overall wedding completion and pre-event action-item readiness.
 */
export function ProgressBar({
  done,
  total,
  label,
  emptyLabel = 'No items yet',
  tone = 'auto',
  compact = false,
  showStatusChip = false,
  completedStatus = false,
  style,
}: ProgressBarProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const pct = total > 0 ? Math.min(100, Math.round((done / total) * 100)) : 0;
  const isReady = total > 0 && done >= total;

  let fillColor = palette.primary;
  if (tone === 'success' || (tone === 'auto' && isReady)) {
    fillColor = palette.success;
  } else if (tone === 'warning' || (tone === 'auto' && total > 0 && done < total)) {
    fillColor = done === 0 ? palette.textMuted : palette.accent;
  }

  let chipText = '';
  let chipBg = palette.surfaceAlt;
  let chipFg = palette.textSecondary;

  if (showStatusChip) {
    if (completedStatus) {
      chipText = 'Event Done';
      chipBg = palette.successSoft;
      chipFg = palette.success;
    } else if (total === 0) {
      chipText = 'Add Prep';
      chipBg = palette.surfaceAlt;
      chipFg = palette.textMuted;
    } else if (isReady) {
      chipText = 'Ready';
      chipBg = palette.successSoft;
      chipFg = palette.success;
    } else {
      chipText = `${pct}% Prep`;
      chipBg = palette.warningSoft;
      chipFg = palette.warning;
    }
  }

  return (
    <View style={[styles.wrap, compact && styles.wrapCompact, style]}>
      {label || showStatusChip ? (
        <View style={styles.headerRow}>
          <Text style={[styles.label, compact && styles.labelCompact]} numberOfLines={1}>
            {total === 0
              ? label
                ? `${label}: ${emptyLabel}`
                : emptyLabel
              : `${label ?? 'Progress'}: ${done}/${total} (${pct}%)`}
          </Text>
          {showStatusChip ? (
            <View style={[styles.chip, { backgroundColor: chipBg }]}>
              <Text style={[styles.chipText, { color: chipFg }]}>{chipText}</Text>
            </View>
          ) : null}
        </View>
      ) : null}

      <View style={[styles.track, compact && styles.trackCompact]}>
        <View
          style={[
            styles.fill,
            {
              width: `${pct}%`,
              backgroundColor: fillColor,
            },
          ]}
        />
      </View>
    </View>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  wrap: {
    gap: 5,
  },
  wrapCompact: {
    gap: 3,
  },
  headerRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: Spacing.sm,
  },
  label: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700' as const,
    color: palette.textSecondary,
  },
  labelCompact: {
    fontSize: 11,
  },
  chip: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.pill,
  },
  chipText: {
    fontSize: 10,
    fontWeight: '800' as const,
  },
  track: {
    height: 8,
    borderRadius: Radius.pill,
    backgroundColor: palette.surfaceAlt,
    overflow: 'hidden' as const,
  },
  trackCompact: {
    height: 6,
  },
  fill: {
    height: '100%' as const,
    borderRadius: Radius.pill,
  },
});

