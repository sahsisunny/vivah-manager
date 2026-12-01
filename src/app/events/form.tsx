import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  View,
} from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { FormField } from '@/components/ui/FormField';
import { NativeDateTimeField } from '@/components/ui/NativeDateTimeField';
import { Button } from '@/components/ui/Button';
import { Card } from '@/components/ui/Card';
import { ScheduleRangeModal } from '@/components/events/ScheduleRangeModal';
import { Radius, Spacing } from '@/theme/tokens';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import {
  buildScheduleDays,
  EventRow,
  getEvent,
  getWeddingScheduleRange,
  saveWeddingScheduleRange,
  WeddingScheduleRange,
} from '@/repositories/eventRepo';
import { buildVenueMapUrl, listVenues, SavedVenue } from '@/repositories/venueRepo';
import { checkOverlap, saveEventWithReminders } from '@/services/eventService';
import { eventSchema } from '@/validation/schemas';
import { formatDateShort, formatDayKey, formatTime } from '@/utils/dates';

const COLOR_SWATCHES = [
  '#9F1239', // Crimson
  '#D97706', // Haldi
  '#15803D', // Mehendi
  '#1D4ED8', // Royal Blue
  '#7E22CE', // Purple
  '#E11D48', // Rose
  '#0F766E', // Teal
  '#C2410C', // Terracotta
];

function defaultTimeMs(baseDateMs: number, hour: number, minute: number): number {
  const d = new Date(baseDateMs);
  return new Date(d.getFullYear(), d.getMonth(), d.getDate(), hour, minute, 0, 0).getTime();
}

function combineDateAndTime(datePartMs: number, timePartMs: number): number {
  const d = new Date(datePartMs);
  const t = new Date(timePartMs);
  return new Date(
    d.getFullYear(),
    d.getMonth(),
    d.getDate(),
    t.getHours(),
    t.getMinutes(),
    0,
    0
  ).getTime();
}

export default function EventFormScreen() {
  const { id, dateMs: initialDateMsParam } = useLocalSearchParams<{
    id?: string;
    dateMs?: string;
  }>();
  const parsedInitialDateMs = initialDateMsParam ? Number(initialDateMsParam) : NaN;
  const hasInitialDateParam = Number.isFinite(parsedInitialDateMs) && parsedInitialDateMs > 0;
  const isEdit = Boolean(id);
  const router = useRouter();
  const navigation = useNavigation();

  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const activeWedding = useAppStore((s) => s.activeWedding);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const [loading, setLoading] = useState(isEdit);
  const [saving, setSaving] = useState(false);

  const [scheduleRange, setScheduleRange] = useState<WeddingScheduleRange | null>(null);
  const [rangeModalVisible, setRangeModalVisible] = useState(false);

  const initialAnchorMs = hasInitialDateParam
    ? parsedInitialDateMs
    : activeWedding?.vivahDate ?? Date.now();

  const [title, setTitle] = useState('');
  const [titleHi, setTitleHi] = useState('');
  const [dateMs, setDateMs] = useState<number>(initialAnchorMs);
  const [startTimeMs, setStartTimeMs] = useState<number>(() =>
    defaultTimeMs(initialAnchorMs, 10, 0)
  );
  const [endTimeMs, setEndTimeMs] = useState<number>(() =>
    defaultTimeMs(initialAnchorMs, 12, 0)
  );
  const [allDay, setAllDay] = useState(false);
  const [venueName, setVenueName] = useState(activeWedding?.mainVenue ?? '');
  const [venueAddress, setVenueAddress] = useState('');
  const [mapUrl, setMapUrl] = useState('');
  const [muhuratNote, setMuhuratNote] = useState('');
  const [color, setColor] = useState(COLOR_SWATCHES[0]);
  const [notes, setNotes] = useState('');
  const [existingStatus, setExistingStatus] = useState<'planned' | 'cancelled' | 'done'>('planned');
  const [existingSortOrder, setExistingSortOrder] = useState(0);

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [overlaps, setOverlaps] = useState<EventRow[]>([]);
  const [savedVenues, setSavedVenues] = useState<SavedVenue[]>([]);

  useEffect(() => {
    navigation.setOptions({ title: isEdit ? 'Edit Event' : 'Add Event' });
  }, [isEdit, navigation]);

  useEffect(() => {
    if (!activeWeddingId) {
      setSavedVenues([]);
      setScheduleRange(null);
      return;
    }
    let mounted = true;
    Promise.all([
      listVenues(activeWeddingId).catch(() => [] as SavedVenue[]),
      getWeddingScheduleRange(activeWeddingId).catch(() => null),
    ]).then(([rows, range]) => {
      if (!mounted) return;
      setSavedVenues(rows);
      setScheduleRange(range);
      // Prompt user for Wedding Date Range first if creating an event before range is configured
      if (!isEdit && !range && !hasInitialDateParam) {
        setRangeModalVisible(true);
      }
    });
    return () => {
      mounted = false;
    };
  }, [activeWeddingId, isEdit, hasInitialDateParam]);

  const scheduleDays = useMemo(
    () => (scheduleRange ? buildScheduleDays(scheduleRange) : []),
    [scheduleRange]
  );

  const selectedDayKey = formatDayKey(dateMs);

  useEffect(() => {
    if (!id) return;
    let mounted = true;
    (async () => {
      try {
        const ev = await getEvent(id);
        if (!ev || !mounted) return;
        setTitle(ev.title);
        setTitleHi(ev.titleHi ?? '');
        setDateMs(ev.startAt);
        setStartTimeMs(ev.startAt);
        setEndTimeMs(ev.endAt);
        setAllDay(ev.allDay === 1);
        setVenueName(ev.venueName ?? '');
        setVenueAddress(ev.venueAddress ?? '');
        setMapUrl(ev.mapUrl ?? '');
        setMuhuratNote(ev.muhuratNote ?? '');
        setColor(ev.color ?? COLOR_SWATCHES[0]);
        setNotes(ev.notes ?? '');
        setExistingStatus(ev.status);
        setExistingSortOrder(ev.sortOrder);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => {
      mounted = false;
    };
  }, [id]);

  const computedTimes = useMemo(() => {
    if (allDay) {
      const d = new Date(dateMs);
      const startAt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 0, 0, 0, 0).getTime();
      const endAt = new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 0, 0).getTime();
      return { startAt, endAt };
    }
    const startAt = combineDateAndTime(dateMs, startTimeMs);
    const endAt = combineDateAndTime(dateMs, endTimeMs);
    return { startAt, endAt };
  }, [dateMs, startTimeMs, endTimeMs, allDay]);

  useEffect(() => {
    if (!activeWeddingId) return;
    const { startAt, endAt } = computedTimes;
    if (!allDay && endAt <= startAt) {
      setOverlaps([]);
      return;
    }

    let cancelled = false;
    checkOverlap(activeWeddingId, startAt, endAt, id)
      .then((rows) => {
        if (!cancelled) setOverlaps(rows);
      })
      .catch(() => {
        if (!cancelled) setOverlaps([]);
      });

    return () => {
      cancelled = true;
    };
  }, [activeWeddingId, computedTimes, allDay, id]);

  const handleSave = async (openDetailsAfter = false) => {
    if (!activeWeddingId) return;

    const { startAt, endAt } = computedTimes;

    const parsed = eventSchema.safeParse({
      title,
      titleHi: titleHi.trim() || null,
      startAt,
      endAt,
      allDay,
      venueName: venueName.trim() || null,
      venueAddress: venueAddress.trim() || null,
      mapUrl: mapUrl.trim() || null,
      muhuratNote: muhuratNote.trim() || null,
      color,
      notes: notes.trim() || null,
    });

    if (!parsed.success) {
      const nextErrors: Record<string, string> = {};
      for (const issue of parsed.error.issues) {
        const key = String(issue.path[0] ?? 'form');
        if (!nextErrors[key]) {
          nextErrors[key] = issue.message;
        }
      }
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSaving(true);
    try {
      const { eventId } = await saveEventWithReminders(
        {
          id,
          weddingId: activeWeddingId,
          title: parsed.data.title,
          titleHi: parsed.data.titleHi,
          startAt: parsed.data.startAt,
          endAt: parsed.data.endAt,
          allDay: parsed.data.allDay ? 1 : 0,
          venueName: parsed.data.venueName,
          venueAddress: parsed.data.venueAddress,
          mapUrl: parsed.data.mapUrl,
          muhuratNote: parsed.data.muhuratNote,
          color: parsed.data.color,
          notes: parsed.data.notes,
          status: existingStatus,
          sortOrder: existingSortOrder,
        },
        isEdit ? undefined : [1440, 120]
      );
      bumpRefresh();
      if (!isEdit && openDetailsAfter) {
        router.replace(`/events/${eventId}`);
      } else {
        router.back();
      }
    } catch (e) {
      console.error('Failed to save event:', e);
      Alert.alert('Error', 'Could not save event.');
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <View style={styles.center}>
          <ActivityIndicator size="large" color={palette.primary} />
        </View>
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scroll>
      {/* Wedding Date Range & Day-Wise Selector */}
      <Card style={styles.rangeCard}>
        <View style={styles.rangeHeader}>
          <View style={{ flex: 1 }}>
            <Text style={styles.rangeTitle}>
              {scheduleRange
                ? `Wedding Dates: ${formatDateShort(scheduleRange.coreStartMs)} – ${formatDateShort(scheduleRange.coreEndMs)}`
                : 'Step 1: Set Wedding Date Range'}
            </Text>
            <Text style={styles.rangeSub}>
              {scheduleRange
                ? `Showing ±${scheduleRange.bufferBeforeDays}d / +${scheduleRange.bufferAfterDays}d buffer • Tap a day below`
                : 'Select e.g. 18th to 21st (+2 extra days before/after) to organize rituals day-wise'}
            </Text>
          </View>
          <Button
            title={scheduleRange ? 'Change' : 'Set Dates'}
            icon="calendar-range"
            variant="outline"
            compact
            onPress={() => setRangeModalVisible(true)}
          />
        </View>

        {scheduleDays.length > 0 ? (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.dayChipsRow}
            style={{ marginTop: Spacing.sm }}
          >
            {scheduleDays.map((day) => {
              const active = day.dateKey === selectedDayKey;
              return (
                <Pressable
                  key={day.dateKey}
                  onPress={() => setDateMs(day.dateMs)}
                  style={[
                    styles.dayChip,
                    day.isBuffer && styles.dayChipBuffer,
                    active && styles.dayChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.dayChipTag,
                      active && styles.dayChipTextActive,
                    ]}
                  >
                    {day.tag}
                  </Text>
                  <Text
                    style={[
                      styles.dayChipDate,
                      active && styles.dayChipTextActive,
                    ]}
                  >
                    {day.shortDate}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        ) : null}
      </Card>

      {overlaps.length > 0 ? (
        <View style={styles.overlapBanner}>
          <MaterialCommunityIcons
            name="alert-outline"
            size={20}
            color={palette.warning}
          />
          <View style={styles.overlapTextWrap}>
            <Text style={styles.overlapTitle}>Schedule Overlap Detected</Text>
            <Text style={styles.overlapBody}>
              Overlaps with{' '}
              {overlaps
                .map((o) => `${o.title} (${formatTime(o.startAt)} - ${formatTime(o.endAt)})`)
                .join(', ')}
            </Text>
          </View>
        </View>
      ) : null}

      <FormField
        label="Event Title *"
        value={title}
        onChangeText={setTitle}
        placeholder="e.g. Haldi Ceremony"
        error={errors.title}
      />

      <FormField
        label="Hindi Title (Optional)"
        value={titleHi}
        onChangeText={setTitleHi}
        placeholder="e.g. हल्दी रस्म"
        error={errors.titleHi}
      />

      <NativeDateTimeField
        label="Date *"
        valueMs={dateMs}
        mode="date"
        onChangeMs={setDateMs}
      />

      <View style={styles.switchRow}>
        <Text style={styles.switchLabel}>All-Day Event</Text>
        <Switch
          value={allDay}
          onValueChange={setAllDay}
          trackColor={{ false: palette.borderStrong, true: palette.primarySoft }}
          thumbColor={allDay ? palette.primary : palette.surface}
        />
      </View>

      {!allDay ? (
        <View>
          <View style={styles.timeRow}>
            <View style={styles.timeCol}>
              <NativeDateTimeField
                label="Start Time *"
                valueMs={startTimeMs}
                mode="time"
                onChangeMs={(nextMs) => {
                  setStartTimeMs(nextMs);
                  if (errors.endAt) {
                    setErrors((prev) => ({ ...prev, endAt: '' }));
                  }
                }}
              />
            </View>
            <View style={styles.timeCol}>
              <NativeDateTimeField
                label="End Time *"
                valueMs={endTimeMs}
                mode="time"
                onChangeMs={(nextMs) => {
                  setEndTimeMs(nextMs);
                  if (errors.endAt) {
                    setErrors((prev) => ({ ...prev, endAt: '' }));
                  }
                }}
              />
            </View>
          </View>
          {errors.endAt ? <Text style={styles.timeError}>{errors.endAt}</Text> : null}
        </View>
      ) : null}

      {savedVenues.length > 0 ? (
        <View style={styles.savedVenuesSection}>
          <Text style={styles.savedVenuesLabel}>Saved Venues</Text>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.savedVenuesRow}
          >
            {savedVenues.map((v) => {
              const selected =
                venueName.trim().toLowerCase() === v.name.trim().toLowerCase();
              return (
                <Pressable
                  key={v.id}
                  onPress={() => {
                    setVenueName(v.name);
                    setVenueAddress(v.address ?? '');
                    setMapUrl(buildVenueMapUrl(v.lat, v.lng, v.name) ?? '');
                    setErrors((prev) => ({
                      ...prev,
                      venueName: '',
                      venueAddress: '',
                      mapUrl: '',
                    }));
                  }}
                  style={[
                    styles.venueChip,
                    selected && styles.venueChipSelected,
                  ]}
                >
                  <MaterialCommunityIcons
                    name="map-marker-outline"
                    size={15}
                    color={selected ? palette.primary : palette.textSecondary}
                  />
                  <Text
                    style={[
                      styles.venueChipText,
                      selected && styles.venueChipTextSelected,
                    ]}
                  >
                    {v.name}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}

      <FormField
        label="Venue Name"
        value={venueName}
        onChangeText={setVenueName}
        placeholder="e.g. Courtyard Lawn"
        error={errors.venueName}
      />

      <FormField
        label="Venue Address"
        value={venueAddress}
        onChangeText={setVenueAddress}
        placeholder="Full address or landmark"
        error={errors.venueAddress}
      />

      <FormField
        label="Google Maps / Geo Link"
        value={mapUrl}
        onChangeText={setMapUrl}
        placeholder="https://maps.google.com/..."
        autoCapitalize="none"
        error={errors.mapUrl}
      />

      <FormField
        label="Muhurat Note"
        value={muhuratNote}
        onChangeText={setMuhuratNote}
        placeholder="e.g. Shubh Muhurat 11:15 AM"
        error={errors.muhuratNote}
      />

      <View style={styles.swatchSection}>
        <Text style={styles.swatchLabel}>Event Color</Text>
        <View style={styles.swatchRow}>
          {COLOR_SWATCHES.map((swatch) => {
            const selected = color === swatch;
            return (
              <Pressable
                key={swatch}
                onPress={() => setColor(swatch)}
                style={[
                  styles.swatch,
                  { backgroundColor: swatch },
                  selected && styles.swatchSelected,
                ]}
              >
                {selected ? (
                  <MaterialCommunityIcons
                    name="check"
                    size={18}
                    color={palette.textInverse}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </View>
      </View>

      <FormField
        label="Notes"
        value={notes}
        onChangeText={setNotes}
        placeholder="Dress code, ritual items, or special instructions"
        multiline
        numberOfLines={3}
        style={styles.multilineInput}
        error={errors.notes}
      />

      <Button
        title={isEdit ? 'Update Event' : 'Save & Add Sub-Events / Action Items'}
        icon="check"
        loading={saving}
        onPress={() => handleSave(!isEdit)}
        style={styles.saveBtn}
      />
      {!isEdit ? (
        <Button
          title="Save & Return to Events"
          variant="outline"
          compact
          loading={saving}
          onPress={() => handleSave(false)}
          style={{ marginTop: Spacing.sm }}
        />
      ) : null}

      <ScheduleRangeModal
        visible={rangeModalVisible}
        initialRange={scheduleRange}
        defaultAnchorMs={activeWedding?.vivahDate ?? dateMs}
        onClose={() => setRangeModalVisible(false)}
        onSave={async (range) => {
          if (!activeWeddingId) return;
          const saved = await saveWeddingScheduleRange(activeWeddingId, range);
          setScheduleRange(saved);
          // Default event date to core start if user hasn't picked a custom day
          if (!isEdit && !hasInitialDateParam) {
            setDateMs(saved.coreStartMs);
          }
          bumpRefresh();
        }}
      />
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  overlapBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
    backgroundColor: palette.warningSoft,
    borderWidth: 1,
    borderColor: palette.warning,
    borderRadius: Radius.md,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  overlapTextWrap: {
    flex: 1,
  },
  overlapTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.warning,
  },
  overlapBody: {
    fontSize: 13,
    color: palette.text,
    marginTop: 2,
  },
  switchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    paddingVertical: Spacing.sm,
    marginBottom: Spacing.md,
  },
  switchLabel: {
    fontSize: 15,
    fontWeight: '600',
    color: palette.text,
  },
  timeRow: {
    flexDirection: 'row',
    gap: Spacing.md,
  },
  timeCol: {
    flex: 1,
  },
  timeError: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.danger,
    marginTop: -Spacing.xs,
    marginBottom: Spacing.md,
  },
  savedVenuesSection: {
    marginBottom: Spacing.md,
  },
  savedVenuesLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: Spacing.xs,
  },
  savedVenuesRow: {
    flexDirection: 'row',
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  venueChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.pill,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  venueChipSelected: {
    backgroundColor: palette.primarySoft,
    borderColor: palette.primary,
  },
  venueChipText: {
    fontSize: 13,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  venueChipTextSelected: {
    color: palette.primary,
    fontWeight: '700',
  },
  swatchSection: {
    marginBottom: Spacing.md,
  },
  swatchLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: palette.textSecondary,
    marginBottom: Spacing.sm,
  },
  swatchRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.sm,
  },
  swatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
  },
  swatchSelected: {
    borderWidth: 2.5,
    borderColor: palette.text,
  },
  multilineInput: {
    minHeight: 88,
    textAlignVertical: 'top',
  },
  saveBtn: {
    marginTop: Spacing.sm,
  },
  rangeCard: {
    marginBottom: Spacing.md,
  },
  rangeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  rangeTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.text,
  },
  rangeSub: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
  dayChipsRow: {
    gap: Spacing.xs,
    paddingVertical: 2,
  },
  dayChip: {
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.md,
    borderWidth: 1,
    borderColor: palette.borderStrong,
    backgroundColor: palette.surfaceAlt,
    alignItems: 'center',
    minWidth: 74,
  },
  dayChipBuffer: {
    borderStyle: 'dashed',
  },
  dayChipActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  dayChipTag: {
    fontSize: 10,
    fontWeight: '800',
    color: palette.textMuted,
    textTransform: 'uppercase',
  },
  dayChipDate: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.text,
    marginTop: 1,
  },
  dayChipTextActive: {
    color: palette.textInverse,
  },
});

