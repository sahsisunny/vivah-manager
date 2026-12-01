import { and, asc, eq, gt, inArray, isNull, lt, ne } from 'drizzle-orm';
import { eachDayOfInterval, format, startOfDay } from 'date-fns';
import { db } from '@/db/client';
import {
  event,
  eventChecklistItem,
  reminder,
  subEvent,
} from '@/db/schema';
import { getSetting, setSetting } from '@/repositories/weddingRepo';
import { ulid } from '@/utils/ids';
import { addDaysMs, formatDayKey, getStartOfDayMs } from '@/utils/dates';

export type EventRow = typeof event.$inferSelect;
export type SubEventRow = typeof subEvent.$inferSelect;
export type ChecklistItemRow = typeof eventChecklistItem.$inferSelect;
export type ReminderRow = typeof reminder.$inferSelect;

export type CreateSubEventInput = Omit<
  typeof subEvent.$inferInsert,
  'id' | 'eventId' | 'weddingId' | 'createdAt' | 'updatedAt' | 'deletedAt'
>;
export type UpdateSubEventInput = Partial<CreateSubEventInput>;

export interface WeddingScheduleRange {
  coreStartMs: number;
  coreEndMs: number;
  bufferBeforeDays: number;
  bufferAfterDays: number;
}

export interface ScheduleDayItem {
  dateKey: string;
  dateMs: number;
  label: string;
  shortDate: string;
  tag: string;
  isBuffer: boolean;
  dayNumber: number | null;
}

export interface EventMetaCounts {
  total: number;
  done: number;
}

export interface WeddingEventsMeta {
  overall: {
    totalEvents: number;
    doneEvents: number;
    cancelledEvents: number;
    completionPct: number;
    totalActionItems: number;
    doneActionItems: number;
    actionPct: number;
    totalSubEvents: number;
    doneSubEvents: number;
  };
  checklistByEvent: Record<string, EventMetaCounts>;
  subEventsByEvent: Record<string, EventMetaCounts>;
}

export type CreateEventInput = Omit<
  typeof event.$inferInsert,
  'id' | 'weddingId' | 'createdAt' | 'updatedAt' | 'deletedAt'
>;

export type UpdateEventInput = Partial<CreateEventInput>;

export interface ReminderInput {
  offsetMinutes: number;
  notifyAt: number | null;
  notificationId: string | null;
}

export async function listEvents(weddingId: string): Promise<EventRow[]> {
  return db
    .select()
    .from(event)
    .where(and(eq(event.weddingId, weddingId), isNull(event.deletedAt)))
    .orderBy(asc(event.startAt), asc(event.sortOrder));
}

export async function getEvent(id: string): Promise<EventRow | null> {
  const rows = await db
    .select()
    .from(event)
    .where(and(eq(event.id, id), isNull(event.deletedAt)))
    .limit(1);
  return rows[0] ?? null;
}

export async function createEvent(
  weddingId: string,
  data: CreateEventInput
): Promise<EventRow> {
  const now = Date.now();
  const row: typeof event.$inferInsert = {
    ...data,
    id: ulid(now),
    weddingId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await db.insert(event).values(row);
  return (await getEvent(row.id))!;
}

export async function updateEvent(
  id: string,
  data: UpdateEventInput
): Promise<EventRow | null> {
  const now = Date.now();
  await db
    .update(event)
    .set({ ...data, updatedAt: now })
    .where(and(eq(event.id, id), isNull(event.deletedAt)));
  return getEvent(id);
}

export async function softDeleteEvent(id: string): Promise<void> {
  const now = Date.now();
  await db.transaction(async (tx) => {
    await tx
      .update(event)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(event.id, id), isNull(event.deletedAt)));

    await tx
      .update(subEvent)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(subEvent.eventId, id), isNull(subEvent.deletedAt)));

    await tx
      .update(eventChecklistItem)
      .set({ deletedAt: now, updatedAt: now })
      .where(
        and(eq(eventChecklistItem.eventId, id), isNull(eventChecklistItem.deletedAt))
      );

    await tx
      .update(reminder)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(reminder.eventId, id), isNull(reminder.deletedAt)));
  });
}

export async function toggleEventDone(id: string): Promise<EventRow | null> {
  const existing = await getEvent(id);
  if (!existing) return null;
  const nextStatus = existing.status === 'done' ? 'planned' : 'done';
  return updateEvent(id, { status: nextStatus });
}

export async function findOverlappingEvents(
  weddingId: string,
  eventId: string | null,
  startAt: number,
  endAt: number
): Promise<EventRow[]> {
  const conditions = [
    eq(event.weddingId, weddingId),
    isNull(event.deletedAt),
    ne(event.status, 'cancelled'),
    lt(event.startAt, endAt),
    gt(event.endAt, startAt),
  ];

  if (eventId) {
    conditions.push(ne(event.id, eventId));
  }

  return db
    .select()
    .from(event)
    .where(and(...conditions))
    .orderBy(asc(event.startAt));
}

export async function shiftAllEvents(
  weddingId: string,
  deltaDays: number
): Promise<void> {
  if (deltaDays === 0) return;
  const now = Date.now();

  await db.transaction(async (tx) => {
    const events = await tx
      .select()
      .from(event)
      .where(and(eq(event.weddingId, weddingId), isNull(event.deletedAt)));

    for (const ev of events) {
      const newStartAt = addDaysMs(ev.startAt, deltaDays);
      const newEndAt = addDaysMs(ev.endAt, deltaDays);
      const newMuhuratAt =
        ev.muhuratAt !== null ? addDaysMs(ev.muhuratAt, deltaDays) : null;

      await tx
        .update(event)
        .set({
          startAt: newStartAt,
          endAt: newEndAt,
          muhuratAt: newMuhuratAt,
          updatedAt: now,
        })
        .where(eq(event.id, ev.id));

      const eventReminders = await tx
        .select()
        .from(reminder)
        .where(and(eq(reminder.eventId, ev.id), isNull(reminder.deletedAt)));

      for (const rem of eventReminders) {
        await tx
          .update(reminder)
          .set({
            notifyAt: newStartAt - rem.offsetMinutes * 60_000,
            updatedAt: now,
          })
          .where(eq(reminder.id, rem.id));
      }
    }
  });
}

export async function listChecklist(eventId: string): Promise<ChecklistItemRow[]> {
  return db
    .select()
    .from(eventChecklistItem)
    .where(
      and(
        eq(eventChecklistItem.eventId, eventId),
        isNull(eventChecklistItem.deletedAt)
      )
    )
    .orderBy(asc(eventChecklistItem.sortOrder), asc(eventChecklistItem.createdAt));
}

export async function addChecklistItem(
  eventId: string,
  title: string,
  assigneeMemberId?: string | null
): Promise<ChecklistItemRow> {
  const now = Date.now();
  const existing = await listChecklist(eventId);
  const maxOrder = existing.reduce((max, item) => Math.max(max, item.sortOrder), -1);

  const row: typeof eventChecklistItem.$inferInsert = {
    id: ulid(now),
    eventId,
    title,
    isDone: 0,
    assigneeMemberId: assigneeMemberId ?? null,
    sortOrder: maxOrder + 1,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await db.insert(eventChecklistItem).values(row);
  return row as ChecklistItemRow;
}

export async function toggleChecklistItem(id: string): Promise<ChecklistItemRow | null> {
  const rows = await db
    .select()
    .from(eventChecklistItem)
    .where(and(eq(eventChecklistItem.id, id), isNull(eventChecklistItem.deletedAt)))
    .limit(1);
  const existing = rows[0];
  if (!existing) return null;

  const now = Date.now();
  const nextDone = existing.isDone === 1 ? 0 : 1;
  await db
    .update(eventChecklistItem)
    .set({ isDone: nextDone, updatedAt: now })
    .where(eq(eventChecklistItem.id, id));

  return { ...existing, isDone: nextDone, updatedAt: now };
}

export async function softDeleteChecklistItem(id: string): Promise<void> {
  const now = Date.now();
  await db
    .update(eventChecklistItem)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(eventChecklistItem.id, id), isNull(eventChecklistItem.deletedAt)));
}

export async function listReminders(eventId: string): Promise<ReminderRow[]> {
  return db
    .select()
    .from(reminder)
    .where(and(eq(reminder.eventId, eventId), isNull(reminder.deletedAt)))
    .orderBy(asc(reminder.offsetMinutes));
}

export async function replaceReminders(
  eventId: string,
  reminders: ReminderInput[]
): Promise<ReminderRow[]> {
  const now = Date.now();

  return db.transaction(async (tx) => {
    await tx
      .update(reminder)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(reminder.eventId, eventId), isNull(reminder.deletedAt)));

    if (reminders.length === 0) return [];

    const rows: Array<typeof reminder.$inferInsert> = reminders.map((r) => ({
      id: ulid(),
      eventId,
      offsetMinutes: r.offsetMinutes,
      notifyAt: r.notifyAt,
      notificationId: r.notificationId,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    }));

    await tx.insert(reminder).values(rows);
    return rows as ReminderRow[];
  });
}

// ─── Sub-Events CRUD ──────────────────────────────────────────────

export async function listSubEvents(eventId: string): Promise<SubEventRow[]> {
  return db
    .select()
    .from(subEvent)
    .where(and(eq(subEvent.eventId, eventId), isNull(subEvent.deletedAt)))
    .orderBy(asc(subEvent.startAt), asc(subEvent.sortOrder));
}

export async function getSubEvent(id: string): Promise<SubEventRow | null> {
  const rows = await db
    .select()
    .from(subEvent)
    .where(and(eq(subEvent.id, id), isNull(subEvent.deletedAt)))
    .limit(1);
  return rows[0] ?? null;
}

export async function createSubEvent(
  weddingId: string,
  eventId: string,
  data: CreateSubEventInput
): Promise<SubEventRow> {
  const now = Date.now();
  const row: typeof subEvent.$inferInsert = {
    ...data,
    id: ulid(now),
    eventId,
    weddingId,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await db.insert(subEvent).values(row);
  return (await getSubEvent(row.id))!;
}

export async function updateSubEvent(
  id: string,
  data: UpdateSubEventInput
): Promise<SubEventRow | null> {
  const now = Date.now();
  await db
    .update(subEvent)
    .set({ ...data, updatedAt: now })
    .where(and(eq(subEvent.id, id), isNull(subEvent.deletedAt)));
  return getSubEvent(id);
}

export async function toggleSubEventDone(id: string): Promise<SubEventRow | null> {
  const existing = await getSubEvent(id);
  if (!existing) return null;
  const nextStatus = existing.status === 'done' ? 'planned' : 'done';
  return updateSubEvent(id, { status: nextStatus });
}

export async function softDeleteSubEvent(id: string): Promise<void> {
  const now = Date.now();
  await db
    .update(subEvent)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(subEvent.id, id), isNull(subEvent.deletedAt)));
}

// ─── Wedding Schedule Date Range (+ Extra Buffer Days) ────────────

function scheduleRangeKey(weddingId: string): string {
  return `event_schedule_range_${weddingId}`;
}

export async function getWeddingScheduleRange(
  weddingId: string
): Promise<WeddingScheduleRange | null> {
  const raw = await getSetting(scheduleRangeKey(weddingId));
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<WeddingScheduleRange>;
    if (
      typeof parsed.coreStartMs === 'number' &&
      typeof parsed.coreEndMs === 'number'
    ) {
      return {
        coreStartMs: getStartOfDayMs(parsed.coreStartMs),
        coreEndMs: getStartOfDayMs(Math.max(parsed.coreStartMs, parsed.coreEndMs)),
        bufferBeforeDays:
          typeof parsed.bufferBeforeDays === 'number' ? parsed.bufferBeforeDays : 2,
        bufferAfterDays:
          typeof parsed.bufferAfterDays === 'number' ? parsed.bufferAfterDays : 2,
      };
    }
  } catch {
    // ignore malformed value
  }
  return null;
}

export async function saveWeddingScheduleRange(
  weddingId: string,
  range: WeddingScheduleRange
): Promise<WeddingScheduleRange> {
  const start = getStartOfDayMs(Math.min(range.coreStartMs, range.coreEndMs));
  const end = getStartOfDayMs(Math.max(range.coreStartMs, range.coreEndMs));
  const normalized: WeddingScheduleRange = {
    coreStartMs: start,
    coreEndMs: end,
    bufferBeforeDays: Math.max(0, Math.min(7, Math.round(range.bufferBeforeDays))),
    bufferAfterDays: Math.max(0, Math.min(7, Math.round(range.bufferAfterDays))),
  };
  await setSetting(scheduleRangeKey(weddingId), JSON.stringify(normalized));
  return normalized;
}

export function buildScheduleDays(range: WeddingScheduleRange): ScheduleDayItem[] {
  const coreStart = startOfDay(new Date(range.coreStartMs));
  const coreEnd = startOfDay(new Date(range.coreEndMs));
  const windowStart = new Date(addDaysMs(coreStart.getTime(), -range.bufferBeforeDays));
  const windowEnd = new Date(addDaysMs(coreEnd.getTime(), range.bufferAfterDays));

  const coreStartKey = formatDayKey(coreStart.getTime());
  const coreEndKey = formatDayKey(coreEnd.getTime());

  const allDays = eachDayOfInterval({ start: windowStart, end: windowEnd });
  let coreDayCounter = 0;

  return allDays.map((d) => {
    const dateMs = d.getTime();
    const dateKey = formatDayKey(dateMs);
    const isBefore = dateKey < coreStartKey;
    const isAfter = dateKey > coreEndKey;
    const isBuffer = isBefore || isAfter;

    let tag = '';
    let dayNumber: number | null = null;
    if (isBefore) {
      const diffDays = Math.round((coreStart.getTime() - dateMs) / 86_400_000);
      tag = `Prep (-${diffDays}d)`;
    } else if (isAfter) {
      const diffDays = Math.round((dateMs - coreEnd.getTime()) / 86_400_000);
      tag = `Post (+${diffDays}d)`;
    } else {
      coreDayCounter += 1;
      dayNumber = coreDayCounter;
      tag = `Day ${coreDayCounter}`;
    }

    return {
      dateKey,
      dateMs,
      label: format(d, 'EEE, dd MMM'),
      shortDate: format(d, 'dd MMM'),
      tag,
      isBuffer,
      dayNumber,
    };
  });
}

// ─── Overall Completion & Action Items Readiness ──────────────────

export async function getWeddingEventsMeta(
  weddingId: string
): Promise<WeddingEventsMeta> {
  const events = await listEvents(weddingId);
  const eventIds = events.map((e) => e.id);

  const [checklists, subs] =
    eventIds.length > 0
      ? await Promise.all([
          db
            .select()
            .from(eventChecklistItem)
            .where(
              and(
                inArray(eventChecklistItem.eventId, eventIds),
                isNull(eventChecklistItem.deletedAt)
              )
            ),
          db
            .select()
            .from(subEvent)
            .where(
              and(inArray(subEvent.eventId, eventIds), isNull(subEvent.deletedAt))
            ),
        ])
      : [[], []];

  const checklistByEvent: Record<string, EventMetaCounts> = {};
  let totalActionItems = 0;
  let doneActionItems = 0;

  for (const item of checklists) {
    if (!checklistByEvent[item.eventId]) {
      checklistByEvent[item.eventId] = { total: 0, done: 0 };
    }
    checklistByEvent[item.eventId].total += 1;
    totalActionItems += 1;
    if (item.isDone === 1) {
      checklistByEvent[item.eventId].done += 1;
      doneActionItems += 1;
    }
  }

  const subEventsByEvent: Record<string, EventMetaCounts> = {};
  let totalSubEvents = 0;
  let doneSubEvents = 0;

  for (const s of subs) {
    if (!subEventsByEvent[s.eventId]) {
      subEventsByEvent[s.eventId] = { total: 0, done: 0 };
    }
    if (s.status !== 'cancelled') {
      subEventsByEvent[s.eventId].total += 1;
      totalSubEvents += 1;
      if (s.status === 'done') {
        subEventsByEvent[s.eventId].done += 1;
        doneSubEvents += 1;
      }
    }
  }

  const cancelledEvents = events.filter((e) => e.status === 'cancelled').length;
  const activeEvents = events.filter((e) => e.status !== 'cancelled');
  const totalEvents = activeEvents.length;
  const doneEvents = activeEvents.filter((e) => e.status === 'done').length;

  const completionPct =
    totalEvents > 0 ? Math.round((doneEvents / totalEvents) * 100) : 0;
  const actionPct =
    totalActionItems > 0 ? Math.round((doneActionItems / totalActionItems) * 100) : 0;

  return {
    overall: {
      totalEvents,
      doneEvents,
      cancelledEvents,
      completionPct,
      totalActionItems,
      doneActionItems,
      actionPct,
      totalSubEvents,
      doneSubEvents,
    },
    checklistByEvent,
    subEventsByEvent,
  };
}
