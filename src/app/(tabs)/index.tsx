import React, { useCallback, useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useFocusEffect, useRouter } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useTranslation } from 'react-i18next';
import { Layout, Radius, Shadows, Spacing } from '@/theme/tokens';
import { ThemePalette } from '@/theme/palettes';
import { useThemedStyles } from '@/theme/useThemedStyles';
import { Badge } from '@/components/ui/Badge';
import { Card } from '@/components/ui/Card';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { SacredBackground } from '@/components/ui/SacredBackground';
import { RitualPatternBg } from '@/components/ui/RitualPatternBg';
import { useAppStore, useThemePalette } from '@/stores/useAppStore';
import { updateWedding } from '@/repositories/weddingRepo';
import {
  getWeddingEventsMeta,
  listEvents,
  type EventRow,
  type WeddingEventsMeta,
} from '@/repositories/eventRepo';
import { eventPhase } from '@/services/eventService';
import { ProgressBar } from '@/components/events/ProgressBar';
import { getBudgetSummary, type BudgetSummary } from '@/repositories/expenseRepo';
import { getGuestSummary, type GuestSummary } from '@/repositories/guestRepo';
import { getOverdueTasks, type TaskRow } from '@/repositories/taskRepo';
import { format } from 'date-fns';
import { formatCountdown, formatDateShort, formatTime } from '@/utils/dates';
import { formatRupees } from '@/utils/money';
import { ExpenseDonutChart } from '@/components/charts/ExpenseCharts';
import { needsExternalBackupNudge } from '@/services/backupService';
import { useDeviceCapabilities } from '@/hooks/useDeviceCapabilities';

interface DashboardData {
  runningEvent: EventRow | null;
  nextEvent: EventRow | null;
  upcomingEvents: EventRow[];
  eventsMeta: WeddingEventsMeta;
  budget: BudgetSummary;
  guests: GuestSummary;
  overdueTasks: TaskRow[];
}

const EMPTY_EVENTS_META: WeddingEventsMeta = {
  overall: {
    totalEvents: 0,
    doneEvents: 0,
    cancelledEvents: 0,
    completionPct: 0,
    totalActionItems: 0,
    doneActionItems: 0,
    actionPct: 0,
    totalSubEvents: 0,
    doneSubEvents: 0,
  },
  checklistByEvent: {},
  subEventsByEvent: {},
};

const EMPTY_BUDGET: BudgetSummary = {
  totalCommitted: 0,
  totalPaid: 0,
  totalBalance: 0,
  categoryBreakdown: [],
  dueSoonExpenses: [],
};

const EMPTY_GUESTS: GuestSummary = {
  families: 0,
  totalHeads: 0,
  confirmedHeads: 0,
};

export default function TodayDashboardScreen() {
  const router = useRouter();
  const { t } = useTranslation();
  const activeWedding = useAppStore((s) => s.activeWedding);
  const activeWeddingId = useAppStore((s) => s.activeWeddingId);
  const palette = useThemePalette();
  const styles = useThemedStyles(makeStyles);
  const lang = useAppStore((s) => s.lang);
  const refreshTick = useAppStore((s) => s.refreshTick);
  const { smsAvailable } = useDeviceCapabilities();

  const [refreshing, setRefreshing] = useState(false);
  const [showBackupNudge, setShowBackupNudge] = useState(false);
  const [nudgeDismissed, setNudgeDismissed] = useState(false);
  const [data, setData] = useState<DashboardData>({
    runningEvent: null,
    nextEvent: null,
    upcomingEvents: [],
    eventsMeta: EMPTY_EVENTS_META,
    budget: EMPTY_BUDGET,
    guests: EMPTY_GUESTS,
    overdueTasks: [],
  });

  const loadDashboard = useCallback(async () => {
    if (!activeWeddingId) return;
    try {
      const [events, eventsMeta, budget, guests, overdueTasks, backupNudgeNeeded] =
        await Promise.all([
          listEvents(activeWeddingId),
          getWeddingEventsMeta(activeWeddingId),
          getBudgetSummary(activeWeddingId),
          getGuestSummary(activeWeddingId),
          getOverdueTasks(activeWeddingId),
          needsExternalBackupNudge().catch(() => false),
        ]);
      setShowBackupNudge(backupNudgeNeeded);

      const now = Date.now();
      let runningEvent: EventRow | null = null;
      let nextEvent: EventRow | null = null;
      const upcomingList: EventRow[] = [];

      for (const ev of events) {
        const phase = eventPhase(ev, now);
        if (phase === 'running' && !runningEvent) {
          runningEvent = ev;
        } else if (phase === 'upcoming' && ev.endAt >= now) {
          if (!nextEvent) {
            nextEvent = ev;
          } else if (upcomingList.length < 4) {
            upcomingList.push(ev);
          }
        }
      }

      setData({
        runningEvent,
        nextEvent,
        upcomingEvents: runningEvent && nextEvent ? [nextEvent, ...upcomingList.slice(0, 3)] : upcomingList.slice(0, 3),
        eventsMeta,
        budget,
        guests,
        overdueTasks,
      });
    } catch (err) {
      console.error('Failed to load dashboard:', err);
    }
  }, [activeWeddingId]);

  useFocusEffect(
    useCallback(() => {
      loadDashboard();
    }, [loadDashboard, refreshTick])
  );

  const handleRefresh = async () => {
    setRefreshing(true);
    await loadDashboard();
    setRefreshing(false);
  };

  const handleToggleLang = async () => {
    const nextLang = lang === 'hi' ? 'en' : 'hi';
    useAppStore.getState().setLang(nextLang);
    if (activeWedding) {
      useAppStore.getState().setActiveWedding({
        ...activeWedding,
        lang: nextLang,
      });
      await updateWedding(activeWedding.id, { lang: nextLang }).catch(() => {});
    }
  };

  const now = Date.now();
  const vivahDate = activeWedding?.vivahDate ?? null;
  const countdownText =
    vivahDate && vivahDate > now
      ? formatCountdown(vivahDate, now)
      : vivahDate
        ? formatDateShort(vivahDate)
        : null;

  const coupleText =
    activeWedding?.brideName && activeWedding?.groomName
      ? `${activeWedding.brideName}  ♥  ${activeWedding.groomName}`
      : activeWedding?.brideName || activeWedding?.groomName || null;

  const budgetDenominator =
    data.budget.totalCommitted > 0
      ? data.budget.totalCommitted
      : activeWedding?.totalBudget && activeWedding.totalBudget > 0
        ? activeWedding.totalBudget
        : 0;
  const paidRatio =
    budgetDenominator > 0
      ? Math.min(1, Math.max(0, data.budget.totalPaid / budgetDenominator))
      : 0;
  const paidPercent = Math.round(paidRatio * 100);

  const featuredEvent = data.runningEvent ?? data.nextEvent;
  const isRunning = Boolean(data.runningEvent);
  const featuredActions = featuredEvent
    ? data.eventsMeta.checklistByEvent[featuredEvent.id]
    : undefined;
  const overall = data.eventsMeta.overall;

  const quickActions = [
    {
      key: 'expense',
      label: t('today.addExpense'),
      icon: 'cash-plus' as const,
      bg: palette.primarySoft,
      color: palette.primary,
      route: '/expenses/form' as const,
    },
    {
      key: 'vyavhar',
      label: t('today.quickVyavhar'),
      icon: 'notebook-edit-outline' as const,
      bg: palette.accentSoft,
      color: palette.gold,
      route: '/vyavhar' as const,
    },
    {
      key: 'guest',
      label: t('today.addGuest'),
      icon: 'account-plus-outline' as const,
      bg: palette.successSoft,
      color: palette.success,
      route: '/guests/form' as const,
    },
    ...(smsAvailable
      ? [
          {
            key: 'sms',
            label: t('today.sendSms'),
            icon: 'message-text-outline' as const,
            bg: palette.infoSoft,
            color: palette.info,
            route: '/sms' as const,
          },
        ]
      : []),
  ];

  return (
    <SafeAreaView
      style={[styles.screen, { backgroundColor: palette.background }]}
      edges={['top', 'left', 'right']}
    >
      <SacredBackground />
      <ScrollView
        style={[styles.screen, { backgroundColor: 'transparent' }]}
        contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}
      refreshControl={
        <RefreshControl
          refreshing={refreshing}
          onRefresh={handleRefresh}
          tintColor={palette.primary}
          colors={[palette.primary]}
        />
      }
    >
      {/* Festive Hero Card */}
      <View style={[styles.heroCard, { backgroundColor: palette.primary }]}>
        <View style={styles.heroTopRow}>
          <View style={styles.heroBadge}>
            <MaterialCommunityIcons
              name="flower-tulip"
              size={14}
              color={palette.accentSoft}
            />
            <Text style={styles.heroBadgeText}>{t('onboarding.welcome')}</Text>
          </View>

          <Pressable
            onPress={handleToggleLang}
            style={styles.langPill}
            hitSlop={8}
          >
            <Text
              style={[
                styles.langPillText,
                lang === 'hi' && styles.langPillTextActive,
              ]}
            >
              HI
            </Text>
            <Text style={styles.langPillDivider}>/</Text>
            <Text
              style={[
                styles.langPillText,
                lang === 'en' && styles.langPillTextActive,
              ]}
            >
              EN
            </Text>
          </Pressable>
        </View>

        <Text style={styles.heroTitle} numberOfLines={2}>
          {activeWedding?.title ?? t('app.name')}
        </Text>

        {coupleText ? (
          <Text style={styles.heroCouple} numberOfLines={1}>
            {coupleText}
          </Text>
        ) : null}

        {countdownText ? (
          <View style={styles.heroMetaRow}>
            <View style={styles.countdownPill}>
              <MaterialCommunityIcons
                name="timer-sand"
                size={15}
                color={palette.primary}
              />
              <Text style={styles.countdownText}>
                {vivahDate && vivahDate > now
                  ? `${lang === 'hi' ? 'विवाह में' : 'Vivah in'} ${countdownText}`
                  : countdownText}
              </Text>
            </View>
          </View>
        ) : null}
      </View>

      {/* 7-Day External Backup Nudge */}
      {showBackupNudge && !nudgeDismissed ? (
        <View style={styles.backupNudgeBanner}>
          <Pressable
            onPress={() => router.push('/export')}
            style={({ pressed }) => [
              styles.backupNudgePress,
              pressed && { opacity: 0.8 },
            ]}
          >
            <MaterialCommunityIcons
              name="cloud-upload-outline"
              size={20}
              color={palette.warning}
            />
            <Text style={styles.backupNudgeText}>{t('today.backupNudge')}</Text>
            <MaterialCommunityIcons
              name="chevron-right"
              size={18}
              color={palette.warning}
            />
          </Pressable>
          <Pressable
            onPress={() => setNudgeDismissed(true)}
            style={styles.backupNudgeClose}
            hitSlop={8}
            accessibilityLabel="Dismiss backup reminder"
          >
            <MaterialCommunityIcons
              name="close"
              size={16}
              color={palette.warning}
            />
          </Pressable>
        </View>
      ) : null}

      {/* Overall Wedding Completion Progress Bar (shown when events exist / completed) */}
      {overall.totalEvents > 0 ? (
        <Card
          style={styles.overallCard}
          onPress={() => router.push('/(tabs)/events')}
        >
          <View style={styles.overallHeader}>
            <View style={styles.overallTitleRow}>
              <MaterialCommunityIcons
                name={
                  overall.doneEvents >= overall.totalEvents
                    ? 'check-decagram'
                    : 'progress-check'
                }
                size={18}
                color={
                  overall.doneEvents > 0 ? palette.success : palette.primary
                }
              />
              <Text style={styles.overallTitle}>
                {lang === 'hi'
                  ? 'विवाह कार्यक्रम प्रगति'
                  : 'Overall Wedding Completion'}
              </Text>
            </View>
            <Badge
              label={`${overall.completionPct}%`}
              tone={
                overall.doneEvents >= overall.totalEvents
                  ? 'success'
                  : overall.doneEvents > 0
                    ? 'primary'
                    : 'neutral'
              }
            />
          </View>

          <ProgressBar
            done={overall.doneEvents}
            total={overall.totalEvents}
            label={lang === 'hi' ? 'पूर्ण कार्यक्रम' : 'Events Completed'}
            tone={overall.doneEvents >= overall.totalEvents ? 'success' : 'primary'}
          />

          {overall.totalActionItems > 0 || overall.totalSubEvents > 0 ? (
            <View style={styles.overallMiniRow}>
              {overall.totalActionItems > 0 ? (
                <Text style={styles.overallMiniText}>
                  Action Items: {overall.doneActionItems}/{overall.totalActionItems} (
                  {overall.actionPct}%)
                </Text>
              ) : null}
              {overall.totalSubEvents > 0 ? (
                <Text style={styles.overallMiniText}>
                  Sub-Events: {overall.doneSubEvents}/{overall.totalSubEvents}
                </Text>
              ) : null}
            </View>
          ) : null}
        </Card>
      ) : null}

      {/* Running Now / Next Ritual Card */}
      <SectionHeader
        title={isRunning ? t('today.runningNow') : t('today.nextUp')}
        actionLabel={t('tabs.events')}
        onAction={() => router.push('/(tabs)/events')}
      />
      {featuredEvent ? (
        <Card
          style={styles.spotlightCard}
          onPress={() => router.push(`/events/${featuredEvent.id}`)}
        >
          <RitualPatternBg
            title={featuredEvent.title}
            templateKey={featuredEvent.templateKey}
            color={featuredEvent.color}
            opacity={0.09}
          />
          <View style={styles.ritualRow}>
            {/* Modern Calendar Date Tile */}
            <View
              style={[
                styles.dateTile,
                {
                  backgroundColor: isRunning
                    ? palette.successSoft
                    : palette.primarySoft,
                },
              ]}
            >
              <Text
                style={[
                  styles.dateTileDay,
                  { color: isRunning ? palette.success : palette.primary },
                ]}
              >
                {format(new Date(featuredEvent.startAt), 'dd')}
              </Text>
              <Text
                style={[
                  styles.dateTileMonth,
                  { color: isRunning ? palette.success : palette.primary },
                ]}
              >
                {format(new Date(featuredEvent.startAt), 'MMM').toUpperCase()}
              </Text>
            </View>

            <View style={styles.ritualMiddle}>
              <View style={styles.ritualStatusRow}>
                <Badge
                  label={
                    isRunning
                      ? t('today.runningNow')
                      : `In ${formatCountdown(featuredEvent.startAt, now)}`
                  }
                  tone={isRunning ? 'success' : 'warning'}
                />
                {featuredEvent.muhuratNote || featuredEvent.muhuratAt ? (
                  <View style={styles.muhuratPill}>
                    <MaterialCommunityIcons
                      name="star-four-points"
                      size={11}
                      color={palette.gold}
                    />
                    <Text style={styles.muhuratText} numberOfLines={1}>
                      {featuredEvent.muhuratNote ||
                        formatTime(featuredEvent.muhuratAt!)}
                    </Text>
                  </View>
                ) : null}
              </View>

              <Text style={styles.eventTitle} numberOfLines={2}>
                {lang === 'hi' && featuredEvent.titleHi
                  ? featuredEvent.titleHi
                  : featuredEvent.title}
              </Text>

              <View style={styles.ritualTimeRow}>
                <MaterialCommunityIcons
                  name="clock-outline"
                  size={14}
                  color={palette.textSecondary}
                />
                <Text style={styles.eventMetaText}>
                  {featuredEvent.allDay === 1
                    ? t('events.allDay')
                    : `${formatTime(featuredEvent.startAt)} – ${formatTime(featuredEvent.endAt)}`}
                </Text>
              </View>
            </View>

            <MaterialCommunityIcons
              name="chevron-right"
              size={22}
              color={palette.textMuted}
            />
          </View>

          {featuredActions && featuredActions.total > 0 ? (
            <ProgressBar
              done={featuredActions.done}
              total={featuredActions.total}
              label={
                lang === 'hi'
                  ? 'पूर्व तैयारी (Action Items)'
                  : 'Pre-Event Action Items'
              }
              compact
              showStatusChip
              completedStatus={featuredEvent.status === 'done'}
              style={{ marginTop: Spacing.sm }}
            />
          ) : null}

          <View style={styles.ritualActionStrip}>
            <Pressable
              onPress={() => router.push(`/events/${featuredEvent.id}`)}
              style={[styles.ritualActionBtn, { backgroundColor: palette.surfaceAlt }]}
            >
              <MaterialCommunityIcons
                name="checkbox-marked-outline"
                size={15}
                color={palette.primary}
              />
              <Text style={[styles.ritualActionText, { color: palette.primary }]}>
                {t('events.checklist')}
              </Text>
            </Pressable>
            {smsAvailable ? (
              <Pressable
                onPress={() => router.push('/sms')}
                style={[styles.ritualActionBtn, { backgroundColor: palette.surfaceAlt }]}
              >
                <MaterialCommunityIcons
                  name="message-text-outline"
                  size={15}
                  color={palette.primary}
                />
                <Text style={[styles.ritualActionText, { color: palette.primary }]}>
                  {t('today.sendSms')}
                </Text>
              </Pressable>
            ) : null}
          </View>
        </Card>
      ) : (
        <Card onPress={() => router.push('/(tabs)/events')}>
          <View style={styles.emptyRitualRow}>
            <MaterialCommunityIcons
              name="calendar-check-outline"
              size={24}
              color={palette.textMuted}
            />
            <Text style={styles.emptyRitualText}>{t('today.noRunning')}</Text>
            <MaterialCommunityIcons
              name="chevron-right"
              size={20}
              color={palette.textMuted}
            />
          </View>
        </Card>
      )}

      {data.upcomingEvents.length > 0 ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.upcomingScroll}
          contentContainerStyle={styles.upcomingRow}
        >
          {data.upcomingEvents.map((ev) => {
            const evActions = data.eventsMeta.checklistByEvent[ev.id];
            return (
              <Pressable
                key={ev.id}
                onPress={() => router.push(`/events/${ev.id}`)}
                style={({ pressed }) => [
                  styles.upcomingChipCard,
                  pressed && { opacity: 0.85 },
                ]}
              >
                <RitualPatternBg
                  title={ev.title}
                  templateKey={ev.templateKey}
                  color={ev.color}
                  opacity={0.07}
                />
                <View style={styles.upcomingTop}>
                  <View
                    style={[
                      styles.upcomingDot,
                      { backgroundColor: ev.color ?? palette.primary },
                    ]}
                  />
                  <Text style={styles.upcomingDate}>
                    {formatDateShort(ev.startAt)}
                  </Text>
                </View>
                <Text style={styles.upcomingTitle} numberOfLines={1}>
                  {lang === 'hi' && ev.titleHi ? ev.titleHi : ev.title}
                </Text>
                <Text style={[styles.upcomingCountdown, { color: palette.primary }]}>
                  In {formatCountdown(ev.startAt, now)}
                </Text>
                {evActions && evActions.total > 0 ? (
                  <ProgressBar
                    done={evActions.done}
                    total={evActions.total}
                    compact
                    style={{ marginTop: 6 }}
                  />
                ) : null}
              </Pressable>
            );
          })}
        </ScrollView>
      ) : null}

      {/* Budget & Payments Card */}
      <SectionHeader
        title={t('today.budgetOverview')}
        actionLabel={t('tabs.expenses')}
        onAction={() => router.push('/(tabs)/expenses')}
      />
      <Card onPress={() => router.push('/(tabs)/expenses')}>
        <View style={styles.budgetStatsRow}>
          <View style={styles.budgetStat}>
            <Text style={styles.budgetStatLabel}>{t('today.committed')}</Text>
            <Text style={styles.budgetStatValue}>
              {formatRupees(data.budget.totalCommitted)}
            </Text>
          </View>

          <View style={styles.budgetDivider} />

          <View style={styles.budgetStat}>
            <Text style={styles.budgetStatLabel}>{t('today.paid')}</Text>
            <Text style={[styles.budgetStatValue, { color: palette.success }]}>
              {formatRupees(data.budget.totalPaid)}
            </Text>
          </View>

          <View style={styles.budgetDivider} />

          <View style={styles.budgetStat}>
            <Text style={styles.budgetStatLabel}>{t('today.balance')}</Text>
            <Text
              style={[
                styles.budgetStatValue,
                {
                  color:
                    data.budget.totalBalance > 0
                      ? palette.primary
                      : palette.text,
                },
              ]}
            >
              {formatRupees(data.budget.totalBalance)}
            </Text>
          </View>
        </View>

        <View style={styles.progressWrap}>
          <View style={styles.progressTrack}>
            <View
              style={[
                styles.progressFill,
                { width: `${paidPercent}%`, backgroundColor: palette.primary },
              ]}
            />
          </View>
          <Text style={styles.progressLabel}>{paidPercent}%</Text>
        </View>
      </Card>

      {data.budget.totalCommitted > 0 ? (
        <Card style={{ marginTop: Layout.cardGap }}>
          <ExpenseDonutChart
            categories={data.budget.categoryBreakdown}
            title="Spending by Type"
            compact
          />
        </Card>
      ) : null}

      {/* Guests & Overdue Tasks 2-Column Summary Row */}
      <View style={styles.twoColRow}>
        <View style={styles.colItem}>
          <Card
            style={styles.summaryCard}
            onPress={() => router.push('/(tabs)/guests')}
          >
            <View style={styles.summaryIconRow}>
              <View
                style={[styles.summaryIconBox, { backgroundColor: palette.successSoft }]}
              >
                <MaterialCommunityIcons
                  name="account-group"
                  size={20}
                  color={palette.success}
                />
              </View>
              <Text style={styles.summaryTitle}>{t('today.guestsSummary')}</Text>
            </View>
            <Text style={styles.summaryBigNumber}>
              {data.guests.confirmedHeads}
              <Text style={styles.summaryDenominator}>
                /{data.guests.totalHeads}
              </Text>
            </Text>
            <Text style={styles.summarySubtext}>
              {t('today.confirmedHeads')} • {data.guests.families}{' '}
              {t('today.totalFamilies')}
            </Text>
          </Card>
        </View>

        <View style={styles.colItem}>
          <Card
            style={styles.summaryCard}
            onPress={() => router.push('/tasks')}
          >
            <View style={styles.summaryIconRow}>
              <View
                style={[
                  styles.summaryIconBox,
                  {
                    backgroundColor:
                      data.overdueTasks.length > 0
                        ? palette.dangerSoft
                        : palette.accentSoft,
                  },
                ]}
              >
                <MaterialCommunityIcons
                  name="clipboard-alert-outline"
                  size={20}
                  color={
                    data.overdueTasks.length > 0
                      ? palette.danger
                      : palette.gold
                  }
                />
              </View>
              <Text style={styles.summaryTitle} numberOfLines={1}>
                {t('today.overdueTasks')}
              </Text>
            </View>
            <Text
              style={[
                styles.summaryBigNumber,
                {
                  color:
                    data.overdueTasks.length > 0
                      ? palette.danger
                      : palette.success,
                },
              ]}
            >
              {data.overdueTasks.length}
            </Text>
            <Text style={styles.summarySubtext} numberOfLines={1}>
              {data.overdueTasks.length > 0
                ? data.overdueTasks[0].title
                : lang === 'hi'
                  ? 'सब समय पर है'
                  : 'All on track'}
            </Text>
          </Card>
        </View>
      </View>

      {/* Quick Actions */}
      <SectionHeader title={t('today.quickActions')} />
      <View style={styles.quickGrid}>
        {quickActions.map((act) => (
          <Pressable
            key={act.key}
            onPress={() => router.push(act.route)}
            style={({ pressed }) => [
              styles.quickCard,
              pressed && styles.quickCardPressed,
            ]}
          >
            <View style={[styles.quickIconCircle, { backgroundColor: act.bg }]}>
              <MaterialCommunityIcons
                name={act.icon}
                size={24}
                color={act.color}
              />
            </View>
            <Text style={styles.quickLabel} numberOfLines={2}>
              {act.label}
            </Text>
          </Pressable>
        ))}
      </View>

      {/* Due-soon payments (next 7 days) */}
      <SectionHeader
        title={t('today.dueSoon')}
        actionLabel={t('common.all')}
        onAction={() => router.push('/(tabs)/expenses')}
      />
      {data.budget.dueSoonExpenses.length === 0 ? (
        <Card>
          <View style={styles.emptyRitualRow}>
            <MaterialCommunityIcons
              name="check-circle-outline"
              size={22}
              color={palette.success}
            />
            <Text style={styles.emptyRitualText}>
              {lang === 'hi'
                ? 'अगले 7 दिनों में कोई बकाया भुगतान नहीं है'
                : 'No payments due in the next 7 days'}
            </Text>
          </View>
        </Card>
      ) : (
        <View style={styles.dueList}>
          {data.budget.dueSoonExpenses.map((exp) => {
            const isOverdue = exp.dueOn !== null && exp.dueOn < now;
            return (
              <Card
                key={exp.id}
                onPress={() => router.push(`/expenses/${exp.id}`)}
                accentColor={isOverdue ? palette.danger : palette.accent}
                style={styles.dueCard}
              >
                <View style={styles.dueRow}>
                  <View style={styles.dueInfo}>
                    <Text style={styles.dueTitle} numberOfLines={1}>
                      {exp.title}
                    </Text>
                    <Text style={styles.dueMeta} numberOfLines={1}>
                      {exp.vendor?.name ?? exp.category?.name ?? ''}
                      {exp.vendor?.name || exp.category?.name ? ' • ' : ''}
                      {exp.dueOn ? formatDateShort(exp.dueOn) : ''}
                    </Text>
                  </View>
                  <View style={styles.dueAmountCol}>
                    <Text style={styles.dueAmount}>
                      {formatRupees(exp.balancePaise)}
                    </Text>
                    {isOverdue ? (
                      <Badge
                        label={lang === 'hi' ? 'बकाया' : 'Overdue'}
                        tone="danger"
                      />
                    ) : null}
                  </View>
                </View>
              </Card>
            );
          })}
        </View>
      )}
      </ScrollView>
    </SafeAreaView>
  );
}

const makeStyles = (palette: ThemePalette) => StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: palette.background,
  },
  content: {
    paddingHorizontal: Layout.screenPadding,
    paddingTop: Spacing.sm,
    paddingBottom: Layout.tabClearance,
  },
  heroCard: {
    backgroundColor: palette.primary,
    borderRadius: Radius.xl,
    padding: Spacing.xl,
    ...Shadows.elevated,
  },
  overallCard: {
    marginTop: Spacing.md,
    gap: Spacing.sm,
  },
  overallHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.sm,
  },
  overallTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flex: 1,
  },
  overallTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: palette.text,
  },
  overallMiniRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.md,
    paddingTop: 2,
  },
  overallMiniText: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textSecondary,
  },
  heroTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.16)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 4,
    borderRadius: Radius.pill,
  },
  heroBadgeText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.accentSoft,
  },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: 'rgba(255,255,255,0.2)',
    paddingHorizontal: Spacing.md,
    paddingVertical: 5,
    borderRadius: Radius.pill,
  },
  langPillText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#FECDD3',
  },
  langPillTextActive: {
    color: palette.textInverse,
    textDecorationLine: 'underline',
  },
  langPillDivider: {
    fontSize: 12,
    color: '#FECDD3',
  },
  heroTitle: {
    fontSize: 24,
    fontWeight: '800',
    color: palette.textInverse,
  },
  heroCouple: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFE4E6',
    marginTop: 4,
  },
  heroMetaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  countdownPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: palette.accentSoft,
    paddingHorizontal: Spacing.md,
    paddingVertical: 6,
    borderRadius: Radius.pill,
  },
  countdownText: {
    fontSize: 13,
    fontWeight: '800',
    color: palette.primary,
  },
  ritualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  ritualIconCircle: {
    width: 50,
    height: 50,
    borderRadius: 25,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ritualMiddle: {
    flex: 1,
    gap: 4,
  },
  ritualStatusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  eventDateText: {
    fontSize: 12,
    fontWeight: '700',
    color: palette.textMuted,
  },
  eventTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: palette.text,
  },
  ritualTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  eventMetaText: {
    fontSize: 13,
    color: palette.textSecondary,
    fontWeight: '500',
  },
  muhuratPill: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 4,
    backgroundColor: palette.accentSoft,
    paddingHorizontal: Spacing.sm,
    paddingVertical: 3,
    borderRadius: Radius.pill,
    marginTop: 2,
  },
  muhuratText: {
    fontSize: 11,
    fontWeight: '700',
    color: palette.gold,
  },
  emptyRitualRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.md,
  },
  emptyRitualText: {
    flex: 1,
    fontSize: 14,
    color: palette.textSecondary,
    fontWeight: '600',
  },
  budgetStatsRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  budgetStat: {
    flex: 1,
  },
  budgetStatLabel: {
    fontSize: 12,
    fontWeight: '600',
    color: palette.textMuted,
    marginBottom: 4,
  },
  budgetStatValue: {
    fontSize: 16,
    fontWeight: '800',
    color: palette.text,
  },
  budgetDivider: {
    width: 1,
    height: 32,
    backgroundColor: palette.border,
    marginHorizontal: Spacing.sm,
  },
  progressWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginTop: Spacing.md,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: Radius.pill,
    backgroundColor: palette.surfaceAlt,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    backgroundColor: palette.success,
    borderRadius: Radius.pill,
  },
  progressLabel: {
    fontSize: 12,
    fontWeight: '800',
    color: palette.success,
    minWidth: 36,
    textAlign: 'right',
  },
  twoColRow: {
    flexDirection: 'row',
    gap: Layout.cardGap,
    marginTop: Layout.cardGap,
  },
  colItem: {
    flex: 1,
  },
  summaryCard: {
    height: '100%',
  },
  summaryIconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
    marginBottom: Spacing.sm,
  },
  summaryIconBox: {
    width: 34,
    height: 34,
    borderRadius: Radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  summaryTitle: {
    flex: 1,
    fontSize: 13,
    fontWeight: '700',
    color: palette.textSecondary,
  },
  summaryBigNumber: {
    fontSize: 24,
    fontWeight: '800',
    color: palette.text,
  },
  summaryDenominator: {
    fontSize: 15,
    fontWeight: '600',
    color: palette.textMuted,
  },
  summarySubtext: {
    fontSize: 12,
    color: palette.textMuted,
    marginTop: 4,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Layout.cardGap,
  },
  quickCard: {
    width: '47.5%',
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
    padding: Spacing.md,
    alignItems: 'center',
    gap: Spacing.sm,
    ...Shadows.card,
  },
  quickCardPressed: {
    opacity: 0.88,
    transform: [{ scale: 0.98 }],
  },
  quickIconCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: palette.text,
    textAlign: 'center',
  },
  dueList: {
    gap: Layout.cardGap,
  },
  dueCard: {
    paddingVertical: Spacing.md,
  },
  dueRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.md,
  },
  dueInfo: {
    flex: 1,
  },
  dueTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: palette.text,
  },
  dueMeta: {
    fontSize: 12,
    color: palette.textSecondary,
    marginTop: 2,
  },
  dueAmountCol: {
    alignItems: 'flex-end',
    gap: 4,
  },
  dueAmount: {
    fontSize: 15,
    fontWeight: '800',
    color: palette.primary,
  },
  spotlightCard: {
    gap: Spacing.md,
  },
  dateTile: {
    width: 56,
    height: 62,
    borderRadius: Radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dateTileDay: {
    fontSize: 22,
    fontWeight: '900',
    lineHeight: 24,
  },
  dateTileMonth: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
  },
  ritualActionStrip: {
    flexDirection: 'row',
    gap: Spacing.sm,
    paddingTop: Spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: palette.border,
  },
  ritualActionBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 8,
    borderRadius: Radius.md,
  },
  ritualActionText: {
    fontSize: 13,
    fontWeight: '700',
  },
  upcomingScroll: {
    marginTop: Spacing.sm,
  },
  upcomingRow: {
    gap: Layout.rowGap,
    paddingRight: Spacing.md,
  },
  upcomingChipCard: {
    width: 148,
    backgroundColor: palette.surface,
    borderRadius: Radius.lg,
    borderWidth: 1,
    borderColor: palette.border,
    padding: Spacing.md,
    gap: 4,
    ...Shadows.card,
  },
  upcomingTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  upcomingDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  upcomingDate: {
    fontSize: 11,
    fontWeight: '600',
    color: palette.textMuted,
  },
  upcomingTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: palette.text,
  },
  upcomingCountdown: {
    fontSize: 11,
    fontWeight: '800',
  },
  backupNudgeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: palette.warningSoft,
    borderWidth: 1,
    borderColor: '#FDE68A',
    borderRadius: Radius.lg,
    marginTop: Spacing.md,
    paddingVertical: Spacing.sm,
    paddingLeft: Spacing.md,
    paddingRight: Spacing.sm,
    gap: Spacing.xs,
  },
  backupNudgePress: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.sm,
  },
  backupNudgeText: {
    flex: 1,
    fontSize: 13,
    fontWeight: '600',
    color: '#78350F',
  },
  backupNudgeClose: {
    padding: 4,
    borderRadius: Radius.pill,
  },
});
