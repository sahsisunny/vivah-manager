import React, { useMemo, useRef, useState } from 'react';
import {
  PanResponder,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { addDays, format, isSameDay, startOfDay } from 'date-fns';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemePalette } from '@/stores/useAppStore';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { EventRow } from '@/repositories/eventRepo';
import { formatDayKey, formatTime } from '@/utils/dates';
import { RitualPatternBg } from '@/components/ui/RitualPatternBg';

const HOUR_HEIGHT = 60; // 1px per minute
const TOTAL_HEIGHT = 24 * HOUR_HEIGHT;
const SNAP_MINUTES = 15;

function formatHour12(hour: number): string {
  if (hour === 0) return '12 AM';
  if (hour < 12) return `${hour} AM`;
  if (hour === 12) return '12 PM';
  return `${hour - 12} PM`;
}

function minutesFromMidnight(epochMs: number): number {
  const d = new Date(epochMs);
  return d.getHours() * 60 + d.getMinutes();
}

function clampMinutes(mins: number): number {
  return Math.max(0, Math.min(24 * 60 - 15, mins));
}

function snapMinutes(mins: number): number {
  return Math.round(mins / SNAP_MINUTES) * SNAP_MINUTES;
}

interface DraggableEventBlockProps {
  event: EventRow;
  dayStartMs: number;
  onPress: (event: EventRow) => void;
  onReschedule: (event: EventRow, newStartAt: number, newEndAt: number) => Promise<void>;
  onDragStateChange: (dragging: boolean) => void;
}

function DraggableEventBlock({
  event,
  dayStartMs,
  onPress,
  onReschedule,
  onDragStateChange,
}: DraggableEventBlockProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const baseStartMin = minutesFromMidnight(event.startAt);
  const durationMin = Math.max(30, Math.round((event.endAt - event.startAt) / 60000));

  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const offsetRef = useRef(0);
  const movedRef = useRef(false);

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => false,
        onMoveShouldSetPanResponder: (_evt, gesture) =>
          Math.abs(gesture.dy) > 6 && Math.abs(gesture.dy) > Math.abs(gesture.dx),
        onPanResponderGrant: () => {
          movedRef.current = false;
          offsetRef.current = 0;
          setDragOffsetY(0);
          setIsDragging(true);
          onDragStateChange(true);
        },
        onPanResponderMove: (_evt, gesture) => {
          if (Math.abs(gesture.dy) > 4) movedRef.current = true;
          const snappedDelta = snapMinutes(gesture.dy);
          offsetRef.current = snappedDelta;
          setDragOffsetY(snappedDelta);
        },
        onPanResponderRelease: async () => {
          setIsDragging(false);
          onDragStateChange(false);
          const delta = offsetRef.current;
          setDragOffsetY(0);

          if (!movedRef.current || delta === 0) return;

          const nextStartMin = clampMinutes(baseStartMin + delta);
          const newStartAt = dayStartMs + nextStartMin * 60000;
          const newEndAt = newStartAt + durationMin * 60000;
          await onReschedule(event, newStartAt, newEndAt);
        },
        onPanResponderTerminate: () => {
          setIsDragging(false);
          onDragStateChange(false);
          setDragOffsetY(0);
        },
      }),
    [baseStartMin, dayStartMs, durationMin, event, onDragStateChange, onReschedule]
  );

  const displayStartMin = clampMinutes(baseStartMin + dragOffsetY);
  const previewStartMs = dayStartMs + displayStartMin * 60000;
  const previewEndMs = previewStartMs + durationMin * 60000;
  const accent = event.color ?? palette.primary;

  return (
    <View
      {...panResponder.panHandlers}
      style={[
        styles.eventBlock,
        {
          top: displayStartMin,
          height: Math.max(42, durationMin),
          borderLeftColor: accent,
          zIndex: isDragging ? 50 : 10,
          opacity: isDragging ? 0.94 : 1,
          transform: isDragging ? [{ scale: 1.02 }] : undefined,
        },
        isDragging && styles.eventBlockDragging,
      ]}
    >
      <RitualPatternBg
        title={event.title}
        templateKey={event.templateKey}
        color={accent}
        opacity={0.14}
      />
      <Pressable
        onPress={() => {
          if (!isDragging) onPress(event);
        }}
        style={styles.eventBlockInner}
      >
        <View style={styles.eventBlockHeader}>
          <Text style={styles.eventBlockTitle} numberOfLines={1}>
            {event.title}
          </Text>
          <MaterialCommunityIcons
            name="drag-horizontal-variant"
            size={16}
            color={palette.textMuted}
          />
        </View>
        <Text style={[styles.eventBlockTime, { color: accent }]} numberOfLines={1}>
          {isDragging
            ? `Moving: ${formatTime(previewStartMs)} – ${formatTime(previewEndMs)}`
            : `${formatTime(event.startAt)} – ${formatTime(event.endAt)}`}
        </Text>
      </Pressable>
    </View>
  );
}

interface DayCalendarGridProps {
  events: EventRow[];
  selectedDate: Date;
  onChangeDate: (date: Date) => void;
  onPressEvent: (event: EventRow) => void;
  onRescheduleEvent: (
    event: EventRow,
    newStartAt: number,
    newEndAt: number
  ) => Promise<void>;
}

export function DayCalendarGrid({
  events,
  selectedDate,
  onChangeDate,
  onPressEvent,
  onRescheduleEvent,
}: DayCalendarGridProps) {
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const [scrollEnabled, setScrollEnabled] = useState(true);

  const dayStartMs = startOfDay(selectedDate).getTime();
  const dayKey = formatDayKey(dayStartMs);

  // Quick-jump chips for days that actually have events
  const eventDays = useMemo(() => {
    const map = new Map<string, number>();
    for (const ev of events) {
      const k = formatDayKey(ev.startAt);
      if (!map.has(k)) map.set(k, startOfDay(new Date(ev.startAt)).getTime());
    }
    return Array.from(map.entries())
      .sort((a, b) => a[1] - b[1])
      .map(([key, ms]) => ({ key, ms }));
  }, [events]);

  const { allDayEvents, timedEvents } = useMemo(() => {
    const dayEvents = events.filter((ev) => formatDayKey(ev.startAt) === dayKey);
    return {
      allDayEvents: dayEvents.filter((ev) => ev.allDay === 1),
      timedEvents: dayEvents.filter((ev) => ev.allDay !== 1),
    };
  }, [events, dayKey]);

  const nowMinutes = isSameDay(selectedDate, new Date())
    ? minutesFromMidnight(Date.now())
    : null;

  return (
    <View style={styles.container}>
      {/* Day Header Navigator */}
      <View style={styles.dayHeader}>
        <Pressable
          onPress={() => onChangeDate(addDays(selectedDate, -1))}
          hitSlop={8}
          style={styles.navBtn}
        >
          <MaterialCommunityIcons name="chevron-left" size={22} color={palette.text} />
        </Pressable>
        <View style={styles.dayTitleWrap}>
          <Text style={styles.dayTitle}>{format(selectedDate, 'EEE, dd MMM yyyy')}</Text>
          <Text style={styles.dragHint}>Drag any event up/down to reschedule</Text>
        </View>
        <Pressable
          onPress={() => onChangeDate(addDays(selectedDate, 1))}
          hitSlop={8}
          style={styles.navBtn}
        >
          <MaterialCommunityIcons name="chevron-right" size={22} color={palette.text} />
        </Pressable>
      </View>

      {/* Event Days Quick-Jump Strip */}
      {eventDays.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.dayStrip}
          contentContainerStyle={styles.dayStripContent}
        >
          {eventDays.map((d) => {
            const active = d.key === dayKey;
            return (
              <Pressable
                key={d.key}
                onPress={() => onChangeDate(new Date(d.ms))}
                style={[
                  styles.dayChip,
                  active && {
                    backgroundColor: palette.primary,
                    borderColor: palette.primary,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dayChipText,
                    active && { color: palette.textInverse },
                  ]}
                >
                  {format(new Date(d.ms), 'dd MMM')}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* All-Day Events Bar */}
      {allDayEvents.length > 0 ? (
        <View style={styles.allDayBar}>
          <Text style={styles.allDayLabel}>ALL DAY</Text>
          <View style={styles.allDayChips}>
            {allDayEvents.map((ev) => (
              <Pressable
                key={ev.id}
                onPress={() => onPressEvent(ev)}
                style={[
                  styles.allDayPill,
                  { backgroundColor: ev.color ?? palette.primary },
                ]}
              >
                <Text style={styles.allDayPillText} numberOfLines={1}>
                  {ev.title}
                </Text>
              </Pressable>
            ))}
          </View>
        </View>
      ) : null}

      {/* 24h Google Calendar Timeline Grid */}
      <ScrollView
        style={styles.gridScroll}
        contentContainerStyle={{ paddingBottom: 110 }}
        scrollEnabled={scrollEnabled}
        contentOffset={{ x: 0, y: 8 * HOUR_HEIGHT }} // Start scrolled near 8 AM
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.gridCanvas, { height: TOTAL_HEIGHT }]}>
          {Array.from({ length: 24 }, (_, hour) => (
            <View
              key={hour}
              style={[styles.hourRow, { top: hour * HOUR_HEIGHT }]}
            >
              <Text style={styles.hourLabel}>{formatHour12(hour)}</Text>
              <View style={styles.hourLine} />
            </View>
          ))}

          {/* Current Time Indicator */}
          {nowMinutes !== null ? (
            <View style={[styles.nowLineWrap, { top: nowMinutes }]}>
              <View style={styles.nowDot} />
              <View style={styles.nowLine} />
            </View>
          ) : null}

          {/* Draggable Event Blocks */}
          <View style={styles.eventsLayer}>
            {timedEvents.map((ev) => (
              <DraggableEventBlock
                key={ev.id}
                event={ev}
                dayStartMs={dayStartMs}
                onPress={onPressEvent}
                onReschedule={onRescheduleEvent}
                onDragStateChange={(dragging) => setScrollEnabled(!dragging)}
              />
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (palette: ThemePalette) => ({
  container: {
    flex: 1,
  },
  dayHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    backgroundColor: palette.surface,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    paddingHorizontal: Spacing.sm,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  navBtn: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    backgroundColor: palette.surfaceAlt,
  },
  dayTitleWrap: {
    alignItems: 'center' as const,
  },
  dayTitle: {
    fontSize: 15,
    fontWeight: '800' as const,
    color: palette.text,
  },
  dragHint: {
    fontSize: 11,
    color: palette.textMuted,
    marginTop: 1,
  },
  dayStrip: {
    flexGrow: 0,
    marginBottom: Spacing.sm,
  },
  dayStripContent: {
    gap: Spacing.xs,
  },
  dayChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    backgroundColor: palette.surface,
  },
  dayChipText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: palette.textSecondary,
  },
  allDayBar: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    backgroundColor: palette.surface,
    borderRadius: Radius.md,
    padding: Spacing.sm,
    marginBottom: Spacing.sm,
    gap: Spacing.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  allDayLabel: {
    fontSize: 10,
    fontWeight: '800' as const,
    color: palette.textMuted,
  },
  allDayChips: {
    flex: 1,
    flexDirection: 'row' as const,
    flexWrap: 'wrap' as const,
    gap: 6,
  },
  allDayPill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  allDayPillText: {
    fontSize: 12,
    fontWeight: '700' as const,
    color: '#FFFFFF',
  },
  gridScroll: {
    flex: 1,
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
  },
  gridCanvas: {
    position: 'relative' as const,
  },
  hourRow: {
    position: 'absolute' as const,
    left: 0,
    right: 0,
    height: HOUR_HEIGHT,
    flexDirection: 'row' as const,
    alignItems: 'flex-start' as const,
  },
  hourLabel: {
    width: 54,
    fontSize: 11,
    fontWeight: '600' as const,
    color: palette.textMuted,
    textAlign: 'right' as const,
    paddingRight: 8,
    marginTop: -6,
  },
  hourLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: palette.border,
  },
  nowLineWrap: {
    position: 'absolute' as const,
    left: 50,
    right: 0,
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    zIndex: 5,
  },
  nowDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: palette.danger,
    marginLeft: -4,
  },
  nowLine: {
    flex: 1,
    height: 1.5,
    backgroundColor: palette.danger,
  },
  eventsLayer: {
    position: 'absolute' as const,
    top: 0,
    bottom: 0,
    left: 58,
    right: 10,
  },
  eventBlock: {
    position: 'absolute' as const,
    left: 0,
    right: 0,
    backgroundColor: palette.surface,
    borderRadius: Radius.md,
    borderLeftWidth: 4,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.borderStrong,
    overflow: 'hidden' as const,
    ...Shadows.card,
  },
  eventBlockDragging: {
    ...Shadows.elevated,
    borderWidth: 1.5,
  },
  eventBlockInner: {
    flex: 1,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 6,
    justifyContent: 'center' as const,
  },
  eventBlockHeader: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    gap: 6,
  },
  eventBlockTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '800' as const,
    color: palette.text,
  },
  eventBlockTime: {
    fontSize: 11,
    fontWeight: '700' as const,
    marginTop: 2,
  },
});

