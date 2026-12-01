import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { useLocalSearchParams, useNavigation, useRouter } from 'expo-router';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { guest, guestEvent } from '@/db/schema';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Card } from '@/components/ui/Card';
import { Badge, BadgeTone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { EmptyState } from '@/components/ui/EmptyState';
import { FormField } from '@/components/ui/FormField';
import { KeyboardModal } from '@/components/ui/KeyboardModal';
import { NativeDateTimeField } from '@/components/ui/NativeDateTimeField';
import { ProgressBar } from '@/components/events/ProgressBar';
import { format } from 'date-fns';
import { RitualPatternBg } from '@/components/ui/RitualPatternBg';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import {
  addChecklistItem,
  ChecklistItemRow,
  createSubEvent,
  EventRow,
  getEvent,
  listChecklist,
  listSubEvents,
  softDeleteChecklistItem,
  softDeleteEvent,
  softDeleteSubEvent,
  SubEventRow,
  toggleChecklistItem,
  toggleEventDone,
  toggleSubEventDone,
  updateEvent,
  updateSubEvent,
} from '@/repositories/eventRepo';
import {
  ExpenseWithPayments,
  listExpensesWithPayments,
} from '@/repositories/expenseRepo';
import { GuestRow } from '@/repositories/guestRepo';
import { eventPhase, EventPhase, isEventPastPlanned } from '@/services/eventService';
import { formatDateFull, formatTime } from '@/utils/dates';
import { formatRupees } from '@/utils/money';

type DetailTab = 'info' | 'subevents' | 'checklist' | 'expenses' | 'guests' | 'sms';

const TABS: Array<{ key: DetailTab; label: string }> = [
  { key: 'info', label: 'Info' },
  { key: 'subevents', label: 'Sub-Events' },
  { key: 'checklist', label: 'Action Items' },
  { key: 'expenses', label: 'Expenses' },
  { key: 'guests', label: 'Guests' },
  { key: 'sms', label: 'SMS' },
];

const PHASE_BADGE: Record<EventPhase, { label: string; tone: BadgeTone }> = {
  upcoming: { label: 'Upcoming', tone: 'info' },
  running: { label: 'Running', tone: 'success' },
  done: { label: 'Done', tone: 'neutral' },
  cancelled: { label: 'Cancelled', tone: 'danger' },
};

export default function EventDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const navigation = useNavigation();

  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const bumpRefresh = useAppStore((s) => s.bumpRefresh);
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);

  const [activeTab, setActiveTab] = useState<DetailTab>('info');
  const [loading, setLoading] = useState(true);
  const [eventData, setEventData] = useState<EventRow | null>(null);
  const [subEvents, setSubEvents] = useState<SubEventRow[]>([]);
  const [checklist, setChecklist] = useState<ChecklistItemRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseWithPayments[]>([]);
  const [invitedGuests, setInvitedGuests] = useState<GuestRow[]>([]);
  const [newItemTitle, setNewItemTitle] = useState('');
  const [addingItem, setAddingItem] = useState(false);

  // Sub-event modal state
  const [subModalVisible, setSubModalVisible] = useState(false);
  const [editingSub, setEditingSub] = useState<SubEventRow | null>(null);
  const [subTitle, setSubTitle] = useState('');
  const [subTitleHi, setSubTitleHi] = useState('');
  const [subStartMs, setSubStartMs] = useState<number>(Date.now());
  const [subEndMs, setSubEndMs] = useState<number>(Date.now() + 3600_000);
  const [subVenue, setSubVenue] = useState('');
  const [subNotes, setSubNotes] = useState('');
  const [savingSub, setSavingSub] = useState(false);

  const loadData = useCallback(async () => {
    if (!id || !activeWeddingId) {
      setLoading(false);
      return;
    }
    try {
      const [ev, subs, cl, exps, guestRows] = await Promise.all([
        getEvent(id),
        listSubEvents(id),
        listChecklist(id),
        listExpensesWithPayments(activeWeddingId, { eventId: id }),
        db
          .select({ guest })
          .from(guestEvent)
          .innerJoin(guest, eq(guestEvent.guestId, guest.id))
          .where(and(eq(guestEvent.eventId, id), isNull(guest.deletedAt)))
          .orderBy(asc(guest.name)),
      ]);
      setEventData(ev);
      setSubEvents(subs);
      setChecklist(cl);
      setExpenses(exps);
      setInvitedGuests(guestRows.map((r) => r.guest));
      if (ev) {
        navigation.setOptions({ title: ev.title });
      }
    } catch (e) {
      console.error('Failed to load event detail:', e);
    } finally {
      setLoading(false);
    }
  }, [id, activeWeddingId, navigation]);

  useEffect(() => {
    loadData();
  }, [loadData, refreshTick]);

  const expenseTotals = useMemo(() => {
    let total = 0;
    let paid = 0;
    for (const e of expenses) {
      total += e.totalPaise;
      paid += e.paidPaise;
    }
    return { total, paid, balance: total - paid };
  }, [expenses]);

  const guestTotals = useMemo(() => {
    let expectedHeads = 0;
    let confirmedHeads = 0;
    for (const g of invitedGuests) {
      if (g.rsvp !== 'declined') {
        expectedHeads += g.partySize;
      }
      if (g.rsvp === 'confirmed') {
        confirmedHeads += g.partySize;
      }
    }
    return { count: invitedGuests.length, expectedHeads, confirmedHeads };
  }, [invitedGuests]);

  const handleToggleDone = async () => {
    if (!id) return;
    await toggleEventDone(id);
    bumpRefresh();
  };

  const openSubModal = (sub?: SubEventRow) => {
    setEditingSub(sub ?? null);
    if (sub) {
      setSubTitle(sub.title);
      setSubTitleHi(sub.titleHi ?? '');
      setSubStartMs(sub.startAt);
      setSubEndMs(sub.endAt);
      setSubVenue(sub.venueName ?? '');
      setSubNotes(sub.notes ?? '');
    } else {
      const baseStart = eventData?.startAt ?? Date.now();
      const baseEnd = Math.min(baseStart + 60 * 60_000, eventData?.endAt ?? baseStart + 60 * 60_000);
      setSubTitle('');
      setSubTitleHi('');
      setSubStartMs(baseStart);
      setSubEndMs(baseEnd >= baseStart ? baseEnd : baseStart + 30 * 60_000);
      setSubVenue(eventData?.venueName ?? '');
      setSubNotes('');
    }
    setSubModalVisible(true);
  };

  const handleSaveSubEvent = async () => {
    if (!id || !activeWeddingId) return;
    if (!subTitle.trim()) {
      Alert.alert('Validation', 'Please enter a sub-event title.');
      return;
    }
    const safeEnd = subEndMs > subStartMs ? subEndMs : subStartMs + 30 * 60_000;
    setSavingSub(true);
    try {
      if (editingSub) {
        await updateSubEvent(editingSub.id, {
          title: subTitle.trim(),
          titleHi: subTitleHi.trim() || null,
          startAt: subStartMs,
          endAt: safeEnd,
          venueName: subVenue.trim() || null,
          notes: subNotes.trim() || null,
        });
      } else {
        await createSubEvent(activeWeddingId, id, {
          title: subTitle.trim(),
          titleHi: subTitleHi.trim() || null,
          startAt: subStartMs,
          endAt: safeEnd,
          venueName: subVenue.trim() || null,
          notes: subNotes.trim() || null,
          status: 'planned',
          sortOrder: subEvents.length,
        });
      }
      setSubEvents(await listSubEvents(id));
      setSubModalVisible(false);
      bumpRefresh();
    } finally {
      setSavingSub(false);
    }
  };

  const handleToggleSubEvent = async (subId: string) => {
    await toggleSubEventDone(subId);
    if (id) {
      setSubEvents(await listSubEvents(id));
      bumpRefresh();
    }
  };

  const handleDeleteSubEvent = (sub: SubEventRow) => {
    Alert.alert('Delete Sub-Event', `Remove "${sub.title}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete',
        style: 'destructive',
        onPress: async () => {
          await softDeleteSubEvent(sub.id);
          if (id) {
            setSubEvents(await listSubEvents(id));
            bumpRefresh();
          }
        },
      },
    ]);
  };

  const handleCancelEvent = () => {
    if (!id) return;
    Alert.alert('Cancel Event', 'Mark this event as cancelled?', [
      { text: 'No', style: 'cancel' },
      {
        text: 'Cancel Event',
        style: 'destructive',
        onPress: async () => {
          await updateEvent(id, { status: 'cancelled' });
          bumpRefresh();
        },
      },
    ]);
  };

  const handleDeleteEvent = () => {
    if (!id) return;
    Alert.alert(
      'Delete Event',
      'Move this event to trash? Linked checklist items and reminders will also be removed.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            await softDeleteEvent(id);
            bumpRefresh();
            router.back();
          },
        },
      ]
    );
  };

  const handleAddChecklist = async () => {
    if (!id || !newItemTitle.trim()) return;
    setAddingItem(true);
    try {
      await addChecklistItem(id, newItemTitle.trim());
      setNewItemTitle('');
      const updated = await listChecklist(id);
      setChecklist(updated);
      bumpRefresh();
    } finally {
      setAddingItem(false);
    }
  };

  const handleToggleChecklist = async (itemId: string) => {
    await toggleChecklistItem(itemId);
    if (id) {
      setChecklist(await listChecklist(id));
      bumpRefresh();
    }
  };

  const handleDeleteChecklist = async (itemId: string) => {
    await softDeleteChecklistItem(itemId);
    if (id) {
      setChecklist(await listChecklist(id));
      bumpRefresh();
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

  if (!eventData) {
    return (
      <ScreenContainer>
        <EmptyState
          icon="calendar-remove"
          title="Event not found"
          actionTitle="Go Back"
          onAction={() => router.back()}
        />
      </ScreenContainer>
    );
  }

  const phase = eventPhase(eventData);
  const pastPlanned = isEventPastPlanned(eventData);
  const phaseMeta = pastPlanned
    ? { label: 'Due (Mark Done)', tone: 'warning' as BadgeTone }
    : PHASE_BADGE[phase];
  const accent = eventData.color ?? palette.primary;
  const doneChecklistCount = checklist.filter((c) => c.isDone === 1).length;
  const doneSubCount = subEvents.filter((s) => s.status === 'done').length;

  return (
    <ScreenContainer scroll>
      {/* Modern Hero Header Card */}
      <View style={[styles.heroCard, { borderTopColor: accent }]}>
        <RitualPatternBg
          title={eventData.title}
          templateKey={eventData.templateKey}
          color={eventData.color}
          opacity={0.14}
        />

        <View style={styles.heroTopRow}>
          <View style={[styles.dateTile, { backgroundColor: palette.primarySoft }]}>
            <Text style={[styles.dateTileDay, { color: palette.primary }]}>
              {format(new Date(eventData.startAt), 'dd')}
            </Text>
            <Text style={[styles.dateTileMonth, { color: palette.primary }]}>
              {format(new Date(eventData.startAt), 'MMM').toUpperCase()}
            </Text>
          </View>

          <View style={styles.headerTitleWrap}>
            <View style={styles.heroBadgeRow}>
              <Badge label={phaseMeta.label} tone={phaseMeta.tone} />
              {eventData.muhuratNote || eventData.muhuratAt ? (
                <Badge
                  label={`Muhurat: ${
                    eventData.muhuratNote || formatTime(eventData.muhuratAt!)
                  }`}
                  tone="warning"
                />
              ) : null}
            </View>
            <Text style={styles.title}>{eventData.title}</Text>
            {eventData.titleHi ? (
              <Text style={styles.titleHi}>{eventData.titleHi}</Text>
            ) : null}
          </View>
        </View>

        <View style={styles.heroTimeBar}>
          <View style={styles.metaRow}>
            <MaterialCommunityIcons
              name="calendar"
              size={15}
              color={palette.textSecondary}
            />
            <Text style={styles.metaText}>{formatDateFull(eventData.startAt)}</Text>
          </View>
          <View style={styles.metaRow}>
            <MaterialCommunityIcons
              name="clock-outline"
              size={15}
              color={palette.textSecondary}
            />
            <Text style={styles.metaText}>
              {eventData.allDay === 1
                ? 'All Day'
                : `${formatTime(eventData.startAt)} – ${formatTime(eventData.endAt)}`}
            </Text>
          </View>
        </View>

        {/* Quick Metrics Strip */}
        <View style={styles.metricsStrip}>
          <Pressable
            onPress={() => setActiveTab('subevents')}
            style={styles.metricCell}
          >
            <Text style={styles.metricVal}>
              {doneSubCount}/{subEvents.length}
            </Text>
            <Text style={styles.metricLabel}>Sub-Events</Text>
          </Pressable>
          <View style={styles.metricDivider} />
          <Pressable
            onPress={() => setActiveTab('checklist')}
            style={styles.metricCell}
          >
            <Text style={styles.metricVal}>
              {doneChecklistCount}/{checklist.length}
            </Text>
            <Text style={styles.metricLabel}>Action Items</Text>
          </Pressable>
          <View style={styles.metricDivider} />
          <Pressable
            onPress={() => setActiveTab('expenses')}
            style={styles.metricCell}
          >
            <Text style={[styles.metricVal, { color: palette.primary }]}>
              {formatRupees(expenseTotals.total)}
            </Text>
            <Text style={styles.metricLabel}>Expenses</Text>
          </Pressable>
          <View style={styles.metricDivider} />
          <Pressable
            onPress={() => setActiveTab('guests')}
            style={styles.metricCell}
          >
            <Text style={[styles.metricVal, { color: palette.success }]}>
              {guestTotals.expectedHeads}
            </Text>
            <Text style={styles.metricLabel}>Heads</Text>
          </Pressable>
        </View>

        {/* Action Items Readiness Progress Bar */}
        {eventData.status !== 'cancelled' ? (
          <View style={styles.readinessWrap}>
            <ProgressBar
              done={doneChecklistCount}
              total={checklist.length}
              label="Readiness (Action Items)"
              emptyLabel="No action items yet"
              showStatusChip
              completedStatus={eventData.status === 'done'}
            />
          </View>
        ) : null}

        {/* Compact Icon Actions (Done / Undone, Edit, Cancel, Delete) */}
        <View style={styles.actionsRow}>
          {eventData.status !== 'cancelled' ? (
            <Pressable
              onPress={handleToggleDone}
              style={[
                styles.pillAction,
                {
                  backgroundColor:
                    eventData.status === 'done'
                      ? palette.warningSoft
                      : palette.successSoft,
                },
              ]}
            >
              <MaterialCommunityIcons
                name={
                  eventData.status === 'done'
                    ? 'undo-variant'
                    : 'check-circle-outline'
                }
                size={16}
                color={
                  eventData.status === 'done' ? palette.warning : palette.success
                }
              />
              <Text
                style={[
                  styles.pillActionText,
                  {
                    color:
                      eventData.status === 'done'
                        ? palette.warning
                        : palette.success,
                  },
                ]}
              >
                {eventData.status === 'done' ? 'Mark Undone' : 'Mark Done'}
              </Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={() => router.push(`/events/form?id=${eventData.id}`)}
            style={[styles.pillAction, { backgroundColor: palette.primarySoft }]}
          >
            <MaterialCommunityIcons name="pencil-outline" size={16} color={palette.primary} />
            <Text style={[styles.pillActionText, { color: palette.primary }]}>Edit</Text>
          </Pressable>
          {eventData.status !== 'cancelled' ? (
            <Pressable
              onPress={handleCancelEvent}
              style={[styles.pillAction, { backgroundColor: palette.warningSoft }]}
            >
              <MaterialCommunityIcons name="close-circle-outline" size={16} color={palette.warning} />
              <Text style={[styles.pillActionText, { color: palette.warning }]}>Cancel</Text>
            </Pressable>
          ) : null}
          <Pressable
            onPress={handleDeleteEvent}
            style={[styles.pillAction, { backgroundColor: palette.dangerSoft }]}
          >
            <MaterialCommunityIcons name="trash-can-outline" size={16} color={palette.danger} />
            <Text style={[styles.pillActionText, { color: palette.danger }]}>Delete</Text>
          </Pressable>
        </View>
      </View>

      {/* 5 Tabs */}
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.tabsRow}
      >
        {TABS.map((tab) => {
          const active = activeTab === tab.key;
          const count =
            tab.key === 'subevents'
              ? subEvents.length
              : tab.key === 'checklist'
                ? checklist.length
                : tab.key === 'expenses'
                  ? expenses.length
                  : tab.key === 'guests'
                    ? invitedGuests.length
                    : null;
          return (
            <Pressable
              key={tab.key}
              onPress={() => setActiveTab(tab.key)}
              style={[
                styles.tabPill,
                active && {
                  backgroundColor: palette.primary,
                  borderColor: palette.primary,
                },
              ]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {tab.label}
                {count !== null && count > 0 ? ` (${count})` : ''}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>

      {/* Tab Content */}
      {activeTab === 'info' ? (
        <Card style={styles.tabCard}>
          <Text style={styles.sectionLabel}>Venue</Text>
          <Text style={styles.sectionValue}>
            {eventData.venueName || 'Not specified'}
          </Text>
          {eventData.venueAddress ? (
            <Text style={styles.sectionSub}>{eventData.venueAddress}</Text>
          ) : null}
          {eventData.mapUrl ? (
            <Pressable
              onPress={() => Linking.openURL(eventData.mapUrl!).catch(() => {})}
              style={styles.mapLinkBtn}
            >
              <MaterialCommunityIcons
                name="map-marker-radius"
                size={16}
                color={palette.primary}
              />
              <Text style={styles.mapLinkText}>Open Map Link</Text>
            </Pressable>
          ) : null}

          <View style={styles.divider} />

          <Text style={styles.sectionLabel}>Notes</Text>
          <Text style={styles.sectionValue}>
            {eventData.notes || 'No notes added yet.'}
          </Text>
        </Card>
      ) : null}

      {activeTab === 'subevents' ? (
        <View>
          <View style={styles.subHeaderRow}>
            <Text style={styles.subSummaryText}>
              {doneSubCount}/{subEvents.length} sub-events done
            </Text>
            <Button
              title="+ Add Sub-Event"
              icon="plus"
              compact
              onPress={() => openSubModal()}
            />
          </View>

          {subEvents.length === 0 ? (
            <EmptyState
              icon="calendar-plus"
              title="No sub-events added yet"
              subtitle="Break down this ceremony into rituals or stages (e.g. Parchhan, Jaimala, Pheras, Vidaai)."
              actionTitle="+ Add Sub-Event"
              onAction={() => openSubModal()}
            />
          ) : (
            subEvents.map((sub) => {
              const subDone = sub.status === 'done';
              return (
                <Card key={sub.id} style={styles.listItemCard}>
                  <View style={styles.subRow}>
                    <Pressable
                      onPress={() => handleToggleSubEvent(sub.id)}
                      hitSlop={8}
                      accessibilityLabel={
                        subDone ? 'Mark sub-event undone' : 'Mark sub-event done'
                      }
                    >
                      <MaterialCommunityIcons
                        name={
                          subDone
                            ? 'checkbox-marked-circle'
                            : 'checkbox-blank-circle-outline'
                        }
                        size={24}
                        color={subDone ? palette.success : palette.textMuted}
                      />
                    </Pressable>
                    <View style={styles.subBody}>
                      <Text
                        style={[
                          styles.subTitle,
                          subDone && styles.checklistTitleDone,
                        ]}
                      >
                        {sub.title}
                      </Text>
                      {sub.titleHi ? (
                        <Text style={styles.subTitleHi}>{sub.titleHi}</Text>
                      ) : null}
                      <Text style={styles.subMeta}>
                        {formatTime(sub.startAt)} – {formatTime(sub.endAt)}
                        {sub.venueName ? ` • ${sub.venueName}` : ''}
                      </Text>
                      {sub.notes ? (
                        <Text style={styles.subNotes}>{sub.notes}</Text>
                      ) : null}
                    </View>
                    <View style={styles.subActions}>
                      <Pressable onPress={() => openSubModal(sub)} hitSlop={8}>
                        <MaterialCommunityIcons
                          name="pencil-outline"
                          size={19}
                          color={palette.textSecondary}
                        />
                      </Pressable>
                      <Pressable
                        onPress={() => handleDeleteSubEvent(sub)}
                        hitSlop={8}
                      >
                        <MaterialCommunityIcons
                          name="trash-can-outline"
                          size={19}
                          color={palette.danger}
                        />
                      </Pressable>
                    </View>
                  </View>
                </Card>
              );
            })
          )}
        </View>
      ) : null}

      {activeTab === 'checklist' ? (
        <View>
          <Card style={styles.readinessCard}>
            <ProgressBar
              done={doneChecklistCount}
              total={checklist.length}
              label="Pre-Event Action Items Readiness"
              emptyLabel="No action items yet"
              showStatusChip
              completedStatus={eventData.status === 'done'}
            />
          </Card>

          <View style={styles.addChecklistRow}>
            <TextInput
              style={styles.checklistInput}
              value={newItemTitle}
              onChangeText={setNewItemTitle}
              placeholder="Add action item (e.g. Book Pandit, Arrange thali)..."
              placeholderTextColor={palette.textMuted}
              onSubmitEditing={handleAddChecklist}
            />
            <Button
              title="Add"
              compact
              loading={addingItem}
              onPress={handleAddChecklist}
            />
          </View>

          {checklist.length === 0 ? (
            <EmptyState
              icon="checkbox-marked-outline"
              title="No action items yet"
              subtitle="Add preparation action items to track if this event is ready."
            />
          ) : (
            checklist.map((item) => {
              const done = item.isDone === 1;
              return (
                <Card key={item.id} style={styles.listItemCard}>
                  <View style={styles.checklistItemRow}>
                    <Pressable
                      onPress={() => handleToggleChecklist(item.id)}
                      style={styles.checklistToggle}
                    >
                      <MaterialCommunityIcons
                        name={done ? 'checkbox-marked' : 'checkbox-blank-outline'}
                        size={24}
                        color={done ? palette.success : palette.textSecondary}
                      />
                      <Text
                        style={[
                          styles.checklistTitle,
                          done && styles.checklistTitleDone,
                        ]}
                      >
                        {item.title}
                      </Text>
                    </Pressable>
                    <Pressable
                      onPress={() => handleDeleteChecklist(item.id)}
                      hitSlop={8}
                    >
                      <MaterialCommunityIcons
                        name="trash-can-outline"
                        size={20}
                        color={palette.danger}
                      />
                    </Pressable>
                  </View>
                </Card>
              );
            })
          )}
        </View>
      ) : null}

      {activeTab === 'expenses' ? (
        <View>
          <Card style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Total</Text>
                <Text style={styles.summaryVal}>
                  {formatRupees(expenseTotals.total)}
                </Text>
              </View>
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Paid</Text>
                <Text style={[styles.summaryVal, { color: palette.success }]}>
                  {formatRupees(expenseTotals.paid)}
                </Text>
              </View>
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Balance</Text>
                <Text style={[styles.summaryVal, { color: palette.primary }]}>
                  {formatRupees(expenseTotals.balance)}
                </Text>
              </View>
            </View>
          </Card>

          <Button
            title="+ Add Expense for Event"
            icon="plus"
            compact
            onPress={() => router.push(`/expenses/form?eventId=${eventData.id}`)}
            style={styles.inlineBtn}
          />

          {expenses.length === 0 ? (
            <EmptyState
              icon="currency-inr"
              title="No linked expenses"
              subtitle="Expenses linked to this event will appear here."
            />
          ) : (
            expenses.map((exp) => (
              <Card
                key={exp.id}
                onPress={() => router.push(`/expenses/${exp.id}`)}
                style={styles.listItemCard}
              >
                <View style={styles.expenseRow}>
                  <View style={styles.expenseLeft}>
                    <Text style={styles.expenseTitle}>{exp.title}</Text>
                    <Text style={styles.expenseSub}>
                      {exp.category?.name ?? 'Uncategorized'}
                      {exp.vendor ? ` • ${exp.vendor.name}` : ''}
                    </Text>
                  </View>
                  <View style={styles.expenseRight}>
                    <Text style={styles.expenseAmount}>
                      {formatRupees(exp.totalPaise)}
                    </Text>
                    <Badge
                      label={exp.status.toUpperCase()}
                      tone={
                        exp.status === 'paid'
                          ? 'success'
                          : exp.status === 'partial'
                            ? 'warning'
                            : 'danger'
                      }
                    />
                  </View>
                </View>
              </Card>
            ))
          )}
        </View>
      ) : null}

      {activeTab === 'guests' ? (
        <View>
          <Card style={styles.summaryCard}>
            <View style={styles.summaryRow}>
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Invited Families</Text>
                <Text style={styles.summaryVal}>{guestTotals.count}</Text>
              </View>
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Expected Heads</Text>
                <Text style={[styles.summaryVal, { color: palette.primary }]}>
                  {guestTotals.expectedHeads}
                </Text>
              </View>
              <View style={styles.summaryCol}>
                <Text style={styles.summaryLabel}>Confirmed</Text>
                <Text style={[styles.summaryVal, { color: palette.success }]}>
                  {guestTotals.confirmedHeads}
                </Text>
              </View>
            </View>
          </Card>

          {invitedGuests.length === 0 ? (
            <EmptyState
              icon="account-group-outline"
              title="No guests invited yet"
              subtitle="Assign guests to this event from the Guests tab."
            />
          ) : (
            invitedGuests.map((g) => (
              <Card key={g.id} style={styles.listItemCard}>
                <View style={styles.guestRow}>
                  <View style={styles.guestInfo}>
                    <Text style={styles.guestName}>{g.name}</Text>
                    <Text style={styles.guestSub}>
                      {g.partySize} {g.partySize === 1 ? 'person' : 'people'}
                      {g.village ? ` • ${g.village}` : ''}
                    </Text>
                  </View>
                  <Badge
                    label={g.rsvp.toUpperCase()}
                    tone={
                      g.rsvp === 'confirmed'
                        ? 'success'
                        : g.rsvp === 'declined'
                          ? 'danger'
                          : 'warning'
                    }
                  />
                </View>
              </Card>
            ))
          )}
        </View>
      ) : null}

      {activeTab === 'sms' ? (
        <Card style={styles.tabCard}>
          <View style={styles.smsCenter}>
            <View style={styles.smsIconWrap}>
              <MaterialCommunityIcons
                name="message-text-outline"
                size={32}
                color={palette.primary}
              />
            </View>
            <Text style={styles.smsTitle}>Send Event Invites & Updates</Text>
            <Text style={styles.smsSub}>
              Use your device SMS composer to notify guests invited to {eventData.title}.
            </Text>
            <Button
              title="Open SMS Messaging"
              icon="send"
              onPress={() => router.push('/sms')}
              style={styles.smsBtn}
            />
          </View>
        </Card>
      ) : null}

      {/* Add / Edit Sub-Event Modal */}
      <KeyboardModal
        visible={subModalVisible}
        onClose={() => setSubModalVisible(false)}
        align="bottom"
      >
        <View style={styles.modalCard}>
          <Text style={styles.modalTitle}>
            {editingSub ? 'Edit Sub-Event' : 'Add Sub-Event'}
          </Text>
          <FormField
            label="Sub-Event Title *"
            value={subTitle}
            onChangeText={setSubTitle}
            placeholder="e.g. Baraat Swagat / Jaimala / Pheras"
          />
          <FormField
            label="Hindi Title (Optional)"
            value={subTitleHi}
            onChangeText={setSubTitleHi}
            placeholder="e.g. जयमाला / फेरे"
          />
          <View style={styles.timeRow}>
            <View style={{ flex: 1 }}>
              <NativeDateTimeField
                label="Start Time"
                valueMs={subStartMs}
                mode="time"
                onChangeMs={setSubStartMs}
              />
            </View>
            <View style={{ flex: 1 }}>
              <NativeDateTimeField
                label="End Time"
                valueMs={subEndMs}
                mode="time"
                onChangeMs={setSubEndMs}
              />
            </View>
          </View>
          <FormField
            label="Venue / Spot (Optional)"
            value={subVenue}
            onChangeText={setSubVenue}
            placeholder="e.g. Main Mandap / Lawn Gate"
          />
          <FormField
            label="Notes (Optional)"
            value={subNotes}
            onChangeText={setSubNotes}
            placeholder="Key people or special instructions"
            multiline
          />
          <View style={styles.modalFooter}>
            <Button
              title="Cancel"
              variant="outline"
              compact
              onPress={() => setSubModalVisible(false)}
              style={{ flex: 1 }}
            />
            <Button
              title={editingSub ? 'Update' : 'Save Sub-Event'}
              compact
              loading={savingSub}
              onPress={handleSaveSubEvent}
              style={{ flex: 1.3 }}
            />
          </View>
        </View>
      </KeyboardModal>
    </ScreenContainer>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerCard: {
    marginBottom: Spacing.md,
  },
  headerTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  headerTitleWrap: {
    flex: 1,
  },
  title: {
    fontSize: 20,
    fontWeight: '800',
    color: palette.text,
  },
  titleHi: {
    fontSize: 15,
    color: palette.textSecondary,
    marginTop: 2,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.sm,
  },
  metaText: {
    fontSize: 14,
    color: palette.textSecondary,
  },
  badgeWrap: {
    marginTop: Spacing.sm,
  },
  actionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.xs,
    marginTop: Spacing.md,
  },
  actionBtn: {
    minWidth: 90,
  },
  tabsRow: {
    gap: Spacing.xs,
    paddingBottom: Spacing.md,
  },
  tabPill: {
    paddingHorizontal: Spacing.lg,
    paddingVertical: Spacing.sm,
    borderRadius: Radius.pill,
    backgroundColor: palette.surface,
    borderWidth: 1,
    borderColor: palette.border,
  },
  tabPillActive: {
    backgroundColor: palette.primary,
    borderColor: palette.primary,
  },
  tabText: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  tabTextActive: {
    color: palette.textInverse,
  },
  tabCard: {
    marginBottom: Spacing.lg,
  },
  sectionLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  sectionValue: {
    fontSize: 15,
    fontWeight: '600',
    color: palette.text,
    marginTop: 4,
  },
  sectionSub: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 2,
  },
  mapLinkBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: Spacing.sm,
  },
  mapLinkText: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.primary,
  },
  divider: {
    height: 1,
    backgroundColor: palette.border,
    marginVertical: Spacing.md,
  },
  addChecklistRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginBottom: Spacing.md,
  },
  checklistInput: {
    flex: 1,
    backgroundColor: palette.surface,
    borderWidth: 1.2,
    borderColor: palette.borderStrong,
    borderRadius: Radius.md,
    paddingHorizontal: Spacing.md,
    fontSize: 15,
    color: palette.text,
  },
  listItemCard: {
    marginBottom: Spacing.sm,
  },
  checklistItemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  checklistToggle: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  checklistTitle: {
    flex: 1,
    fontSize: 15,
    fontWeight: '600',
    color: palette.text,
  },
  checklistTitleDone: {
    textDecorationLine: 'line-through',
    color: palette.textMuted,
  },
  summaryCard: {
    marginBottom: Spacing.md,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  summaryCol: {
    flex: 1,
    alignItems: 'center',
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  summaryVal: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.text,
    marginTop: 2,
  },
  inlineBtn: {
    marginBottom: Spacing.md,
  },
  expenseRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  expenseLeft: {
    flex: 1,
  },
  expenseTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  expenseSub: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 2,
  },
  expenseRight: {
    alignItems: 'flex-end',
    gap: 4,
  },
  expenseAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.text,
  },
  guestRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  guestInfo: {
    flex: 1,
  },
  guestName: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  guestSub: {
    fontSize: 13,
    color: palette.textSecondary,
    marginTop: 2,
  },
  smsCenter: {
    alignItems: 'center',
    paddingVertical: Spacing.lg,
  },
  smsIconWrap: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: palette.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.md,
  },
  smsTitle: {
    fontSize: 17,
    fontWeight: '700',
    color: palette.text,
  },
  smsSub: {
    fontSize: 13,
    color: palette.textSecondary,
    textAlign: 'center',
    marginTop: 4,
    marginBottom: Spacing.lg,
  },
  smsBtn: {
    minWidth: 200,
  },
  heroCard: {
    backgroundColor: palette.surface,
    borderRadius: Radius.xl,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: palette.border,
    borderTopWidth: 4,
    padding: Spacing.lg,
    marginBottom: Spacing.md,
    overflow: 'hidden',
    ...Shadows.card,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.md,
  },
  dateTile: {
    width: 58,
    height: 64,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateTileDay: {
    fontSize: 23,
    fontWeight: '900',
    lineHeight: 26,
  },
  dateTileMonth: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  heroBadgeRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 4,
  },
  heroTimeBar: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.border,
  },
  metricsStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.surfaceAlt,
    borderRadius: Radius.md,
    paddingVertical: Spacing.sm,
    marginTop: Spacing.md,
  },
  metricCell: {
    flex: 1,
    alignItems: 'center',
  },
  metricVal: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.text,
  },
  metricLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: palette.textMuted,
    marginTop: 1,
  },
  metricDivider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
    backgroundColor: palette.borderStrong,
  },
  pillAction: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: Spacing.md,
    paddingVertical: 7,
    borderRadius: Radius.pill,
  },
  pillActionText: {
    fontSize: 12,
    fontWeight: '700',
  },
  readinessWrap: {
    marginTop: Spacing.md,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.border,
  },
  readinessCard: {
    marginBottom: Spacing.md,
  },
  subHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  subSummaryText: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  subRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: Spacing.sm,
  },
  subBody: {
    flex: 1,
    gap: 2,
  },
  subTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  subTitleHi: {
    fontSize: 12,
    color: palette.textSecondary,
  },
  subMeta: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.primary,
    marginTop: 2,
  },
  subNotes: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
  subActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  modalCard: {
    backgroundColor: palette.background,
    borderTopLeftRadius: Radius.xl,
    borderTopRightRadius: Radius.xl,
    padding: Spacing.lg,
    ...Shadows.elevated,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: palette.text,
    marginBottom: Spacing.md,
  },
  timeRow: {
    flexDirection: 'row',
    gap: Spacing.sm,
  },
  modalFooter: {
    flexDirection: 'row',
    gap: Spacing.sm,
    marginTop: Spacing.sm,
  },
});

