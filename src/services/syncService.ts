import { eq, inArray } from 'drizzle-orm';
import { db } from '@/db/client';
import {
  appSetting,
  event,
  eventChecklistItem,
  expense,
  expenseCategory,
  groceryItem,
  groceryList,
  guest,
  guestEvent,
  member,
  payment,
  smsTemplate,
  stayUnit,
  subEvent,
  task,
  vendor,
  vyavharEntry,
  wedding,
} from '@/db/schema';
import { setActiveWeddingId } from '@/repositories/weddingRepo';

export interface SyncPayload {
  version: 1;
  weddingId: string;
  exportedAt: number;
  tables: {
    wedding: (typeof wedding.$inferSelect)[];
    member: (typeof member.$inferSelect)[];
    event: (typeof event.$inferSelect)[];
    subEvent?: (typeof subEvent.$inferSelect)[];
    eventChecklistItem: (typeof eventChecklistItem.$inferSelect)[];
    expenseCategory: (typeof expenseCategory.$inferSelect)[];
    vendor: (typeof vendor.$inferSelect)[];
    expense: (typeof expense.$inferSelect)[];
    payment: (typeof payment.$inferSelect)[];
    groceryList: (typeof groceryList.$inferSelect)[];
    groceryItem: (typeof groceryItem.$inferSelect)[];
    stayUnit: (typeof stayUnit.$inferSelect)[];
    guest: (typeof guest.$inferSelect)[];
    guestEvent: (typeof guestEvent.$inferSelect)[];
    vyavharEntry: (typeof vyavharEntry.$inferSelect)[];
    task: (typeof task.$inferSelect)[];
    smsTemplate: (typeof smsTemplate.$inferSelect)[];
    appSetting?: (typeof appSetting.$inferSelect)[];
  };
}

export async function buildSyncPayloadJson(weddingId: string): Promise<{
  json: string;
  totalRecords: number;
}> {
  const weddingRows = await db.select().from(wedding).where(eq(wedding.id, weddingId));
  const memberRows = await db.select().from(member).where(eq(member.weddingId, weddingId));
  const eventRows = await db.select().from(event).where(eq(event.weddingId, weddingId));
  const subEventRows = await db.select().from(subEvent).where(eq(subEvent.weddingId, weddingId));
  const eventIds = new Set(eventRows.map((e) => e.id));
  const allChecklist = await db.select().from(eventChecklistItem);
  const checklistRows = allChecklist.filter((c) => eventIds.has(c.eventId));

  const categoryRows = await db.select().from(expenseCategory).where(eq(expenseCategory.weddingId, weddingId));
  const vendorRows = await db.select().from(vendor).where(eq(vendor.weddingId, weddingId));
  const expenseRows = await db.select().from(expense).where(eq(expense.weddingId, weddingId));
  const expenseIds = new Set(expenseRows.map((e) => e.id));
  const allPayments = await db.select().from(payment);
  const paymentRows = allPayments.filter((p) => expenseIds.has(p.expenseId));

  const groceryListRows = await db.select().from(groceryList).where(eq(groceryList.weddingId, weddingId));
  const listIds = new Set(groceryListRows.map((l) => l.id));
  const allGroceryItems = await db.select().from(groceryItem);
  const groceryItemRows = allGroceryItems.filter((i) => listIds.has(i.listId));

  const stayUnitRows = await db.select().from(stayUnit).where(eq(stayUnit.weddingId, weddingId));
  const guestRows = await db.select().from(guest).where(eq(guest.weddingId, weddingId));
  const guestIds = new Set(guestRows.map((g) => g.id));
  const allGuestEvents = await db.select().from(guestEvent);
  const guestEventRows = allGuestEvents.filter((ge) => guestIds.has(ge.guestId));

  const vyavharRows = await db.select().from(vyavharEntry).where(eq(vyavharEntry.weddingId, weddingId));
  const taskRows = await db.select().from(task).where(eq(task.weddingId, weddingId));
  const smsTemplateRows = await db.select().from(smsTemplate).where(eq(smsTemplate.weddingId, weddingId));
  const weddingSettingKeys = [
    `vehicles_${weddingId}`,
    `venues_${weddingId}`,
    `venue_mode_${weddingId}`,
    `guest_side_mode_${weddingId}`,
  ];
  const appSettingRows = await db
    .select()
    .from(appSetting)
    .where(inArray(appSetting.key, weddingSettingKeys));

  const tables = {
    wedding: weddingRows,
    member: memberRows,
    event: eventRows,
    subEvent: subEventRows,
    eventChecklistItem: checklistRows,
    expenseCategory: categoryRows,
    vendor: vendorRows,
    expense: expenseRows,
    payment: paymentRows,
    groceryList: groceryListRows,
    groceryItem: groceryItemRows,
    stayUnit: stayUnitRows,
    guest: guestRows,
    guestEvent: guestEventRows,
    vyavharEntry: vyavharRows,
    task: taskRows,
    smsTemplate: smsTemplateRows,
    appSetting: appSettingRows,
  };

  const totalRecords = Object.values(tables).reduce((s, arr) => s + arr.length, 0);
  const payload: SyncPayload = {
    version: 1,
    weddingId,
    exportedAt: Date.now(),
    tables,
  };

  return { json: JSON.stringify(payload), totalRecords };
}

/**
 * Merges a received Bluetooth sync payload into local SQLite using ULIDs + newest updatedAt wins.
 */
export async function mergeSyncPayloadJson(rawJson: string): Promise<{
  weddingId: string;
  mergedCount: number;
}> {
  const payload = JSON.parse(rawJson) as SyncPayload;
  if (!payload || payload.version !== 1 || !payload.tables) {
    throw new Error('Invalid Bluetooth sync payload');
  }

  let mergedCount = 0;

  async function mergeTable<T extends { id: string; updatedAt: number }>(
    tx: Parameters<Parameters<typeof db.transaction>[0]>[0],
    table: any,
    rows: T[]
  ) {
    for (const row of rows) {
      const existing = await tx.select().from(table).where(eq(table.id, row.id)).limit(1);
      if (existing.length === 0) {
        await tx.insert(table).values(row);
        mergedCount++;
      } else if (row.updatedAt > existing[0].updatedAt) {
        await tx.update(table).set(row).where(eq(table.id, row.id));
        mergedCount++;
      }
    }
  }

  await db.transaction(async (tx) => {
    const t = payload.tables;
    await mergeTable(tx, wedding, t.wedding ?? []);
    await mergeTable(tx, member, t.member ?? []);
    await mergeTable(tx, event, t.event ?? []);
    await mergeTable(tx, subEvent, t.subEvent ?? []);
    await mergeTable(tx, eventChecklistItem, t.eventChecklistItem ?? []);
    await mergeTable(tx, expenseCategory, t.expenseCategory ?? []);
    await mergeTable(tx, vendor, t.vendor ?? []);
    await mergeTable(tx, expense, t.expense ?? []);
    await mergeTable(tx, payment, t.payment ?? []);
    await mergeTable(tx, groceryList, t.groceryList ?? []);
    await mergeTable(tx, groceryItem, t.groceryItem ?? []);
    await mergeTable(tx, stayUnit, t.stayUnit ?? []);
    await mergeTable(tx, guest, t.guest ?? []);
    await mergeTable(tx, vyavharEntry, t.vyavharEntry ?? []);
    await mergeTable(tx, task, t.task ?? []);
    await mergeTable(tx, smsTemplate, t.smsTemplate ?? []);

    for (const ge of t.guestEvent ?? []) {
      await tx.insert(guestEvent).values(ge).onConflictDoNothing();
    }

    for (const s of t.appSetting ?? []) {
      await tx
        .insert(appSetting)
        .values(s)
        .onConflictDoUpdate({
          target: appSetting.key,
          set: { value: s.value },
        });
      mergedCount++;
    }
  });

  if (payload.weddingId) {
    await setActiveWeddingId(payload.weddingId);
  }

  return { weddingId: payload.weddingId, mergedCount };
}

