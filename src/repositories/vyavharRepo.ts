import { and, desc, eq, isNull, like, or } from 'drizzle-orm';
import { db } from '@/db/client';
import { vyavharEntry } from '@/db/schema';
import { ulid } from '@/utils/ids';

export type VyavharEntryRow = typeof vyavharEntry.$inferSelect;
export type VyavharDirection = VyavharEntryRow['direction'];
export type VyavharKind = VyavharEntryRow['kind'];

export interface CreateVyavharEntryInput {
  personName: string;
  village?: string | null;
  relation?: string | null;
  phone?: string | null;
  direction?: VyavharDirection;
  kind?: VyavharKind;
  amountPaise?: number;
  giftDesc?: string | null;
  entryDate?: number | null;
  eventId?: string | null;
  isSettled?: number;
  notes?: string | null;
  importBatchId?: string | null;
}

export type UpdateVyavharEntryInput = Partial<CreateVyavharEntryInput>;

export interface ReturnListItem {
  normalizedName: string;
  personName: string;
  village: string | null;
  receivedPaise: number;
  givenPaise: number;
  netPaise: number;
  giftCount: number;
  entryCount: number;
}

export interface VyavharSummary {
  totalReceivedPaise: number;
  totalGivenPaise: number;
  netPaise: number;
  giftCount: number;
}

const HONORIFIC_PREFIX_RE = /^(?:shri|smt|ji)\.?\s+/i;
const HONORIFIC_SUFFIX_RE = /\s+(?:ji|shri|smt)\.?$/i;

/**
 * Normalizes a person's name for ledger matching:
 * trims, lowercases, collapses whitespace, and strips leading/trailing
 * honorifics (`ji`, `shri`, `smt`).
 */
export function normalizePersonName(name: string): string {
  let normalized = name.trim().toLowerCase().replace(/\s+/g, ' ');
  let prev: string;
  do {
    prev = normalized;
    normalized = normalized
      .replace(HONORIFIC_PREFIX_RE, '')
      .replace(HONORIFIC_SUFFIX_RE, '')
      .trim();
  } while (normalized !== prev);
  return normalized;
}

function normalizeVillage(village: string | null | undefined): string {
  return (village ?? '').trim().toLowerCase();
}

export async function listEntries(
  weddingId: string,
  search?: string
): Promise<VyavharEntryRow[]> {
  const baseWhere = and(
    eq(vyavharEntry.weddingId, weddingId),
    isNull(vyavharEntry.deletedAt)
  );

  const trimmed = search?.trim();
  if (!trimmed) {
    return db
      .select()
      .from(vyavharEntry)
      .where(baseWhere)
      .orderBy(desc(vyavharEntry.entryDate), desc(vyavharEntry.createdAt))
      .all();
  }

  const pattern = `%${trimmed}%`;
  return db
    .select()
    .from(vyavharEntry)
    .where(
      and(
        baseWhere,
        or(
          like(vyavharEntry.personName, pattern),
          like(vyavharEntry.village, pattern),
          like(vyavharEntry.relation, pattern),
          like(vyavharEntry.phone, pattern),
          like(vyavharEntry.giftDesc, pattern),
          like(vyavharEntry.notes, pattern)
        )
      )
    )
    .orderBy(desc(vyavharEntry.entryDate), desc(vyavharEntry.createdAt))
    .all();
}

export async function createEntry(
  weddingId: string,
  data: CreateVyavharEntryInput
): Promise<VyavharEntryRow> {
  const now = Date.now();
  const id = ulid();

  return db
    .insert(vyavharEntry)
    .values({
      id,
      weddingId,
      personName: data.personName,
      village: data.village ?? null,
      relation: data.relation ?? null,
      phone: data.phone ?? null,
      direction: data.direction ?? 'received',
      kind: data.kind ?? 'cash',
      amountPaise: data.amountPaise ?? 0,
      giftDesc: data.giftDesc ?? null,
      entryDate: data.entryDate ?? null,
      eventId: data.eventId ?? null,
      isSettled: data.isSettled ?? 0,
      notes: data.notes ?? null,
      importBatchId: data.importBatchId ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
}

export async function updateEntry(
  id: string,
  data: UpdateVyavharEntryInput
): Promise<VyavharEntryRow | undefined> {
  const now = Date.now();
  return db
    .update(vyavharEntry)
    .set({
      ...data,
      updatedAt: now,
    })
    .where(and(eq(vyavharEntry.id, id), isNull(vyavharEntry.deletedAt)))
    .returning()
    .get();
}

export async function softDeleteEntry(id: string): Promise<void> {
  const now = Date.now();
  db.update(vyavharEntry)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(vyavharEntry.id, id), isNull(vyavharEntry.deletedAt)))
    .run();
}

export async function getPersonLedger(
  weddingId: string,
  normalizedName: string,
  village?: string | null
): Promise<VyavharEntryRow[]> {
  const targetName = normalizePersonName(normalizedName);
  const rows = db
    .select()
    .from(vyavharEntry)
    .where(
      and(
        eq(vyavharEntry.weddingId, weddingId),
        isNull(vyavharEntry.deletedAt)
      )
    )
    .orderBy(desc(vyavharEntry.entryDate), desc(vyavharEntry.createdAt))
    .all();

  const hasVillageFilter = village !== undefined;
  const targetVillage = normalizeVillage(village);

  return rows.filter((row) => {
    if (normalizePersonName(row.personName) !== targetName) {
      return false;
    }
    if (hasVillageFilter) {
      return normalizeVillage(row.village) === targetVillage;
    }
    return true;
  });
}

export async function getReturnList(weddingId: string): Promise<ReturnListItem[]> {
  const rows = db
    .select()
    .from(vyavharEntry)
    .where(
      and(
        eq(vyavharEntry.weddingId, weddingId),
        isNull(vyavharEntry.deletedAt)
      )
    )
    .orderBy(desc(vyavharEntry.entryDate), desc(vyavharEntry.createdAt))
    .all();

  const groups = new Map<string, ReturnListItem>();

  for (const row of rows) {
    const normName = normalizePersonName(row.personName);
    const normVillage = normalizeVillage(row.village);
    const key = `${normName}\u0000${normVillage}`;

    let group = groups.get(key);
    if (!group) {
      group = {
        normalizedName: normName,
        personName: row.personName.trim(),
        village: row.village?.trim() || null,
        receivedPaise: 0,
        givenPaise: 0,
        netPaise: 0,
        giftCount: 0,
        entryCount: 0,
      };
      groups.set(key, group);
    }

    if (row.direction === 'received') {
      group.receivedPaise += row.amountPaise;
    } else {
      group.givenPaise += row.amountPaise;
    }
    group.netPaise = group.receivedPaise - group.givenPaise;
    if (row.kind === 'gift') {
      group.giftCount += 1;
    }
    group.entryCount += 1;
  }

  return Array.from(groups.values()).sort((a, b) => b.netPaise - a.netPaise);
}

export async function getVyavharSummary(
  weddingId: string
): Promise<VyavharSummary> {
  const rows = db
    .select()
    .from(vyavharEntry)
    .where(
      and(
        eq(vyavharEntry.weddingId, weddingId),
        isNull(vyavharEntry.deletedAt)
      )
    )
    .all();

  let totalReceivedPaise = 0;
  let totalGivenPaise = 0;
  let giftCount = 0;

  for (const row of rows) {
    if (row.direction === 'received') {
      totalReceivedPaise += row.amountPaise;
    } else {
      totalGivenPaise += row.amountPaise;
    }
    if (row.kind === 'gift') {
      giftCount += 1;
    }
  }

  return {
    totalReceivedPaise,
    totalGivenPaise,
    netPaise: totalReceivedPaise - totalGivenPaise,
    giftCount,
  };
}
