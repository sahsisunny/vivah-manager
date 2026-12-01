import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { groceryItem, groceryList } from '@/db/schema';
import { DEFAULT_GROCERY_ITEMS } from '@/db/seed/groceryCatalog';
import { ulid } from '@/utils/ids';

export type GroceryListRow = typeof groceryList.$inferSelect;
export type GroceryItemRow = typeof groceryItem.$inferSelect;
export type GroceryListKind = GroceryListRow['kind'];
export type GroceryItemStatus = GroceryItemRow['status'];

export interface GroceryListWithSummary extends GroceryListRow {
  itemCount: number;
  boughtCount: number;
  totalPaise: number;
}

export interface CreateGroceryListInput {
  name: string;
  eventId?: string | null;
  kind?: GroceryListKind;
}

export interface CreateGroceryItemInput {
  name: string;
  nameHi?: string | null;
  qty?: number;
  unit?: string | null;
  ratePaise?: number;
  status?: GroceryItemStatus;
  assigneeMemberId?: string | null;
  vendorId?: string | null;
  notes?: string | null;
  importBatchId?: string | null;
}

export type UpdateGroceryItemInput = Partial<CreateGroceryItemInput>;

export async function listGroceryLists(
  weddingId: string
): Promise<GroceryListWithSummary[]> {
  const lists = db
    .select()
    .from(groceryList)
    .where(
      and(
        eq(groceryList.weddingId, weddingId),
        isNull(groceryList.deletedAt)
      )
    )
    .orderBy(desc(groceryList.createdAt))
    .all();

  if (lists.length === 0) {
    return [];
  }

  const listIds = lists.map((l) => l.id);
  const items = db
    .select()
    .from(groceryItem)
    .where(
      and(
        inArray(groceryItem.listId, listIds),
        isNull(groceryItem.deletedAt)
      )
    )
    .all();

  const statsMap = new Map<
    string,
    { itemCount: number; boughtCount: number; totalPaise: number }
  >();

  for (const item of items) {
    let stats = statsMap.get(item.listId);
    if (!stats) {
      stats = { itemCount: 0, boughtCount: 0, totalPaise: 0 };
      statsMap.set(item.listId, stats);
    }
    stats.itemCount += 1;
    if (item.status === 'bought') {
      stats.boughtCount += 1;
    }
    stats.totalPaise += Math.round(item.qty * item.ratePaise);
  }

  return lists.map((list) => {
    const stats = statsMap.get(list.id) ?? {
      itemCount: 0,
      boughtCount: 0,
      totalPaise: 0,
    };
    return {
      ...list,
      itemCount: stats.itemCount,
      boughtCount: stats.boughtCount,
      totalPaise: stats.totalPaise,
    };
  });
}

export async function createGroceryList(
  weddingId: string,
  data: CreateGroceryListInput
): Promise<GroceryListRow> {
  const now = Date.now();
  return db
    .insert(groceryList)
    .values({
      id: ulid(),
      weddingId,
      name: data.name,
      eventId: data.eventId ?? null,
      kind: data.kind ?? 'general',
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
}

export async function softDeleteGroceryList(id: string): Promise<void> {
  const now = Date.now();
  db.transaction((tx) => {
    tx.update(groceryItem)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(groceryItem.listId, id), isNull(groceryItem.deletedAt)))
      .run();

    tx.update(groceryList)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(groceryList.id, id), isNull(groceryList.deletedAt)))
      .run();
  });
}

export async function listGroceryItems(
  listId: string
): Promise<GroceryItemRow[]> {
  return db
    .select()
    .from(groceryItem)
    .where(and(eq(groceryItem.listId, listId), isNull(groceryItem.deletedAt)))
    .orderBy(desc(groceryItem.status), asc(groceryItem.createdAt))
    .all();
}

export async function createGroceryItem(
  listId: string,
  data: CreateGroceryItemInput
): Promise<GroceryItemRow> {
  const now = Date.now();
  return db
    .insert(groceryItem)
    .values({
      id: ulid(),
      listId,
      name: data.name,
      nameHi: data.nameHi ?? null,
      qty: data.qty ?? 1,
      unit: data.unit ?? null,
      ratePaise: data.ratePaise ?? 0,
      status: data.status ?? 'pending',
      assigneeMemberId: data.assigneeMemberId ?? null,
      vendorId: data.vendorId ?? null,
      notes: data.notes ?? null,
      importBatchId: data.importBatchId ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
}

export async function createGroceryItemsBatch(
  listId: string,
  items: CreateGroceryItemInput[]
): Promise<GroceryItemRow[]> {
  if (items.length === 0) return [];
  const now = Date.now();
  return db.transaction((tx) => {
    const rows = items.map((data, idx) => ({
      id: ulid(now + idx),
      listId,
      name: data.name,
      nameHi: data.nameHi ?? null,
      qty: data.qty ?? 1,
      unit: data.unit ?? null,
      ratePaise: data.ratePaise ?? 0,
      status: data.status ?? ('pending' as const),
      assigneeMemberId: data.assigneeMemberId ?? null,
      vendorId: data.vendorId ?? null,
      notes: data.notes ?? null,
      importBatchId: data.importBatchId ?? null,
      createdAt: now + idx,
      updatedAt: now + idx,
    }));
    tx.insert(groceryItem).values(rows).run();
    return rows as GroceryItemRow[];
  });
}

export async function createDefaultGroceryList(
  weddingId: string,
  name = 'Wedding Ration & Kirana (राशन सूची)',
  kind: GroceryListKind = 'catering'
): Promise<GroceryListRow> {
  const now = Date.now();
  const listId = ulid(now);
  return db.transaction((tx) => {
    const createdList = tx
      .insert(groceryList)
      .values({
        id: listId,
        weddingId,
        name,
        eventId: null,
        kind,
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get();

    const itemsToSeed =
      kind === 'samagri'
        ? DEFAULT_GROCERY_ITEMS.filter((i) => i.category === 'Pooja & Samagri')
        : DEFAULT_GROCERY_ITEMS.filter((i) => i.category !== 'Pooja & Samagri');

    if (itemsToSeed.length > 0) {
      tx.insert(groceryItem)
        .values(
          itemsToSeed.map((item, idx) => ({
            id: ulid(now + idx + 1),
            listId,
            name: item.name,
            nameHi: item.nameHi,
            qty: item.defaultQty,
            unit: item.defaultUnit,
            ratePaise: 0,
            status: 'pending' as const,
            assigneeMemberId: null,
            vendorId: null,
            notes: item.category,
            importBatchId: null,
            createdAt: now + idx + 1,
            updatedAt: now + idx + 1,
          }))
        )
        .run();
    }

    return createdList;
  });
}

export async function updateGroceryItem(
  id: string,
  data: UpdateGroceryItemInput
): Promise<GroceryItemRow | undefined> {
  const now = Date.now();
  return db
    .update(groceryItem)
    .set({
      ...data,
      updatedAt: now,
    })
    .where(and(eq(groceryItem.id, id), isNull(groceryItem.deletedAt)))
    .returning()
    .get();
}

export async function toggleGroceryItemStatus(
  id: string
): Promise<GroceryItemRow | undefined> {
  const existing = db
    .select()
    .from(groceryItem)
    .where(and(eq(groceryItem.id, id), isNull(groceryItem.deletedAt)))
    .get();

  if (!existing) {
    return undefined;
  }

  const nextStatus: GroceryItemStatus =
    existing.status === 'bought' ? 'pending' : 'bought';
  const now = Date.now();

  return db
    .update(groceryItem)
    .set({ status: nextStatus, updatedAt: now })
    .where(and(eq(groceryItem.id, id), isNull(groceryItem.deletedAt)))
    .returning()
    .get();
}

export async function softDeleteGroceryItem(id: string): Promise<void> {
  const now = Date.now();
  db.update(groceryItem)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(groceryItem.id, id), isNull(groceryItem.deletedAt)))
    .run();
}

export async function scaleGroceryList(
  listId: string,
  factor: number
): Promise<GroceryItemRow[]> {
  const now = Date.now();
  return db.transaction((tx) => {
    const items = tx
      .select()
      .from(groceryItem)
      .where(
        and(eq(groceryItem.listId, listId), isNull(groceryItem.deletedAt))
      )
      .all();

    const updated: GroceryItemRow[] = [];
    for (const item of items) {
      const scaledQty = Math.round(item.qty * factor * 100) / 100;
      const row = tx
        .update(groceryItem)
        .set({ qty: scaledQty, updatedAt: now })
        .where(eq(groceryItem.id, item.id))
        .returning()
        .get();
      if (row) {
        updated.push(row);
      }
    }
    return updated;
  });
}
