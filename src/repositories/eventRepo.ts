import { and, asc, eq, gt, isNull, lt, ne } from 'drizzle-orm';
import { db } from '@/db/client';
import { event, eventChecklistItem, reminder } from '@/db/schema';
import { ulid } from '@/utils/ids';
import { addDaysMs } from '@/utils/dates';

export type EventRow = typeof event.$inferSelect;
export type ChecklistItemRow = typeof eventChecklistItem.$inferSelect;
export type ReminderRow = typeof reminder.$inferSelect;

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
