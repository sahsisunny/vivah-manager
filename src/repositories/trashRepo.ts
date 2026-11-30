import { and, eq, isNotNull } from 'drizzle-orm';
import { db } from '@/db/client';
import {
  event,
  eventChecklistItem,
  expense,
  groceryItem,
  groceryList,
  guest,
  guestEvent,
  payment,
  reminder,
  task,
  vendor,
  vyavharEntry,
} from '@/db/schema';

export type TrashTable =
  | 'event'
  | 'expense'
  | 'guest'
  | 'vendor'
  | 'vyavharEntry'
  | 'groceryList'
  | 'task';

export interface TrashItem {
  id: string;
  table: TrashTable;
  title: string;
  subtitle: string | null;
  deletedAt: number;
}

const TABLE_MAP = {
  event,
  expense,
  guest,
  vendor,
  vyavharEntry,
  groceryList,
  task,
} as const;

export async function listDeletedItems(
  weddingId: string
): Promise<TrashItem[]> {
  const items: TrashItem[] = [];

  const deletedEvents = db
    .select({
      id: event.id,
      title: event.title,
      subtitle: event.venueName,
      deletedAt: event.deletedAt,
    })
    .from(event)
    .where(and(eq(event.weddingId, weddingId), isNotNull(event.deletedAt)))
    .all();

  for (const row of deletedEvents) {
    if (row.deletedAt !== null) {
      items.push({
        id: row.id,
        table: 'event',
        title: row.title,
        subtitle: row.subtitle,
        deletedAt: row.deletedAt,
      });
    }
  }

  const deletedExpenses = db
    .select({
      id: expense.id,
      title: expense.title,
      subtitle: expense.notes,
      deletedAt: expense.deletedAt,
    })
    .from(expense)
    .where(and(eq(expense.weddingId, weddingId), isNotNull(expense.deletedAt)))
    .all();

  for (const row of deletedExpenses) {
    if (row.deletedAt !== null) {
      items.push({
        id: row.id,
        table: 'expense',
        title: row.title,
        subtitle: row.subtitle,
        deletedAt: row.deletedAt,
      });
    }
  }

  const deletedGuests = db
    .select({
      id: guest.id,
      title: guest.name,
      subtitle: guest.village,
      deletedAt: guest.deletedAt,
    })
    .from(guest)
    .where(and(eq(guest.weddingId, weddingId), isNotNull(guest.deletedAt)))
    .all();

  for (const row of deletedGuests) {
    if (row.deletedAt !== null) {
      items.push({
        id: row.id,
        table: 'guest',
        title: row.title,
        subtitle: row.subtitle,
        deletedAt: row.deletedAt,
      });
    }
  }

  const deletedVendors = db
    .select({
      id: vendor.id,
      title: vendor.name,
      subtitle: vendor.serviceType,
      deletedAt: vendor.deletedAt,
    })
    .from(vendor)
    .where(and(eq(vendor.weddingId, weddingId), isNotNull(vendor.deletedAt)))
    .all();

  for (const row of deletedVendors) {
    if (row.deletedAt !== null) {
      items.push({
        id: row.id,
        table: 'vendor',
        title: row.title,
        subtitle: row.subtitle,
        deletedAt: row.deletedAt,
      });
    }
  }

  const deletedVyavhar = db
    .select({
      id: vyavharEntry.id,
      title: vyavharEntry.personName,
      subtitle: vyavharEntry.village,
      deletedAt: vyavharEntry.deletedAt,
    })
    .from(vyavharEntry)
    .where(
      and(
        eq(vyavharEntry.weddingId, weddingId),
        isNotNull(vyavharEntry.deletedAt)
      )
    )
    .all();

  for (const row of deletedVyavhar) {
    if (row.deletedAt !== null) {
      items.push({
        id: row.id,
        table: 'vyavharEntry',
        title: row.title,
        subtitle: row.subtitle,
        deletedAt: row.deletedAt,
      });
    }
  }

  const deletedGroceryLists = db
    .select({
      id: groceryList.id,
      title: groceryList.name,
      subtitle: groceryList.kind,
      deletedAt: groceryList.deletedAt,
    })
    .from(groceryList)
    .where(
      and(
        eq(groceryList.weddingId, weddingId),
        isNotNull(groceryList.deletedAt)
      )
    )
    .all();

  for (const row of deletedGroceryLists) {
    if (row.deletedAt !== null) {
      items.push({
        id: row.id,
        table: 'groceryList',
        title: row.title,
        subtitle: row.subtitle,
        deletedAt: row.deletedAt,
      });
    }
  }

  const deletedTasks = db
    .select({
      id: task.id,
      title: task.title,
      subtitle: task.status,
      deletedAt: task.deletedAt,
    })
    .from(task)
    .where(and(eq(task.weddingId, weddingId), isNotNull(task.deletedAt)))
    .all();

  for (const row of deletedTasks) {
    if (row.deletedAt !== null) {
      items.push({
        id: row.id,
        table: 'task',
        title: row.title,
        subtitle: row.subtitle,
        deletedAt: row.deletedAt,
      });
    }
  }

  return items.sort((a, b) => b.deletedAt - a.deletedAt);
}

export async function restoreItem(
  table: TrashTable,
  id: string
): Promise<void> {
  const now = Date.now();
  const target = TABLE_MAP[table];

  db.update(target)
    .set({ deletedAt: null, updatedAt: now })
    .where(and(eq(target.id, id), isNotNull(target.deletedAt)))
    .run();
}

export async function purgeItem(table: TrashTable, id: string): Promise<void> {
  db.transaction((tx) => {
    switch (table) {
      case 'event':
        tx.delete(eventChecklistItem)
          .where(eq(eventChecklistItem.eventId, id))
          .run();
        tx.delete(reminder).where(eq(reminder.eventId, id)).run();
        tx.delete(guestEvent).where(eq(guestEvent.eventId, id)).run();
        tx.update(expense)
          .set({ eventId: null })
          .where(eq(expense.eventId, id))
          .run();
        tx.delete(event).where(eq(event.id, id)).run();
        break;
      case 'expense':
        tx.delete(payment).where(eq(payment.expenseId, id)).run();
        tx.delete(expense).where(eq(expense.id, id)).run();
        break;
      case 'guest':
        tx.delete(guestEvent).where(eq(guestEvent.guestId, id)).run();
        tx.delete(guest).where(eq(guest.id, id)).run();
        break;
      case 'vendor':
        tx.update(expense)
          .set({ vendorId: null })
          .where(eq(expense.vendorId, id))
          .run();
        tx.delete(vendor).where(eq(vendor.id, id)).run();
        break;
      case 'groceryList':
        tx.delete(groceryItem).where(eq(groceryItem.listId, id)).run();
        tx.delete(groceryList).where(eq(groceryList.id, id)).run();
        break;
      case 'vyavharEntry':
        tx.delete(vyavharEntry).where(eq(vyavharEntry.id, id)).run();
        break;
      case 'task':
        tx.delete(task).where(eq(task.id, id)).run();
        break;
    }
  });
}
