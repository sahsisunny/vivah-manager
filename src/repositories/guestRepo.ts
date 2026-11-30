import { and, asc, eq, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { guest, guestEvent, stayUnit, event } from '@/db/schema';
import { ulid } from '@/utils/ids';

export type GuestRow = typeof guest.$inferSelect;
export type StayUnitRow = typeof stayUnit.$inferSelect;
export type RsvpStatus = 'pending' | 'confirmed' | 'declined';

export interface CreateGuestInput {
  name: string;
  phone?: string | null;
  relation?: string | null;
  village?: string | null;
  side?: 'ladki' | 'ladka';
  partySize?: number;
  rsvp?: RsvpStatus;
  stayUnitId?: string | null;
  pickupNote?: string | null;
  notes?: string | null;
  importBatchId?: string | null;
}

export type UpdateGuestInput = Partial<CreateGuestInput>;

export interface CreateStayUnitInput {
  name: string;
  location?: string | null;
  capacity?: number | null;
}

export interface StayUnitWithStats extends StayUnitRow {
  assignedGuestCount: number;
  totalHeads: number;
}

export interface GuestSummary {
  families: number;
  totalHeads: number;
  confirmedHeads: number;
}

export async function listGuests(weddingId: string): Promise<GuestRow[]> {
  return db
    .select()
    .from(guest)
    .where(and(eq(guest.weddingId, weddingId), isNull(guest.deletedAt)))
    .orderBy(asc(guest.name));
}

export async function getGuest(id: string): Promise<GuestRow | null> {
  const rows = await db
    .select()
    .from(guest)
    .where(and(eq(guest.id, id), isNull(guest.deletedAt)))
    .limit(1);
  return rows[0] ?? null;
}

export async function createGuest(
  weddingId: string,
  data: CreateGuestInput,
  eventIds?: string[]
): Promise<GuestRow> {
  const now = Date.now();
  const guestId = ulid(now);

  await db.transaction(async (tx) => {
    await tx.insert(guest).values({
      id: guestId,
      weddingId,
      name: data.name,
      phone: data.phone ?? null,
      relation: data.relation ?? null,
      village: data.village ?? null,
      side: data.side ?? 'ladki',
      partySize: data.partySize ?? 1,
      rsvp: data.rsvp ?? 'pending',
      stayUnitId: data.stayUnitId ?? null,
      pickupNote: data.pickupNote ?? null,
      notes: data.notes ?? null,
      importBatchId: data.importBatchId ?? null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    if (eventIds && eventIds.length > 0) {
      await tx
        .insert(guestEvent)
        .values(eventIds.map((eventId) => ({ guestId, eventId })))
        .onConflictDoNothing();
    }
  });

  return (await getGuest(guestId))!;
}

export async function updateGuest(
  id: string,
  data: UpdateGuestInput,
  eventIds?: string[]
): Promise<GuestRow | null> {
  const now = Date.now();

  await db.transaction(async (tx) => {
    await tx
      .update(guest)
      .set({ ...data, updatedAt: now })
      .where(and(eq(guest.id, id), isNull(guest.deletedAt)));

    if (eventIds !== undefined) {
      await tx.delete(guestEvent).where(eq(guestEvent.guestId, id));
      if (eventIds.length > 0) {
        await tx
          .insert(guestEvent)
          .values(eventIds.map((eventId) => ({ guestId: id, eventId })))
          .onConflictDoNothing();
      }
    }
  });

  return getGuest(id);
}

export async function softDeleteGuest(id: string): Promise<void> {
  const now = Date.now();
  await db
    .update(guest)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(guest.id, id), isNull(guest.deletedAt)));
}

export async function setRsvp(
  id: string,
  rsvp: RsvpStatus
): Promise<GuestRow | null> {
  const now = Date.now();
  await db
    .update(guest)
    .set({ rsvp, updatedAt: now })
    .where(and(eq(guest.id, id), isNull(guest.deletedAt)));
  return getGuest(id);
}

export async function getGuestEventIds(guestId: string): Promise<string[]> {
  const rows = await db
    .select({ eventId: guestEvent.eventId })
    .from(guestEvent)
    .innerJoin(event, eq(guestEvent.eventId, event.id))
    .where(and(eq(guestEvent.guestId, guestId), isNull(event.deletedAt)));
  return rows.map((r) => r.eventId);
}

export async function inviteGuestsToEvent(
  guestIds: string[],
  eventId: string
): Promise<void> {
  if (guestIds.length === 0) return;
  await db
    .insert(guestEvent)
    .values(guestIds.map((guestId) => ({ guestId, eventId })))
    .onConflictDoNothing();
}

export async function listStayUnits(
  weddingId: string
): Promise<StayUnitWithStats[]> {
  const [units, guests] = await Promise.all([
    db
      .select()
      .from(stayUnit)
      .where(and(eq(stayUnit.weddingId, weddingId), isNull(stayUnit.deletedAt)))
      .orderBy(asc(stayUnit.name)),
    listGuests(weddingId),
  ]);

  const statsMap = new Map<string, { count: number; heads: number }>();
  for (const g of guests) {
    if (!g.stayUnitId) continue;
    const prev = statsMap.get(g.stayUnitId) ?? { count: 0, heads: 0 };
    prev.count += 1;
    prev.heads += g.partySize;
    statsMap.set(g.stayUnitId, prev);
  }

  return units.map((u) => {
    const s = statsMap.get(u.id) ?? { count: 0, heads: 0 };
    return {
      ...u,
      assignedGuestCount: s.count,
      totalHeads: s.heads,
    };
  });
}

export async function createStayUnit(
  weddingId: string,
  data: CreateStayUnitInput
): Promise<StayUnitRow> {
  const now = Date.now();
  const row: typeof stayUnit.$inferInsert = {
    id: ulid(now),
    weddingId,
    name: data.name,
    location: data.location ?? null,
    capacity: data.capacity ?? null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await db.insert(stayUnit).values(row);
  return row as StayUnitRow;
}

export async function softDeleteStayUnit(id: string): Promise<void> {
  const now = Date.now();
  await db.transaction(async (tx) => {
    await tx
      .update(guest)
      .set({ stayUnitId: null, updatedAt: now })
      .where(and(eq(guest.stayUnitId, id), isNull(guest.deletedAt)));

    await tx
      .update(stayUnit)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(stayUnit.id, id), isNull(stayUnit.deletedAt)));
  });
}

export async function getGuestSummary(
  weddingId: string
): Promise<GuestSummary> {
  const guests = await listGuests(weddingId);
  let totalHeads = 0;
  let confirmedHeads = 0;

  for (const g of guests) {
    totalHeads += g.partySize;
    if (g.rsvp === 'confirmed') {
      confirmedHeads += g.partySize;
    }
  }

  return {
    families: guests.length,
    totalHeads,
    confirmedHeads,
  };
}
