import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  getDay,
  isSameDay,
  startOfMonth,
  subMonths,
} from 'date-fns';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Badge, BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { NativeSegmentedControl } from '@/components/ui/NativeSegmentedControl';
import { NativeFab } from '@/components/ui/NativeFab';
import { RitualPatternBg } from '@/components/ui/RitualPatternBg';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import {
  buildScheduleDays,
  EventRow,
  getWeddingEventsMeta,
  getWeddingScheduleRange,
  listEvents,
  saveWeddingScheduleRange,
  ScheduleDayItem,
  shiftAllEvents,
  toggleEventDone,
  updateEvent,
  WeddingEventsMeta,
  WeddingScheduleRange,
} from '@/repositories/eventRepo';
import { DayCalendarGrid } from '@/components/events/DayCalendarGrid';
import { ProgressBar } from '@/components/events/ProgressBar';
import { ScheduleRangeModal } from '@/components/events/ScheduleRangeModal';
import { eventPhase, EventPhase, isEventPastPlanned } from '@/services/eventService';
import { reconcileAllReminders } from '@/services/reminderService';
import { formatDateFull, formatDateShort, formatDayKey, formatTime } from '@/utils/dates';

type ViewMode = 'timeline' | 'daygrid' | 'calendar';

const PHASE_BADGE: Record<EventPhase, { label: string; tone: BadgeTone }> = {
  upcoming: { label: 'Upcoming', tone: 'info' },
  running: { label: 'Running', tone: 'success' },
  done: { label: 'Done', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const SHIFT_PRESETS = [-7, -2, -1, 1, 2, 7];

export default function EventsScreen() {
  const router = useRouter();
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const activeWedding = useAppStore((s) => s.activeWedding);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);

  const [events, setEvents] = useState<EventRow[]>([]);
  const [eventsMeta, setEventsMeta] = useState<WeddingEventsMeta | null>(null);
  const [scheduleRange, setScheduleRange] = useState<WeddingScheduleRange | null>(null);
  const [rangeModalVisible, setRangeModalVisible] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [viewMode, setViewMode] = useState<ViewMode>('timeline');

  const [currentMonth, setCurrentMonth] = useState<Date>(() => new Date());
  const [dayGridDate, setDayGridDate] = useState<Date>(() => new Date());
  const [selectedDateKey, setSelectedDateKey] = useState<string | null>(null);

  const [shiftModalVisible, setShiftModalVisible] = useState(false);
  const [shiftInput, setShiftInput] = useState('1');
  const [shifting, setShifting] = useState(false);

  const loadEvents = useCallback(async () => {
    if (!activeWeddingId) {
      setEvents([]);
      setEventsMeta(null);
      setScheduleRange(null);
      setLoading(false);
      return;
    }
    try {
      const [rows, meta, range] = await Promise.all([
        listEvents(activeWeddingId),
        getWeddingEventsMeta(activeWeddingId),
        getWeddingScheduleRange(activeWeddingId),
      ]);
      setEvents(rows);
      setEventsMeta(meta);
      setScheduleRange(range);
      if (rows.length > 0) {
        const nextUpcoming = rows.find((r) => r.startAt >= Date.now()) ?? rows[0];
        setDayGridDate(new Date(nextUpcoming.startAt));
      }
    } catch (e) {
      console.error('Failed to load events:', e);
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, [activeWeddingId]);

  useEffect(() => {
    loadEvents();
  }, [loadEvents, refreshTick]);

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadEvents();
  }, [loadEvents]);

  const eventsByDay = useMemo(() => {
    const map = new Map<string, EventRow[]>();
    for (const ev of events) {
      const key = formatDayKey(ev.startAt);
      const arr = map.get(key);
      if (arr) arr.push(ev);
      else map.set(key, [ev]);
    }
    return map;
  }, [events]);

  const scheduleDays = useMemo<ScheduleDayItem[]>(
    () => (scheduleRange ? buildScheduleDays(scheduleRange) : []),
    [scheduleRange]
  );

  const groupedTimeline = useMemo(() => {
    if (selectedDateKey) {
      const items = events.filter((ev) => formatDayKey(ev.startAt) === selectedDateKey);
      return items.length > 0
        ? [
            {
              dateKey: selectedDateKey,
              dateMs: new Date(`${selectedDateKey}T10:00:00`).getTime(),
              dateLabel: formatDateFull(new Date(`${selectedDateKey}T00:00:00`).getTime()),
              dayTag: null as string | null,
              isBuffer: false,
              items,
            },
          ]
        : [];
    }

    const groups: Array<{
      dateKey: string;
      dateMs: number;
      dateLabel: string;
      dayTag: string | null;
      isBuffer: boolean;
      items: EventRow[];
    }> = [];
    const indexMap = new Map<string, number>();

    for (const day of scheduleDays) {
      indexMap.set(day.dateKey, groups.length);
      groups.push({
        dateKey: day.dateKey,
        dateMs: day.dateMs,
        dateLabel: formatDateFull(day.dateMs),
        dayTag: day.tag,
        isBuffer: day.isBuffer,
        items: [],
      });
    }

    for (const ev of events) {
      const dateKey = formatDayKey(ev.startAt);
      const idx = indexMap.get(dateKey);
      if (idx !== undefined) {
        groups[idx].items.push(ev);
      } else {
        indexMap.set(dateKey, groups.length);
        groups.push({
          dateKey,
          dateMs: ev.startAt,
          dateLabel: formatDateFull(ev.startAt),
          dayTag: null,
          isBuffer: false,
          items: [ev],
        });
      }
    }

    groups.sort((a, b) => a.dateKey.localeCompare(b.dateKey));
    return groups;
  }, [events, selectedDateKey, scheduleDays]);

  const calendarDays = useMemo(() => {
    const start = startOfMonth(currentMonth);
    const end = endOfMonth(currentMonth);
    const days = eachDayOfInterval({ start, end });
    const leadingBlanks = getDay(start);
    return { leadingBlanks, days };
  }, [currentMonth]);

  const calendarFilteredEvents = useMemo(() => {
    if (selectedDateKey) {
      return eventsByDay.get(selectedDateKey) ?? [];
    }
    const monthPrefix = format(currentMonth, 'yyyy-MM');
    return events.filter((ev) => formatDayKey(ev.startAt).startsWith(monthPrefix));
  }, [events, eventsByDay, selectedDateKey, currentMonth]);

  const handleShiftSubmit = async () => {
    if (!activeWeddingId) return;
    const delta = parseInt(shiftInput.trim(), 10);
    if (Number.isNaN(delta) || delta === 0) {
      Alert.alert('Invalid Days', 'Enter a non-zero number of days (e.g. 2 or -1).');
      return;
    }

    setShifting(true);
    try {
      await shiftAllEvents(activeWeddingId, delta);
      await reconcileAllReminders(activeWeddingId).catch(() => {});
      bumpRefresh();
      setShiftModalVisible(false);
    } catch (e) {
      console.error('Shift failed:', e);
      Alert.alert('Error', 'Could not shift events.');
    } finally {
      setShifting(false);
    }
  };

  const handleToggleEventDone = async (ev: EventRow) => {
    await toggleEventDone(ev.id);
    bumpRefresh();
  };

  const renderEventRow = (ev: EventRow, showDivider: boolean) => {
    const phase = eventPhase(ev);
    const isPastPlanned = isEventPastPlanned(ev);
    const phaseMeta = isPastPlanned
      ? { label: 'Due', tone: 'warning' as BadgeTone }
      : PHASE_BADGE[phase];
    const isDone = ev.status === 'done';
    const isCancelled = ev.status === 'cancelled';
    const accent = ev.color ?? palette.primary;
    const timeLabel =
      ev.allDay === 1 ? 'All Day' : `${formatTime(ev.startAt)} - ${formatTime(ev.endAt)}`;

    const actionStats = eventsMeta?.checklistByEvent[ev.id];
    const subStats = eventsMeta?.subEventsByEvent[ev.id];

    return (
      <Pressable
        key={ev.id}
        onPress={() => router.push(`/events/${ev.id}`)}
        android_ripple={{ color: palette.surfaceAlt }}
        style={({ pressed }) => [
          styles.eventRow,
          pressed && styles.eventRowPressed,
          showDivider && styles.eventRowDivider,
        ]}
      >
        <RitualPatternBg
          title={ev.title}
          templateKey={ev.templateKey}
          color={ev.color}
          opacity={0.06}
        />
        <View style={[styles.colorBar, { backgroundColor: accent }]} />

        {!isCancelled ? (
          <Pressable
            onPress={() => handleToggleEventDone(ev)}
            hitSlop={8}
            accessibilityLabel={isDone ? 'Mark event undone' : 'Mark event done'}
            style={styles.doneCheckBtn}
          >
            <MaterialCommunityIcons
              name={isDone ? 'checkbox-marked-circle' : 'checkbox-blank-circle-outline'}
              size={24}
              color={isDone ? palette.success : palette.textMuted}
            />
          </Pressable>
        ) : null}

        <View style={styles.eventRowBody}>
          <Text
            style={[
              styles.eventTitle,
              (phase === 'cancelled' || isDone) && styles.cancelledText,
            ]}
            numberOfLines={1}
          >
            {ev.title}
          </Text>
          {ev.titleHi ? (
            <Text style={styles.eventTitleHi} numberOfLines={1}>
              {ev.titleHi}
            </Text>
          ) : null}

          <View style={styles.metaRow}>
            <MaterialCommunityIcons
              name="clock-outline"
              size={13}
              color={palette.textSecondary}
            />
            <Text style={styles.metaText}>{timeLabel}</Text>
            {subStats && subStats.total > 0 ? (
              <Badge
                label={`Sub: ${subStats.done}/${subStats.total}`}
                tone={subStats.done >= subStats.total ? 'success' : 'primary'}
              />
            ) : null}
            {ev.muhuratNote || ev.muhuratAt ? (
              <Badge
                label={`Muhurat: ${ev.muhuratNote || formatTime(ev.muhuratAt!)}`}
                tone="warning"
              />
            ) : null}
          </View>

          {!isDone && !isCancelled && actionStats && actionStats.total > 0 ? (
            <ProgressBar
              done={actionStats.done}
              total={actionStats.total}
              label="Action Items"
              compact
              showStatusChip
              style={{ marginTop: 6 }}
            />
          ) : null}
        </View>

        <View style={styles.eventRowRight}>
          <Badge label={phaseMeta.label} tone={phaseMeta.tone} />
          <MaterialCommunityIcons
            name="chevron-right"
            size={18}
            color={palette.textMuted}
          />
        </View>
      </Pressable>
    );
  };

  return (
    <ScreenContainer safeTop headerTitle="Events & Timeline">
      {/* Native Segmented Control */}
      <NativeSegmentedControl
        values={['Timeline', 'Day Grid', 'Month']}
        selectedIndex={viewMode === 'timeline' ? 0 : viewMode === 'daygrid' ? 1 : 2}
        onChange={(idx) =>
          setViewMode(idx === 0 ? 'timeline' : idx === 1 ? 'daygrid' : 'calendar')
        }
      />

      {/* Action Bar */}
      <View style={styles.actionBar}>
        <Button
          title={scheduleRange ? 'Wedding Dates' : 'Set Date Range'}
          icon="calendar-range"
          variant="outline"
          compact
          onPress={() => setRangeModalVisible(true)}
          style={styles.actionBtn}
        />
        <Button
          title="Shift"
          icon="calendar-arrow-right"
          variant="outline"
          compact
          onPress={() => setShiftModalVisible(true)}
          disabled={events.length === 0}
          style={styles.actionBtnCompact}
        />
        <Button
          title="Add Event"
          icon="plus"
          compact
          onPress={() => router.push('/events/form')}
          style={styles.actionBtn}
        />
      </View>

      {/* Schedule Date Range Banner + Overall Completion Bar */}
      {scheduleRange || (eventsMeta && eventsMeta.overall.totalEvents > 0) ? (
        <View style={styles.summaryStrip}>
          {scheduleRange ? (
            <Pressable
              onPress={() => setRangeModalVisible(true)}
              style={styles.rangeStripRow}
            >
              <MaterialCommunityIcons
                name="calendar-clock"
                size={15}
                color={palette.primary}
              />
              <Text style={styles.rangeStripText} numberOfLines={1}>
                Dates: {formatDateShort(scheduleRange.coreStartMs)} –{' '}
                {formatDateShort(scheduleRange.coreEndMs)} (±
                {scheduleRange.bufferBeforeDays}/{scheduleRange.bufferAfterDays}d buffer)
              </Text>
              <Text style={styles.rangeStripEdit}>Edit</Text>
            </Pressable>
          ) : null}
          {eventsMeta && eventsMeta.overall.totalEvents > 0 ? (
            <ProgressBar
              done={eventsMeta.overall.doneEvents}
              total={eventsMeta.overall.totalEvents}
              label="Events Completed"
              tone="auto"
              compact
            />
          ) : null}
        </View>
      ) : null}

      {selectedDateKey ? (
        <View style={styles.filterBanner}>
          <Text style={styles.filterBannerText}>
            Filtered: {formatDateFull(new Date(`${selectedDateKey}T00:00:00`).getTime())}
          </Text>
          <Pressable onPress={() => setSelectedDateKey(null)} hitSlop={8}>
            <Text style={styles.filterClear}>Clear</Text>
          </Pressable>
        </View>
      ) : null}

      {viewMode === 'daygrid' ? (
        <DayCalendarGrid
          events={events}
          selectedDate={dayGridDate}
          onChangeDate={setDayGridDate}
          onPressEvent={(ev) => router.push(`/events/${ev.id}`)}
          onRescheduleEvent={async (ev, newStartAt, newEndAt) => {
            await updateEvent(ev.id, { startAt: newStartAt, endAt: newEndAt });
            if (activeWeddingId) {
              await reconcileAllReminders(activeWeddingId).catch(() => {});
            }
            bumpRefresh();
          }}
        />
      ) : (
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            tintColor={palette.primary}
          />
        }
      >
        {!loading && groupedTimeline.length === 0 ? (
          <EmptyState
            icon="calendar-star"
            title="No rituals or events yet"
            subtitle="First pick your wedding date range (e.g. 18th–21st ± 2 extra days), then add events day-wise."
            actionTitle="Set Date Range"
            onAction={() => setRangeModalVisible(true)}
          />
        ) : viewMode === 'timeline' ? (
          groupedTimeline.length === 0 ? (
            <EmptyState
              icon="calendar-blank-outline"
              title="No events on this date"
              actionTitle="Show All Events"
              onAction={() => setSelectedDateKey(null)}
            />
          ) : (
            groupedTimeline.map((group) => (
              <View key={group.dateKey} style={styles.dateGroup}>
                <View style={styles.dateHeaderRow}>
                  <View style={styles.dateHeaderLeft}>
                    {group.dayTag ? (
                      <View
                        style={[
                          styles.dayTagPill,
                          group.isBuffer && styles.dayTagPillBuffer,
                        ]}
                      >
                        <Text
                          style={[
                            styles.dayTagText,
                            group.isBuffer && styles.dayTagTextBuffer,
                          ]}
                        >
                          {group.dayTag}
                        </Text>
                      </View>
                    ) : null}
                    <Text style={styles.dateHeaderText}>{group.dateLabel}</Text>
                    {group.items.length > 0 ? (
                      <Badge label={`${group.items.length}`} tone="primary" />
                    ) : null}
                  </View>
                  <Pressable
                    onPress={() =>
                      router.push(`/events/form?dateMs=${group.dateMs}`)
                    }
                    hitSlop={8}
                    style={styles.dayAddBtn}
                  >
                    <MaterialCommunityIcons
                      name="plus"
                      size={14}
                      color={palette.primary}
                    />
                    <Text style={styles.dayAddText}>Add</Text>
                  </Pressable>
                </View>

                {group.items.length === 0 ? (
                  <Pressable
                    onPress={() =>
                      router.push(`/events/form?dateMs=${group.dateMs}`)
                    }
                    style={styles.emptyDayCard}
                  >
                    <Text style={styles.emptyDayText}>
                      No events scheduled — Tap + Add for {group.dayTag ?? group.dateLabel}
                    </Text>
                  </Pressable>
                ) : (
                  <View style={styles.groupedCard}>
                    {group.items.map((ev, idx) =>
                      renderEventRow(ev, idx < group.items.length - 1)
                    )}
                  </View>
                )}
              </View>
            ))
          )
        ) : (
          <View>
            <Card style={styles.calendarCard}>
              <View style={styles.monthHeader}>
                <Pressable
                  onPress={() => setCurrentMonth((m) => subMonths(m, 1))}
                  hitSlop={10}
                  style={styles.monthNavBtn}
                >
                  <MaterialCommunityIcons
                    name="chevron-left"
                    size={24}
                    color={palette.text}
                  />
                </Pressable>
                <Text style={styles.monthTitle}>
                  {format(currentMonth, 'MMMM yyyy')}
                </Text>
                <Pressable
                  onPress={() => setCurrentMonth((m) => addMonths(m, 1))}
                  hitSlop={10}
                  style={styles.monthNavBtn}
                >
                  <MaterialCommunityIcons
                    name="chevron-right"
                    size={24}
                    color={palette.text}
                  />
                </Pressable>
              </View>

              <View style={styles.weekdayRow}>
                {WEEKDAYS.map((day) => (
                  <Text key={day} style={styles.weekdayText}>
                    {day}
                  </Text>
                ))}
              </View>

              <View style={styles.daysGrid}>
                {Array.from({ length: calendarDays.leadingBlanks }).map((_, i) => (
                  <View key={`blank-${i}`} style={styles.dayCell} />
                ))}
                {calendarDays.days.map((dayDate) => {
                  const dayKey = format(dayDate, 'yyyy-MM-dd');
                  const dayEvents = eventsByDay.get(dayKey) ?? [];
                  const isSelected = selectedDateKey === dayKey;
                  const todayMatch = isSameDay(dayDate, new Date());

                  return (
                    <Pressable
                      key={dayKey}
                      onPress={() =>
                        setSelectedDateKey((prev) => (prev === dayKey ? null : dayKey))
                      }
                      style={[
                        styles.dayCell,
                        todayMatch && styles.dayCellToday,
                        isSelected && styles.dayCellSelected,
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayNumber,
                          todayMatch && styles.dayNumberToday,
                          isSelected && styles.dayNumberSelected,
                        ]}
                      >
                        {format(dayDate, 'd')}
                      </Text>
                      <View style={styles.dotsRow}>
                        {dayEvents.slice(0, 3).map((ev) => (
                          <View
                            key={ev.id}
                            style={[
                              styles.dot,
                              {
                                backgroundColor: isSelected
                                  ? palette.textInverse
                                  : ev.color ?? palette.primary,
                              },
                            ]}
                          />
                        ))}
                      </View>
                    </Pressable>
                  );
                })}
              </View>
            </Card>

            <View style={styles.calendarEventsList}>
              <Text style={styles.calendarSubheading}>
                {selectedDateKey
                  ? `Events on ${formatDateFull(
                      new Date(`${selectedDateKey}T00:00:00`).getTime()
                    )}`
                  : `Events in ${format(currentMonth, 'MMMM yyyy')}`}
              </Text>
              {calendarFilteredEvents.length === 0 ? (
                <Text style={styles.noDayEvents}>
                  No events scheduled for this selection.
                </Text>
              ) : (
                <View style={styles.groupedCard}>
                  {calendarFilteredEvents.map((ev, idx) =>
                    renderEventRow(ev, idx < calendarFilteredEvents.length - 1)
                  )}
                </View>
              )}
            </View>
          </View>
        )}
      </ScrollView>
      )}

      <NativeFab inTab onPress={() => router.push('/events/form')} />

      {/* Shift All Events Modal */}
      <KeyboardModal
        visible={shiftModalVisible}
        animationType="fade"
        align="center"
        onClose={() => setShiftModalVisible(false)}
      >
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>Shift All Events</Text>
          <Text style={styles.modalSub}>
            Move every event and reminder forward (+N) or backward (-N) days.
          </Text>

          <View style={styles.presetRow}>
            {SHIFT_PRESETS.map((n) => {
              const label = n > 0 ? `+${n}d` : `${n}d`;
              const active = shiftInput === String(n);
              return (
                <Pressable
                  key={n}
                  onPress={() => setShiftInput(String(n))}
                  style={[styles.presetChip, active && styles.presetChipActive]}
                >
                  <Text
                    style={[
                      styles.presetChipText,
                      active && styles.presetChipTextActive,
                    ]}
                  >
                    {label}
                  </Text>
                </Pressable>
              );
            })}
          </View>

          <TextInput
            style={styles.shiftInput}
            value={shiftInput}
            onChangeText={setShiftInput}
            keyboardType="numbers-and-punctuation"
            placeholder="e.g. 2 or -1"
            placeholderTextColor={palette.textMuted}
          />

          <View style={styles.modalActions}>
            <Button
              title="Cancel"
              variant="outline"
              compact
              onPress={() => setShiftModalVisible(false)}
              style={styles.modalBtn}
            />
            <Button
              title="Apply Shift"
              compact
              loading={shifting}
              onPress={handleShiftSubmit}
              style={styles.modalBtn}
            />
          </View>
        </View>
      </KeyboardModal>

      <ScheduleRangeModal
        visible={rangeModalVisible}
        initialRange={scheduleRange}
        defaultAnchorMs={activeWedding?.vivahDate}
        onClose={() => setRangeModalVisible(false)}
        onSave={async (range) => {
          if (!activeWeddingId) return;
          const saved = await saveWeddingScheduleRange(activeWeddingId, range);
          setScheduleRange(saved);
          bumpRefresh();
        }}
      />
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  segmentWrap: {
    flexDirection: 'row',
    backgroundColor: palette.surfaceAlt,
    borderRadius: Radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: palette.border,
  },
  segmentBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
  },
  segmentBtnActive: {
    backgroundColor: palette.primary,
  },
  segmentText: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  segmentTextActive: {
    color: palette.textInverse,
  },
  actionBar: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.md,
    marginBottom: Spacing.sm,
  },
  actionBtn: {
    flex: 1,
  },
  actionBtnCompact: {
    paddingHorizontal: Spacing.md,
  },
  summaryStrip: {
    backgroundColor: palette.surface,
    borderRadius: Radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    padding: Spacing.sm,
    gap: Spacing.xs,
    marginBottom: Spacing.sm,
  },
  rangeStripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  rangeStripText: {
    flex: 1,
    fontSize: 12,
    fontWeight: '700',
    color: palette.text,
  },
  rangeStripEdit: {
    fontSize: 12,
    fontWeight: '800',
    color: palette.primary,
  },
  dateHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
  },
  dayTagPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radius.pill,
    backgroundColor: palette.primary,
  },
  dayTagPillBuffer: {
    backgroundColor: palette.surfaceAlt,
    borderWidth: 1,
    borderColor: palette.borderStrong,
  },
  dayTagText: {
    fontSize: 11,
    fontWeight: '800',
    color: palette.textInverse,
  },
  dayTagTextBuffer: {
    color: palette.textSecondary,
  },
  dayAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radius.pill,
    backgroundColor: palette.primarySoft,
  },
  dayAddText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.isDark ? palette.primaryLight : palette.primary,
  },
  emptyDayCard: {
    backgroundColor: palette.surfaceAlt,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: palette.borderStrong,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
  },
  emptyDayText: {
    fontSize: 12,
    color: palette.textMuted,
    fontStyle: 'italic',
  },
  doneCheckBtn: {
    padding: 2,
    justifyContent: 'center',
    alignItems: 'center',
  },
  filterBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: palette.primarySoft,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.sm,
    marginBottom: Spacing.sm,
  },
  filterBannerText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.primary,
  },
  filterClear: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.primary,
    textDecorationLine: 'underline',
  },
  scrollContent: {
    paddingBottom: 150,
  },
  dateGroup: {
    marginTop: Spacing.md,
  },
  dateHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  dateHeaderText: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.text,
  },
  groupedCard: {
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    overflow: 'hidden',
  },
  eventRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.md,
    gap: Spacing.sm,
    backgroundColor: palette.surface,
  },
  eventRowPressed: {
    backgroundColor: palette.surfaceAlt,
  },
  eventRowDivider: {
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: palette.border,
  },
  colorBar: {
    width: 4,
    alignSelf: 'stretch',
    minHeight: 36,
    borderRadius: 2,
  },
  eventRowBody: {
    flex: 1,
  },
  eventRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  eventTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  cancelledText: {
    textDecorationLine: 'line-through',
    color: palette.textMuted,
  },
  eventTitleHi: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 1,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: 4,
  },
  metaText: {
    fontSize: 12,
    color: palette.textSecondary,
    fontWeight: '500',
  },
  calendarCard: {
    marginTop: Spacing.sm,
  },
  monthHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  monthNavBtn: {
    padding: 4,
  },
  monthTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: palette.text,
  },
  weekdayRow: {
    flexDirection: 'row',
    marginBottom: Spacing.xs,
  },
  weekdayText: {
    flex: 1,
    textAlign: 'center',
    fontSize: 12,
    fontWeight: '700',
    color: palette.textMuted,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  dayCell: {
    width: '14.2857%',
    aspectRatio: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radius.sm,
    paddingVertical: 2,
  },
  dayCellToday: {
    borderWidth: 1.5,
    borderColor: palette.accent,
  },
  dayCellSelected: {
    backgroundColor: palette.primary,
  },
  dayNumber: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.text,
  },
  dayNumberToday: {
    color: palette.accent,
    fontWeight: '800',
  },
  dayNumberSelected: {
    color: palette.textInverse,
    fontWeight: '800',
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 3,
    marginTop: 3,
    minHeight: 6,
  },
  dot: {
    width: 5,
    height: 5,
    borderRadius: 3,
  },
  calendarEventsList: {
    marginTop: Spacing.lg,
  },
  calendarSubheading: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.text,
    marginBottom: Spacing.sm,
  },
  noDayEvents: {
    fontSize: 14,
    color: palette.textMuted,
    fontStyle: 'italic',
    paddingVertical: Spacing.md,
  },
  modalCard: {
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    padding: Spacing.xl,
    ...Shadows.elevated,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: palette.text,
  },
  modalSub: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 4,
    marginBottom: Spacing.md,
  },
  presetRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginBottom: Spacing.md,
  },
  presetChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
    backgroundColor: palette.surfaceAlt,
    borderWidth: 1,
    borderColor: palette.border,
  },
  presetChipActive: {
    backgroundColor: palette.primarySoft,
    borderColor: palette.primary,
  },
  presetChipText: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  presetChipTextActive: {
    color: palette.primary,
  },
  shiftInput: {
    backgroundColor: palette.background,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    fontSize: 16,
    fontWeight: '700',
    color: palette.text,
    marginBottom: Spacing.lg,
  },
  modalActions: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  modalBtn: {
    flex: 1,
  },
});

