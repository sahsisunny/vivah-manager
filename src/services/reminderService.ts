import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { event, reminder } from '@/db/schema';
import {
  cancelNotification,
  scheduleLocalNotification,
} from '@/adapters/notifications';
import { listExpensesWithPayments } from '@/repositories/expenseRepo';
import { listTasks } from '@/repositories/taskRepo';
import { getSetting, setSetting } from '@/repositories/weddingRepo';
import {
  addDaysMs,
  formatDayKey,
  formatTime,
  getStartOfDayMs,
} from '@/utils/dates';
import { formatRupees } from '@/utils/money';

export const MAX_SCHEDULED_NOTIFICATIONS = 60;

/**
 * Rebuilds notification schedules for a single event's reminders,
 * then reconciles the wedding's rolling 60-notification window.
 */
export async function rebuildEventReminders(eventId: string): Promise<void> {
  const [ev] = await db
    .select()
    .from(event)
    .where(and(eq(event.id, eventId), isNull(event.deletedAt)))
    .limit(1);

  const existingReminders = await db
    .select()
    .from(reminder)
    .where(and(eq(reminder.eventId, eventId), isNull(reminder.deletedAt)));

  const now = Date.now();

  for (const r of existingReminders) {
    if (r.notificationId) {
      await cancelNotification(r.notificationId);
    }
    const nextNotifyAt =
      ev && ev.status === 'planned'
        ? ev.startAt - r.offsetMinutes * 60_000
        : null;

    await db
      .update(reminder)
      .set({
        notificationId: null,
        notifyAt: nextNotifyAt,
        updatedAt: now,
      })
      .where(eq(reminder.id, r.id));
  }

  if (ev) {
    await reconcileAllReminders(ev.weddingId);
  }
}

/**
 * Schedules 9:00 AM local notifications for expenses with a balance due today/tomorrow
 * and a 9:00 AM morning digest for overdue or due-today tasks.
 * Stores the last scheduled local date in app_setting to avoid duplicate scheduling.
 */
export async function scheduleFinanceAndTaskReminders(
  weddingId: string
): Promise<void> {
  const now = Date.now();
  const todayKey = formatDayKey(now);
  const settingKey = `finance_task_reminders_date_${weddingId}`;

  if ((await getSetting(settingKey)) === todayKey) {
    return;
  }

  const startOfToday = getStartOfDayMs(now);
  const startOfTomorrow = addDaysMs(startOfToday, 1);
  const endOfToday = startOfTomorrow - 1;
  const endOfTomorrow = addDaysMs(startOfToday, 2) - 1;

  const nineAmToday = startOfToday + 9 * 60 * 60 * 1000;
  const nineAmTomorrow = startOfTomorrow + 9 * 60 * 60 * 1000;

  const [expenses, tasks] = await Promise.all([
    listExpensesWithPayments(weddingId),
    listTasks(weddingId),
  ]);

  for (const exp of expenses) {
    if (
      exp.balancePaise <= 0 ||
      exp.dueOn === null ||
      exp.dueOn < startOfToday ||
      exp.dueOn > endOfTomorrow
    ) {
      continue;
    }

    const isDueTomorrow = exp.dueOn >= startOfTomorrow;
    const triggerAt = isDueTomorrow ? nineAmTomorrow : nineAmToday;
    if (triggerAt <= now) continue;

    await scheduleLocalNotification({
      title: `Payment Due: ${exp.title}`,
      body: `${formatRupees(exp.balancePaise)} balance ${isDueTomorrow ? 'due tomorrow' : 'due today'}`,
      triggerAt,
      data: { expenseId: exp.id },
      channelId: 'events',
    });
  }

  const pendingTasks = tasks.filter(
    (t) => t.status !== 'done' && t.dueAt !== null && t.dueAt <= endOfToday
  );

  if (pendingTasks.length > 0) {
    const digestTriggerAt = nineAmToday > now ? nineAmToday : nineAmTomorrow;
    await scheduleLocalNotification({
      title: `${pendingTasks.length} Task${pendingTasks.length === 1 ? '' : 's'} Need Attention`,
      body: pendingTasks[0].title,
      triggerAt: digestTriggerAt,
      data: { screen: 'tasks' },
      channelId: 'events',
    });
  }

  await setSetting(settingKey, todayKey);
}

/**
 * Reconciles all future reminders for a wedding so that at most
 * MAX_SCHEDULED_NOTIFICATIONS (60) soonest reminders are scheduled with the OS.
 */
export async function reconcileAllReminders(weddingId: string): Promise<{
  scheduled: number;
  cancelled: number;
}> {
  await scheduleFinanceAndTaskReminders(weddingId).catch(() => {});

  const now = Date.now();

  const events = await db
    .select()
    .from(event)
    .where(and(eq(event.weddingId, weddingId), isNull(event.deletedAt)));

  if (events.length === 0) {
    return { scheduled: 0, cancelled: 0 };
  }

  const eventMap = new Map(events.map((e) => [e.id, e]));
  const eventIds = events.map((e) => e.id);

  const allReminders = await db
    .select()
    .from(reminder)
    .where(and(inArray(reminder.eventId, eventIds), isNull(reminder.deletedAt)))
    .orderBy(asc(reminder.notifyAt));

  type Candidate = {
    rem: typeof reminder.$inferSelect;
    ev: typeof event.$inferSelect;
    notifyAt: number;
  };

  const futureCandidates: Candidate[] = [];
  let cancelled = 0;

  for (const rem of allReminders) {
    const ev = eventMap.get(rem.eventId);
    const isActiveEvent = ev && ev.status === 'planned';
    const notifyAt =
      rem.notifyAt ?? (ev ? ev.startAt - rem.offsetMinutes * 60_000 : 0);

    if (!isActiveEvent || !ev || notifyAt <= now) {
      if (rem.notificationId) {
        await cancelNotification(rem.notificationId);
        cancelled++;
        await db
          .update(reminder)
          .set({ notificationId: null, updatedAt: now })
          .where(eq(reminder.id, rem.id));
      }
      continue;
    }

    futureCandidates.push({ rem, ev, notifyAt });
  }

  futureCandidates.sort((a, b) => a.notifyAt - b.notifyAt);

  const inWindow = futureCandidates.slice(0, MAX_SCHEDULED_NOTIFICATIONS);
  const outOfWindow = futureCandidates.slice(MAX_SCHEDULED_NOTIFICATIONS);

  for (const item of outOfWindow) {
    if (item.rem.notificationId) {
      await cancelNotification(item.rem.notificationId);
      cancelled++;
      await db
        .update(reminder)
        .set({ notificationId: null, updatedAt: now })
        .where(eq(reminder.id, item.rem.id));
    }
  }

  let scheduled = 0;
  for (const item of inWindow) {
    if (item.rem.notificationId) {
      scheduled++;
      continue;
    }

    const venuePart = item.ev.venueName ? ` • ${item.ev.venueName}` : '';
    const notifId = await scheduleLocalNotification({
      title: item.ev.title,
      body: `${formatTime(item.ev.startAt)}${venuePart}`,
      triggerAt: item.notifyAt,
      data: { eventId: item.ev.id, reminderId: item.rem.id },
      channelId: 'events',
    });

    if (notifId) {
      scheduled++;
      await db
        .update(reminder)
        .set({
          notificationId: notifId,
          notifyAt: item.notifyAt,
          updatedAt: now,
        })
        .where(eq(reminder.id, item.rem.id));
    }
  }

  return { scheduled, cancelled };
}
