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
import { EventRow, listEvents, shiftAllEvents, updateEvent } from '@/repositories/eventRepo';
import { DayCalendarGrid } from '@/components/events/DayCalendarGrid';
import { eventPhase, EventPhase } from '@/services/eventService';
import { reconcileAllReminders } from '@/services/reminderService';
import { formatDateFull, formatDayKey, formatTime } from '@/utils/dates';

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
  const refreshTick = useAppStore((s) => s.refreshTick);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);

  const [events, setEvents] = useState<EventRow[]>([]);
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
      setLoading(false);
      return;
    }
    try {
      const rows = await listEvents(activeWeddingId);
      setEvents(rows);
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

  const groupedTimeline = useMemo(() => {
    const filtered = selectedDateKey
      ? events.filter((ev) => formatDayKey(ev.startAt) === selectedDateKey)
      : events;

    const groups: Array<{ dateKey: string; dateLabel: string; items: EventRow[] }> = [];
    const indexMap = new Map<string, number>();

    for (const ev of filtered) {
      const dateKey = formatDayKey(ev.startAt);
      const idx = indexMap.get(dateKey);
      if (idx !== undefined) {
        groups[idx].items.push(ev);
      } else {
        indexMap.set(dateKey, groups.length);
        groups.push({
          dateKey,
          dateLabel: formatDateFull(ev.startAt),
          items: [ev],
        });
      }
    }
    return groups;
  }, [events, selectedDateKey]);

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

  const renderEventRow = (ev: EventRow, showDivider: boolean) => {
    const phase = eventPhase(ev);
    const phaseMeta = PHASE_BADGE[phase];
    const accent = ev.color ?? palette.primary;
    const timeLabel =
      ev.allDay === 1 ? 'All Day' : `${formatTime(ev.startAt)} - ${formatTime(ev.endAt)}`;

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

        <View style={styles.eventRowBody}>
          <Text
            style={[
              styles.eventTitle,
              phase === 'cancelled' && styles.cancelledText,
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
            {ev.muhuratNote || ev.muhuratAt ? (
              <Badge
                label={`Muhurat: ${ev.muhuratNote || formatTime(ev.muhuratAt!)}`}
                tone="warning"
              />
            ) : null}
          </View>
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
          title="Shift All"
          icon="calendar-arrow-right"
          variant="outline"
          compact
          onPress={() => setShiftModalVisible(true)}
          disabled={events.length === 0}
          style={styles.actionBtn}
        />
        <Button
          title="+ Add Event"
          icon="plus"
          compact
          onPress={() => router.push('/events/form')}
          style={styles.actionBtn}
        />
      </View>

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
        {!loading && events.length === 0 ? (
          <EmptyState
            icon="calendar-star"
            title="No rituals or events yet"
            subtitle="Add your wedding events like Haldi, Mehendi, Sangeet, and Vivah."
            actionTitle="+ Add Event"
            onAction={() => router.push('/events/form')}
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
                  <Text style={styles.dateHeaderText}>{group.dateLabel}</Text>
                  <Badge label={`${group.items.length}`} tone="primary" />
                </View>
                <View style={styles.groupedCard}>
                  {group.items.map((ev, idx) =>
                    renderEventRow(ev, idx < group.items.length - 1)
                  )}
                </View>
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

