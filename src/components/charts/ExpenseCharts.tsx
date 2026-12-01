import React, { useMemo, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Circle, G, Rect } from 'react-native-svg';
import { Radius, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { formatRupees } from '@/utils/money';
import type { CategoryBreakdownItem, ExpenseWithPayments } from '@/repositories/expenseRepo';

const CHART_PALETTE = [
  '#9F1239', // Sindoor Crimson
  '#D97706', // Marigold Gold
  '#0D9488', // Peacock Teal
  '#4F46E5', // Royal Indigo
  '#16A34A', // Mehendi Green
  '#DB2777', // Rani Pink
  '#EA580C', // Vermilion Orange
  '#64748B', // Slate
];

interface DonutSlice {
  key: string;
  label: string;
  valuePaise: number;
  paidPaise: number;
  color: string;
  pct: number;
}

interface ExpenseDonutChartProps {
  categories: CategoryBreakdownItem[];
  title?: string;
  compact?: boolean;
}

export function ExpenseDonutChart({
  categories,
  title = 'Expense Breakdown by Type',
  compact = false,
}: ExpenseDonutChartProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);

  const { slices, totalPaise } = useMemo(() => {
    const active = categories
      .filter((c) => c.committedPaise > 0)
      .sort((a, b) => b.committedPaise - a.committedPaise);

    const total = active.reduce((s, c) => s + c.committedPaise, 0);
    if (total === 0) return { slices: [] as DonutSlice[], totalPaise: 0 };

    const top = active.slice(0, 6);
    const rest = active.slice(6);

    const mapped: DonutSlice[] = top.map((c, idx) => ({
      key: c.categoryId ?? c.name,
      label: c.name,
      valuePaise: c.committedPaise,
      paidPaise: c.paidPaise,
      color: CHART_PALETTE[idx % CHART_PALETTE.length],
      pct: Math.round((c.committedPaise / total) * 100),
    }));

    if (rest.length > 0) {
      const restCommitted = rest.reduce((s, c) => s + c.committedPaise, 0);
      const restPaid = rest.reduce((s, c) => s + c.paidPaise, 0);
      mapped.push({
        key: '__other__',
        label: `Other (${rest.length})`,
        valuePaise: restCommitted,
        paidPaise: restPaid,
        color: CHART_PALETTE[7],
        pct: Math.round((restCommitted / total) * 100),
      });
    }

    return { slices: mapped, totalPaise: total };
  }, [categories]);

  const selected = useMemo(
    () => slices.find((s) => s.key === selectedKey) ?? null,
    [slices, selectedKey]
  );

  if (slices.length === 0) {
    return (
      <View style={styles.emptyBox}>
        <Text style={styles.emptyText}>Add expenses to see category chart</Text>
      </View>
    );
  }

  const size = compact ? 164 : 196;
  const strokeWidth = compact ? 24 : 28;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const cx = size / 2;
  const cy = size / 2;

  let cumulativeFraction = 0;

  return (
    <View style={styles.wrapper}>
      {title ? <Text style={styles.chartTitle}>{title}</Text> : null}
      <View style={[styles.donutRow, compact && styles.donutRowCompact]}>
        <View style={[styles.svgBox, { width: size, height: size }]}>
          <Svg width={size} height={size}>
            <G rotation="-90" origin={`${cx}, ${cy}`}>
              <Circle
                cx={cx}
                cy={cy}
                r={radius}
                stroke={palette.surfaceAlt}
                strokeWidth={strokeWidth}
                fill="none"
              />
              {slices.map((slice) => {
                const fraction = slice.valuePaise / totalPaise;
                const gap = slices.length > 1 ? 3 : 0;
                const dashLength = Math.max(0, fraction * circumference - gap);
                const dashOffset = -cumulativeFraction * circumference;
                cumulativeFraction += fraction;
                const isSelected = selectedKey === slice.key;
                const isDimmed = selectedKey !== null && !isSelected;

                return (
                  <Circle
                    key={slice.key}
                    cx={cx}
                    cy={cy}
                    r={radius}
                    stroke={slice.color}
                    strokeWidth={isSelected ? strokeWidth + 4 : strokeWidth}
                    strokeOpacity={isDimmed ? 0.35 : 1}
                    strokeDasharray={`${dashLength} ${circumference}`}
                    strokeDashoffset={dashOffset}
                    strokeLinecap="butt"
                    fill="none"
                    onPress={() =>
                      setSelectedKey((prev) => (prev === slice.key ? null : slice.key))
                    }
                  />
                );
              })}
            </G>
          </Svg>
          <View style={styles.centerLabel} pointerEvents="none">
            <Text style={styles.centerSub} numberOfLines={1}>
              {selected ? selected.label : 'Total'}
            </Text>
            <Text style={styles.centerAmount} numberOfLines={1}>
              {formatRupees(selected ? selected.valuePaise : totalPaise)}
            </Text>
            {selected ? (
              <Text style={styles.centerPct}>{selected.pct}% of total</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.legendCol}>
          {slices.map((slice) => {
            const isSelected = selectedKey === slice.key;
            return (
              <Pressable
                key={slice.key}
                onPress={() =>
                  setSelectedKey((prev) => (prev === slice.key ? null : slice.key))
                }
                style={[styles.legendItem, isSelected && styles.legendItemSelected]}
              >
                <View style={[styles.dot, { backgroundColor: slice.color }]} />
                <View style={styles.legendTextWrap}>
                  <Text style={styles.legendName} numberOfLines={1}>
                    {slice.label}
                  </Text>
                  <Text style={styles.legendVal}>
                    {formatRupees(slice.valuePaise)} ({slice.pct}%)
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

interface CategoryComparisonChartProps {
  categories: CategoryBreakdownItem[];
}

export function CategoryComparisonChart({ categories }: CategoryComparisonChartProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const rows = useMemo(
    () =>
      categories
        .filter((c) => c.committedPaise > 0 || c.budgetPaise > 0)
        .sort((a, b) => Math.max(b.committedPaise, b.budgetPaise) - Math.max(a.committedPaise, a.budgetPaise))
        .slice(0, 7),
    [categories]
  );

  const maxVal = useMemo(() => {
    const m = rows.reduce(
      (acc, r) => Math.max(acc, r.committedPaise, r.budgetPaise),
      0
    );
    return m || 1;
  }, [rows]);

  if (rows.length === 0) return null;

  return (
    <View style={styles.wrapper}>
      <Text style={styles.chartTitle}>Committed vs Paid by Category</Text>
      <View style={styles.legendInline}>
        <View style={styles.inlineLegendItem}>
          <View style={[styles.square, { backgroundColor: palette.primarySoft, borderColor: palette.primary, borderWidth: 1 }]} />
          <Text style={styles.inlineLegendText}>Committed</Text>
        </View>
        <View style={styles.inlineLegendItem}>
          <View style={[styles.square, { backgroundColor: palette.primary }]} />
          <Text style={styles.inlineLegendText}>Paid</Text>
        </View>
        <View style={styles.inlineLegendItem}>
          <View style={[styles.markerLine]} />
          <Text style={styles.inlineLegendText}>Budget</Text>
        </View>
      </View>

      <View style={styles.barList}>
        {rows.map((row) => {
          const committedPct = Math.round((row.committedPaise / maxVal) * 100);
          const paidPct = Math.round((row.paidPaise / maxVal) * 100);
          const budgetPct = row.budgetPaise > 0 ? Math.round((row.budgetPaise / maxVal) * 100) : null;
          const isOver = row.budgetPaise > 0 && row.committedPaise > row.budgetPaise;

          return (
            <View key={row.categoryId ?? row.name} style={styles.barRow}>
              <View style={styles.barHeader}>
                <Text style={styles.barLabel} numberOfLines={1}>
                  {row.name}
                </Text>
                <Text style={styles.barAmount}>
                  {formatRupees(row.paidPaise)} / {formatRupees(row.committedPaise)}
                </Text>
              </View>
              <View style={styles.barTrack}>
                <Svg width="100%" height={14}>
                  <Rect
                    x="0"
                    y="1"
                    width={`${committedPct}%`}
                    height={12}
                    rx={6}
                    fill={isOver ? palette.dangerSoft : palette.primarySoft}
                  />
                  <Rect
                    x="0"
                    y="1"
                    width={`${paidPct}%`}
                    height={12}
                    rx={6}
                    fill={isOver ? palette.danger : palette.primary}
                  />
                  {budgetPct !== null ? (
                    <Rect
                      x={`${Math.min(98, budgetPct)}%`}
                      y="0"
                      width={2.5}
                      height={14}
                      fill={palette.accent}
                    />
                  ) : null}
                </Svg>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

interface PaymentModeChartProps {
  expenses: ExpenseWithPayments[];
}

const MODE_META: Record<string, { label: string; color: string }> = {
  cash: { label: 'Cash', color: '#D97706' },
  upi: { label: 'UPI', color: '#16A34A' },
  bank: { label: 'Bank', color: '#2563EB' },
  cheque: { label: 'Cheque', color: '#9333EA' },
  other: { label: 'Other', color: '#64748B' },
};

export function PaymentModeChart({ expenses }: PaymentModeChartProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const { items, totalPaid } = useMemo(() => {
    const totals: Record<string, number> = {};
    let grand = 0;
    for (const exp of expenses) {
      for (const p of exp.payments) {
        totals[p.mode] = (totals[p.mode] ?? 0) + p.amountPaise;
        grand += p.amountPaise;
      }
    }
    const list = Object.entries(totals)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([mode, amount]) => ({
        mode,
        label: MODE_META[mode]?.label ?? mode,
        color: MODE_META[mode]?.color ?? palette.textMuted,
        amount,
        pct: grand > 0 ? Math.round((amount / grand) * 100) : 0,
      }));
    return { items: list, totalPaid: grand };
  }, [expenses, palette.textMuted]);

  if (totalPaid === 0) return null;

  return (
    <View style={styles.wrapper}>
      <Text style={styles.chartTitle}>Payments by Mode</Text>
      <View style={styles.stackedTrack}>
        {items.map((item) => (
          <View
            key={item.mode}
            style={{
              flex: item.amount,
              backgroundColor: item.color,
              height: '100%',
            }}
          />
        ))}
      </View>
      <View style={styles.modeGrid}>
        {items.map((item) => (
          <View key={item.mode} style={styles.modeChip}>
            <View style={[styles.dot, { backgroundColor: item.color }]} />
            <Text style={styles.modeLabel}>
              {item.label}: {formatRupees(item.amount)} ({item.pct}%)
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  wrapper: {
    gap: Spacing.sm,
  },
  chartTitle: {
    fontSize: 16,
    fontWeight: '800' as const,
    color: palette.text,
    marginBottom: 4,
  },
  emptyBox: {
    paddingVertical: Spacing.xl,
    alignItems: 'center' as const,
  },
  emptyText: {
    fontSize: 13,
    color: palette.textMuted,
  },
  donutRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: Spacing.md,
  },
  donutRowCompact: {
    gap: Spacing.sm,
  },
  svgBox: {
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    position: 'relative' as const,
  },
  centerLabel: {
    position: 'absolute' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    paddingHorizontal: 16,
    maxWidth: '72%' as const,
  },
  centerSub: {
    fontSize: 11,
    fontWeight: '700' as const,
    color: palette.textSecondary,
    textAlign: 'center' as const,
  },
  centerAmount: {
    fontSize: 15,
    fontWeight: '800' as const,
    color: palette.text,
    textAlign: 'center' as const,
  },
  centerPct: {
    fontSize: 10,
    fontWeight: '700' as const,
    color: palette.primary,
    marginTop: 1,
  },
  legendCol: {
    flex: 1,
    gap: 6,
  },
  legendItem: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 8,
    paddingVertical: 4,
    paddingHorizontal: 6,
    borderRadius: Radius.sm,
  },
  legendItemSelected: {
    backgroundColor: palette.surfaceAlt,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  legendTextWrap: {
    flex: 1,
  },
  legendName: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: palette.text,
  },
  legendVal: {
    fontSize: 11,
    color: palette.textSecondary,
  },
  legendInline: {
    flexDirection: 'row' as const,
    gap: Spacing.md,
    marginBottom: 4,
  },
  inlineLegendItem: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 5,
  },
  square: {
    width: 10,
    height: 10,
    borderRadius: 3,
  },
  markerLine: {
    width: 3,
    height: 12,
    backgroundColor: palette.accent,
    borderRadius: 1,
  },
  inlineLegendText: {
    fontSize: 11,
    fontWeight: '600' as const,
    color: palette.textSecondary,
  },
  barList: {
    gap: Spacing.sm,
  },
  barRow: {
    gap: 4,
  },
  barHeader: {
    flexDirection: 'row' as const,
    justifyContent: 'space-between' as const,
    alignItems: 'center' as const,
  },
  barLabel: {
    fontSize: 13,
    fontWeight: '700' as const,
    color: palette.text,
    flex: 1,
    marginRight: 8,
  },
  barAmount: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: palette.textSecondary,
  },
  barTrack: {
    height: 14,
    backgroundColor: palette.surfaceAlt,
    borderRadius: 7,
    overflow: 'hidden' as const,
  },
  stackedTrack: {
    flexDirection: 'row' as const,
    height: 14,
    borderRadius: 7,
    overflow: 'hidden' as const,
    backgroundColor: palette.surfaceAlt,
    gap: 2,
  },
  modeGrid: {
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    gap: Spacing.sm,
    marginTop: 4,
  },
  modeChip: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: 6,
    backgroundColor: palette.surfaceAlt,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  modeLabel: {
    fontSize: 12,
    fontWeight: '600' as const,
    color: palette.text,
  },
});

