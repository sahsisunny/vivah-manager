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
import { format } from 'date-fns';
import { RitualPatternBg } from '@/components/ui/RitualPatternBg';
import { Radius, Shadows, Spacing } from '@/theme/tokens';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import {
  addChecklistItem,
  ChecklistItemRow,
  EventRow,
  getEvent,
  listChecklist,
  softDeleteChecklistItem,
  softDeleteEvent,
  toggleChecklistItem,
  updateEvent,
} from '@/repositories/eventRepo';
import {
  ExpenseWithPayments,
  listExpensesWithPayments,
} from '@/repositories/expenseRepo';
import { GuestRow } from '@/repositories/guestRepo';
import { eventPhase, EventPhase } from '@/services/eventService';
import { formatDateFull, formatTime } from '@/utils/dates';
import { formatRupees } from '@/utils/money';

type DetailTab = 'info' | 'checklist' | 'expenses' | 'guests' | 'sms';

const TABS: Array<{ key: DetailTab; label: string }> = [
  { key: 'info', label: 'Info' },
  { key: 'checklist', label: 'Checklist' },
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
  const [checklist, setChecklist] = useState<ChecklistItemRow[]>([]);
  const [expenses, setExpenses] = useState<ExpenseWithPayments[]>([]);
  const [invitedGuests, setInvitedGuests] = useState<GuestRow[]>([]);
  const [newItemTitle, setNewItemTitle] = useState('');
  const [addingItem, setAddingItem] = useState(false);

  const loadData = useCallback(async () => {
    if (!id || !activeWeddingId) {
      setLoading(false);
      return;
    }
    try {
      const [ev, cl, exps, guestRows] = await Promise.all([
        getEvent(id),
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

  const handleMarkDone = async () => {
    if (!id) return;
    await updateEvent(id, { status: 'done' });
    bumpRefresh();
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
    }
  };

  const handleDeleteChecklist = async (itemId: string) => {
    await softDeleteChecklistItem(itemId);
    if (id) {
      setChecklist(await listChecklist(id));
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
  const phaseMeta = PHASE_BADGE[phase];
  const accent = eventData.color ?? palette.primary;
  const doneChecklistCount = checklist.filter((c) => c.isDone === 1).length;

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
            onPress={() => setActiveTab('checklist')}
            style={styles.metricCell}
          >
            <Text style={styles.metricVal}>
              {doneChecklistCount}/{checklist.length}
            </Text>
            <Text style={styles.metricLabel}>Checklist</Text>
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

        {/* Compact Icon Actions */}
        <View style={styles.actionsRow}>
          {eventData.status !== 'done' && eventData.status !== 'cancelled' ? (
            <Pressable
              onPress={handleMarkDone}
              style={[styles.pillAction, { backgroundColor: palette.successSoft }]}
            >
              <MaterialCommunityIcons name="check-circle-outline" size={16} color={palette.success} />
              <Text style={[styles.pillActionText, { color: palette.success }]}>Done</Text>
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
            tab.key === 'checklist'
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

      {activeTab === 'checklist' ? (
        <View>
          <View style={styles.addChecklistRow}>
            <TextInput
              style={styles.checklistInput}
              value={newItemTitle}
              onChangeText={setNewItemTitle}
              placeholder="Add checklist item..."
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
              title="No checklist items"
              subtitle="Add preparation tasks for this ritual."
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
});

