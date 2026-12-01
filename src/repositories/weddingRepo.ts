import { and, desc, asc, eq, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import {
  appSetting,
  wedding,
  member,
  event,
  eventChecklistItem,
  reminder,
  expenseCategory,
  smsTemplate,
  groceryList,
  groceryItem,
} from '@/db/schema';
import {
  BIHAR_EVENT_TEMPLATES,
  DEFAULT_EXPENSE_CATEGORIES,
  DEFAULT_SMS_TEMPLATES,
} from '@/db/seed/templates';
import { DEFAULT_GROCERY_ITEMS } from '@/db/seed/groceryCatalog';
import { ulid } from '@/utils/ids';
import { addDaysMs, getStartOfDayMs } from '@/utils/dates';

export type WeddingRow = typeof wedding.$inferSelect;
export type MemberRow = typeof member.$inferSelect;

export interface CreateWeddingMemberInput {
  name: string;
  phone?: string | null;
  relation?: string | null;
  isOwner?: number;
}

export interface CreateWeddingInput {
  title: string;
  brideName?: string | null;
  groomName?: string | null;
  brideFamily?: string | null;
  groomFamily?: string | null;
  mySide?: 'ladki' | 'ladka';
  mainVenue?: string | null;
  vivahDate?: number | null;
  totalBudget?: number;
  lang?: 'hi' | 'en';
  members?: CreateWeddingMemberInput[];
  selectedTemplateKeys?: string[];
}

export type UpdateWeddingInput = Partial<
  Omit<typeof wedding.$inferInsert, 'id' | 'createdAt' | 'updatedAt' | 'deletedAt'>
>;

export interface AddMemberInput {
  name: string;
  phone?: string | null;
  relation?: string | null;
  isOwner?: number;
}

const ACTIVE_WEDDING_KEY = 'active_wedding_id';
const DEFAULT_REMINDER_OFFSETS = [1440, 120] as const;

export async function getSetting(key: string): Promise<string | null> {
  const rows = await db
    .select()
    .from(appSetting)
    .where(eq(appSetting.key, key))
    .limit(1);
  return rows[0]?.value ?? null;
}

export async function setSetting(key: string, value: string): Promise<void> {
  await db
    .insert(appSetting)
    .values({ key, value })
    .onConflictDoUpdate({
      target: appSetting.key,
      set: { value },
    });
}

export async function getActiveWeddingId(): Promise<string | null> {
  return getSetting(ACTIVE_WEDDING_KEY);
}

export async function setActiveWeddingId(id: string | null): Promise<void> {
  if (id === null) {
    await db.delete(appSetting).where(eq(appSetting.key, ACTIVE_WEDDING_KEY));
    return;
  }
  await setSetting(ACTIVE_WEDDING_KEY, id);
}

export async function listWeddings(): Promise<WeddingRow[]> {
  return db
    .select()
    .from(wedding)
    .where(isNull(wedding.deletedAt))
    .orderBy(desc(wedding.createdAt));
}

export async function getWedding(id: string): Promise<WeddingRow | null> {
  const rows = await db
    .select()
    .from(wedding)
    .where(and(eq(wedding.id, id), isNull(wedding.deletedAt)))
    .limit(1);
  return rows[0] ?? null;
}

export async function createWeddingWithSeeds(
  input: CreateWeddingInput
): Promise<WeddingRow> {
  const now = Date.now();
  const weddingId = ulid(now);
  const vivahBaseMs = getStartOfDayMs(input.vivahDate ?? now);

  const templates =
    input.selectedTemplateKeys !== undefined
      ? BIHAR_EVENT_TEMPLATES.filter((t) => input.selectedTemplateKeys!.includes(t.key))
      : BIHAR_EVENT_TEMPLATES;

  const createdWedding = await db.transaction(async (tx) => {
    const newWedding: typeof wedding.$inferInsert = {
      id: weddingId,
      title: input.title,
      brideName: input.brideName ?? null,
      groomName: input.groomName ?? null,
      brideFamily: input.brideFamily ?? null,
      groomFamily: input.groomFamily ?? null,
      mySide: input.mySide ?? 'ladki',
      mainVenue: input.mainVenue ?? null,
      vivahDate: input.vivahDate ?? null,
      totalBudget: input.totalBudget ?? 0,
      lang: input.lang ?? 'hi',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    await tx.insert(wedding).values(newWedding);

    if (input.members && input.members.length > 0) {
      const memberRows: Array<typeof member.$inferInsert> = input.members.map((m) => ({
        id: ulid(),
        weddingId,
        name: m.name,
        phone: m.phone ?? null,
        relation: m.relation ?? null,
        isOwner: m.isOwner ?? 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }));
      await tx.insert(member).values(memberRows);
    }

    for (let i = 0; i < templates.length; i++) {
      const tpl = templates[i];
      const eventDayMs = addDaysMs(vivahBaseMs, tpl.dayOffset);
      const startDate = new Date(eventDayMs);
      startDate.setHours(tpl.startHour, tpl.startMinute, 0, 0);
      const startAt = startDate.getTime();
      const endAt = startAt + tpl.durationMinutes * 60_000;
      const eventId = ulid();

      await tx.insert(event).values({
        id: eventId,
        weddingId,
        templateKey: tpl.key,
        title: tpl.title,
        titleHi: tpl.titleHi,
        startAt,
        endAt,
        allDay: 0,
        venueName: input.mainVenue ?? null,
        status: 'planned',
        color: tpl.color,
        sortOrder: i,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });

      if (tpl.checklist.length > 0) {
        const checklistRows: Array<typeof eventChecklistItem.$inferInsert> =
          tpl.checklist.map((itemTitle, idx) => ({
            id: ulid(),
            eventId,
            title: itemTitle,
            isDone: 0,
            assigneeMemberId: null,
            sortOrder: idx,
            createdAt: now,
            updatedAt: now,
            deletedAt: null,
          }));
        await tx.insert(eventChecklistItem).values(checklistRows);
      }

      const reminderRows: Array<typeof reminder.$inferInsert> =
        DEFAULT_REMINDER_OFFSETS.map((offsetMinutes) => ({
          id: ulid(),
          eventId,
          offsetMinutes,
          notifyAt: startAt - offsetMinutes * 60_000,
          notificationId: null,
          createdAt: now,
          updatedAt: now,
          deletedAt: null,
        }));
      await tx.insert(reminder).values(reminderRows);
    }

    const categoryRows: Array<typeof expenseCategory.$inferInsert> =
      DEFAULT_EXPENSE_CATEGORIES.map((cat) => ({
        id: ulid(),
        weddingId,
        name: cat.name,
        nameHi: cat.nameHi,
        icon: cat.icon,
        budgetPaise: 0,
        isDefault: 1,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }));
    await tx.insert(expenseCategory).values(categoryRows);

    const smsRows: Array<typeof smsTemplate.$inferInsert> =
      DEFAULT_SMS_TEMPLATES.map((tpl) => ({
        id: ulid(),
        weddingId,
        name: tpl.name,
        body: tpl.body,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      }));
    await tx.insert(smsTemplate).values(smsRows);

    const defaultListId = ulid(now);
    await tx.insert(groceryList).values({
      id: defaultListId,
      weddingId,
      name: 'Wedding Ration & Kirana (राशन सूची)',
      eventId: null,
      kind: 'catering',
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    const rationItems = DEFAULT_GROCERY_ITEMS.filter(
      (item) => item.category !== 'Pooja & Samagri'
    );
    if (rationItems.length > 0) {
      await tx.insert(groceryItem).values(
        rationItems.map((item, idx) => ({
          id: ulid(now + idx + 1),
          listId: defaultListId,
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
          deletedAt: null,
        }))
      );
    }

    await tx
      .insert(appSetting)
      .values({ key: ACTIVE_WEDDING_KEY, value: weddingId })
      .onConflictDoUpdate({
        target: appSetting.key,
        set: { value: weddingId },
      });

    return newWedding as WeddingRow;
  });

  return createdWedding;
}

export async function updateWedding(
  id: string,
  data: UpdateWeddingInput
): Promise<WeddingRow | null> {
  const now = Date.now();
  await db
    .update(wedding)
    .set({ ...data, updatedAt: now })
    .where(and(eq(wedding.id, id), isNull(wedding.deletedAt)));
  return getWedding(id);
}

export async function softDeleteWedding(id: string): Promise<void> {
  const now = Date.now();
  await db
    .update(wedding)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(wedding.id, id), isNull(wedding.deletedAt)));
}

export async function listMembers(weddingId: string): Promise<MemberRow[]> {
  return db
    .select()
    .from(member)
    .where(and(eq(member.weddingId, weddingId), isNull(member.deletedAt)))
    .orderBy(desc(member.isOwner), asc(member.createdAt));
}

export async function addMember(
  weddingId: string,
  data: AddMemberInput
): Promise<MemberRow> {
  const now = Date.now();
  const row: typeof member.$inferInsert = {
    id: ulid(now),
    weddingId,
    name: data.name,
    phone: data.phone ?? null,
    relation: data.relation ?? null,
    isOwner: data.isOwner ?? 0,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await db.insert(member).values(row);
  return row as MemberRow;
}

export async function softDeleteMember(id: string): Promise<void> {
  const now = Date.now();
  await db
    .update(member)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(member.id, id), isNull(member.deletedAt)));
}
