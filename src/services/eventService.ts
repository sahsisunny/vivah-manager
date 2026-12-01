import { and, eq, gt, isNull, lt, ne } from 'drizzle-orm';
import { db } from '@/db/client';
import { event, reminder } from '@/db/schema';
import { ulid } from '@/utils/ids';
import { cancelNotification } from '@/adapters/notifications';
import { rebuildEventReminders } from './reminderService';

export type EventPhase = 'upcoming' | 'running' | 'done' | 'cancelled';

export function eventPhase(
  e: Pick<typeof event.$inferSelect, 'status' | 'startAt' | 'endAt'>,
  now = Date.now()
): EventPhase {
  if (e.status === 'cancelled') return 'cancelled';
  if (e.status === 'done') return 'done';
  if (now >= e.startAt && now <= e.endAt) return 'running';
  return 'upcoming';
}

export function isEventPastPlanned(
  e: Pick<typeof event.$inferSelect, 'status' | 'endAt'>,
  now = Date.now()
): boolean {
  return e.status === 'planned' && now > e.endAt;
}

export async function checkOverlap(
  weddingId: string,
  startAt: number,
  endAt: number,
  excludeEventId?: string
): Promise<Array<typeof event.$inferSelect>> {
  const conditions = [
    eq(event.weddingId, weddingId),
    isNull(event.deletedAt),
    ne(event.status, 'cancelled'),
    lt(event.startAt, endAt),
    gt(event.endAt, startAt),
  ];

  if (excludeEventId) {
    conditions.push(ne(event.id, excludeEventId));
  }

  return db
    .select()
    .from(event)
    .where(and(...conditions));
}

export interface SaveEventInput {
  id?: string;
  weddingId: string;
  templateKey?: string | null;
  title: string;
  titleHi?: string | null;
  startAt: number;
  endAt: number;
  allDay?: number;
  venueName?: string | null;
  venueAddress?: string | null;
  mapUrl?: string | null;
  muhuratAt?: number | null;
  muhuratNote?: string | null;
  ownerMemberId?: string | null;
  status?: 'planned' | 'cancelled' | 'done';
  color?: string | null;
  notes?: string | null;
  sortOrder?: number;
}

export async function saveEventWithReminders(
  input: SaveEventInput,
  reminderOffsetsMinutes?: number[]
): Promise<{ eventId: string }> {
  const now = Date.now();
  const eventId = input.id ?? ulid();

  if (input.id) {
    await db
      .update(event)
      .set({
        templateKey: input.templateKey ?? null,
        title: input.title,
        titleHi: input.titleHi ?? null,
        startAt: input.startAt,
        endAt: input.endAt,
        allDay: input.allDay ?? 0,
        venueName: input.venueName ?? null,
        venueAddress: input.venueAddress ?? null,
        mapUrl: input.mapUrl ?? null,
        muhuratAt: input.muhuratAt ?? null,
        muhuratNote: input.muhuratNote ?? null,
        ownerMemberId: input.ownerMemberId ?? null,
        status: input.status ?? 'planned',
        color: input.color ?? null,
        notes: input.notes ?? null,
        sortOrder: input.sortOrder ?? 0,
        updatedAt: now,
      })
      .where(and(eq(event.id, eventId), isNull(event.deletedAt)));
  } else {
    await db.insert(event).values({
      id: eventId,
      weddingId: input.weddingId,
      templateKey: input.templateKey ?? null,
      title: input.title,
      titleHi: input.titleHi ?? null,
      startAt: input.startAt,
      endAt: input.endAt,
      allDay: input.allDay ?? 0,
      venueName: input.venueName ?? null,
      venueAddress: input.venueAddress ?? null,
      mapUrl: input.mapUrl ?? null,
      muhuratAt: input.muhuratAt ?? null,
      muhuratNote: input.muhuratNote ?? null,
      ownerMemberId: input.ownerMemberId ?? null,
      status: input.status ?? 'planned',
      color: input.color ?? null,
      notes: input.notes ?? null,
      sortOrder: input.sortOrder ?? 0,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });
  }

  if (reminderOffsetsMinutes !== undefined) {
    const existing = await db
      .select()
      .from(reminder)
      .where(and(eq(reminder.eventId, eventId), isNull(reminder.deletedAt)));

    for (const r of existing) {
      if (r.notificationId) {
        await cancelNotification(r.notificationId);
      }
      await db
        .update(reminder)
        .set({ deletedAt: now, updatedAt: now, notificationId: null })
        .where(eq(reminder.id, r.id));
    }

    const uniqueOffsets = Array.from(new Set(reminderOffsetsMinutes));
    for (const offset of uniqueOffsets) {
      await db.insert(reminder).values({
        id: ulid(),
        eventId,
        offsetMinutes: offset,
        notifyAt: input.startAt - offset * 60_000,
        notificationId: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });
    }
  }

  await rebuildEventReminders(eventId);
  return { eventId };
}
