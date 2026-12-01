import { and, desc, eq, inArray, isNull } from 'drizzle-orm';
import JSZip from 'jszip';
import { db } from '@/db/client';
import {
  appSetting,
  backupLog,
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
  reminder,
  smsBatch,
  smsMessage,
  smsTemplate,
  stayUnit,
  subEvent,
  task,
  vendor,
  vyavharEntry,
  wedding,
} from '@/db/schema';
import {
  deleteFileIfExists,
  ensureDir,
  fileExists,
  getBackupsDir,
  getFileSize,
  getReceiptsDir,
  readBase64File,
  writeBase64File,
} from '@/adapters/files';
import { ulid } from '@/utils/ids';

const TWELVE_HOURS_MS = 12 * 60 * 60 * 1000;
const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_AUTO_BACKUPS = 7;

interface BackupManifest {
  version: number;
  app: string;
  weddingId: string;
  createdAt: number;
  counts: Record<string, number>;
}

interface BackupPayload {
  wedding: Array<typeof wedding.$inferSelect>;
  member: Array<typeof member.$inferSelect>;
  event: Array<typeof event.$inferSelect>;
  subEvent?: Array<typeof subEvent.$inferSelect>;
  eventChecklistItem: Array<typeof eventChecklistItem.$inferSelect>;
  reminder: Array<typeof reminder.$inferSelect>;
  expenseCategory: Array<typeof expenseCategory.$inferSelect>;
  vendor: Array<typeof vendor.$inferSelect>;
  expense: Array<typeof expense.$inferSelect>;
  payment: Array<typeof payment.$inferSelect>;
  groceryList: Array<typeof groceryList.$inferSelect>;
  groceryItem: Array<typeof groceryItem.$inferSelect>;
  stayUnit: Array<typeof stayUnit.$inferSelect>;
  guest: Array<typeof guest.$inferSelect>;
  guestEvent: Array<typeof guestEvent.$inferSelect>;
  vyavharEntry: Array<typeof vyavharEntry.$inferSelect>;
  task: Array<typeof task.$inferSelect>;
  smsTemplate: Array<typeof smsTemplate.$inferSelect>;
  smsBatch: Array<typeof smsBatch.$inferSelect>;
  smsMessage: Array<typeof smsMessage.$inferSelect>;
  appSetting: Array<typeof appSetting.$inferSelect>;
}

function fileNameFromUri(uri: string): string {
  const idx = uri.lastIndexOf('/');
  return idx >= 0 ? uri.slice(idx + 1) : uri;
}

async function buildBackupArchive(weddingId: string): Promise<{
  zipBase64: string;
  receiptCount: number;
  now: number;
}> {

  const weddings = await db
    .select()
    .from(wedding)
    .where(and(eq(wedding.id, weddingId), isNull(wedding.deletedAt)));

  const members = await db
    .select()
    .from(member)
    .where(and(eq(member.weddingId, weddingId), isNull(member.deletedAt)));

  const events = await db
    .select()
    .from(event)
    .where(and(eq(event.weddingId, weddingId), isNull(event.deletedAt)));
  const subEvents = await db
    .select()
    .from(subEvent)
    .where(and(eq(subEvent.weddingId, weddingId), isNull(subEvent.deletedAt)));
  const eventIds = events.map((e) => e.id);

  const checklistItems =
    eventIds.length > 0
      ? await db
          .select()
          .from(eventChecklistItem)
          .where(
            and(
              inArray(eventChecklistItem.eventId, eventIds),
              isNull(eventChecklistItem.deletedAt)
            )
          )
      : [];

  const reminders =
    eventIds.length > 0
      ? await db
          .select()
          .from(reminder)
          .where(and(inArray(reminder.eventId, eventIds), isNull(reminder.deletedAt)))
      : [];

  const categories = await db
    .select()
    .from(expenseCategory)
    .where(and(eq(expenseCategory.weddingId, weddingId), isNull(expenseCategory.deletedAt)));

  const vendors = await db
    .select()
    .from(vendor)
    .where(and(eq(vendor.weddingId, weddingId), isNull(vendor.deletedAt)));

  const expenses = await db
    .select()
    .from(expense)
    .where(and(eq(expense.weddingId, weddingId), isNull(expense.deletedAt)));
  const expenseIds = expenses.map((e) => e.id);

  const payments =
    expenseIds.length > 0
      ? await db
          .select()
          .from(payment)
          .where(and(inArray(payment.expenseId, expenseIds), isNull(payment.deletedAt)))
      : [];

  const groceryLists = await db
    .select()
    .from(groceryList)
    .where(and(eq(groceryList.weddingId, weddingId), isNull(groceryList.deletedAt)));
  const listIds = groceryLists.map((l) => l.id);

  const groceryItems =
    listIds.length > 0
      ? await db
          .select()
          .from(groceryItem)
          .where(and(inArray(groceryItem.listId, listIds), isNull(groceryItem.deletedAt)))
      : [];

  const stayUnits = await db
    .select()
    .from(stayUnit)
    .where(and(eq(stayUnit.weddingId, weddingId), isNull(stayUnit.deletedAt)));

  const guests = await db
    .select()
    .from(guest)
    .where(and(eq(guest.weddingId, weddingId), isNull(guest.deletedAt)));
  const guestIds = guests.map((g) => g.id);

  const guestEvents =
    guestIds.length > 0
      ? await db.select().from(guestEvent).where(inArray(guestEvent.guestId, guestIds))
      : [];

  const vyavharEntries = await db
    .select()
    .from(vyavharEntry)
    .where(and(eq(vyavharEntry.weddingId, weddingId), isNull(vyavharEntry.deletedAt)));

  const tasks = await db
    .select()
    .from(task)
    .where(and(eq(task.weddingId, weddingId), isNull(task.deletedAt)));

  const smsTemplates = await db
    .select()
    .from(smsTemplate)
    .where(and(eq(smsTemplate.weddingId, weddingId), isNull(smsTemplate.deletedAt)));

  const smsBatches = await db
    .select()
    .from(smsBatch)
    .where(and(eq(smsBatch.weddingId, weddingId), isNull(smsBatch.deletedAt)));
  const batchIds = smsBatches.map((b) => b.id);

  const smsMessages =
    batchIds.length > 0
      ? await db
          .select()
          .from(smsMessage)
          .where(and(inArray(smsMessage.batchId, batchIds), isNull(smsMessage.deletedAt)))
      : [];

  const settings = await db.select().from(appSetting);

  const payload: BackupPayload = {
    wedding: weddings,
    member: members,
    event: events,
    subEvent: subEvents,
    eventChecklistItem: checklistItems,
    reminder: reminders,
    expenseCategory: categories,
    vendor: vendors,
    expense: expenses,
    payment: payments,
    groceryList: groceryLists,
    groceryItem: groceryItems,
    stayUnit: stayUnits,
    guest: guests,
    guestEvent: guestEvents,
    vyavharEntry: vyavharEntries,
    task: tasks,
    smsTemplate: smsTemplates,
    smsBatch: smsBatches,
    smsMessage: smsMessages,
    appSetting: settings,
  };

  const zip = new JSZip();
  zip.file('data.json', JSON.stringify(payload, null, 2));

  let receiptCount = 0;
  const receiptsFolder = zip.folder('receipts');
  if (receiptsFolder) {
    for (const p of payments) {
      if (p.receiptPath && (await fileExists(p.receiptPath))) {
        const b64 = await readBase64File(p.receiptPath);
        receiptsFolder.file(fileNameFromUri(p.receiptPath), b64, { base64: true });
        receiptCount++;
      }
    }
  }

  const now = Date.now();
  const manifest: BackupManifest = {
    version: 1,
    app: 'vivah-manager',
    weddingId,
    createdAt: now,
    counts: {
      events: events.length,
      guests: guests.length,
      expenses: expenses.length,
      payments: payments.length,
      vyavhar: vyavharEntries.length,
      receipts: receiptCount,
    },
  };
  zip.file('manifest.json', JSON.stringify(manifest, null, 2));

  const zipBase64 = await zip.generateAsync({ type: 'base64' });
  return { zipBase64, receiptCount, now };
}

export async function createFullBackup(weddingId: string): Promise<{
  uri: string;
  sizeBytes: number;
  receiptCount: number;
}> {
  const backupsDir = getBackupsDir();
  await ensureDir(backupsDir);

  const { zipBase64, receiptCount, now } = await buildBackupArchive(weddingId);
  const uri = `${backupsDir}vivah-backup-${now}.wmbackup`;
  await writeBase64File(uri, zipBase64);

  const sizeBytes = await getFileSize(uri);
  await db.insert(backupLog).values({
    id: ulid(),
    kind: 'manual',
    path: uri,
    sizeBytes,
    createdAt: now,
  });

  return { uri, sizeBytes, receiptCount };
}

/**
 * Runs an automatic local backup if no 'auto' backup exists or the latest is >= 12 hours old.
 * Keeps only the latest 7 auto-backup archives and prunes older ones.
 */
export async function runAutoBackupIfNeeded(weddingId: string): Promise<void> {
  const [latest] = await db
    .select()
    .from(backupLog)
    .where(eq(backupLog.kind, 'auto'))
    .orderBy(desc(backupLog.createdAt))
    .limit(1);

  if (latest && Date.now() - latest.createdAt < TWELVE_HOURS_MS) {
    return;
  }

  const autoDir = `${getBackupsDir()}auto/`;
  await ensureDir(autoDir);

  const { zipBase64, now } = await buildBackupArchive(weddingId);
  const uri = `${autoDir}vivah-auto-${now}.wmbackup`;
  await writeBase64File(uri, zipBase64);

  const sizeBytes = await getFileSize(uri);
  await db.insert(backupLog).values({
    id: ulid(),
    kind: 'auto',
    path: uri,
    sizeBytes,
    createdAt: now,
  });

  const allAuto = await db
    .select()
    .from(backupLog)
    .where(eq(backupLog.kind, 'auto'))
    .orderBy(desc(backupLog.createdAt));

  for (const stale of allAuto.slice(MAX_AUTO_BACKUPS)) {
    await deleteFileIfExists(stale.path);
    await db.delete(backupLog).where(eq(backupLog.id, stale.id));
  }
}

/**
 * Returns true if no manual/external backup has been recorded in the last 7 days.
 */
export async function needsExternalBackupNudge(): Promise<boolean> {
  const [latest] = await db
    .select()
    .from(backupLog)
    .where(inArray(backupLog.kind, ['manual', 'external', 'full_backup']))
    .orderBy(desc(backupLog.createdAt))
    .limit(1);

  if (!latest) return true;
  return Date.now() - latest.createdAt >= SEVEN_DAYS_MS;
}

export async function restoreFromBackup(
  uri: string,
  mode: 'replace' | 'merge'
): Promise<{ weddingId: string; receiptsRestored: number }> {
  const b64 = await readBase64File(uri);
  const zip = await JSZip.loadAsync(b64, { base64: true });

  const manifestFile = zip.file('manifest.json');
  const dataFile = zip.file('data.json');
  if (!manifestFile || !dataFile) {
    throw new Error('Invalid .wmbackup archive: missing manifest.json or data.json');
  }

  const manifest = JSON.parse(await manifestFile.async('string')) as BackupManifest;
  const payload = JSON.parse(await dataFile.async('string')) as BackupPayload;

  // Restore receipts first and map old filename -> new local URI
  const receiptsDir = getReceiptsDir();
  await ensureDir(receiptsDir);
  const restoredReceiptMap = new Map<string, string>();
  let receiptsRestored = 0;

  const receiptEntries = Object.keys(zip.files).filter(
    (name) => name.startsWith('receipts/') && !zip.files[name].dir
  );
  for (const entryName of receiptEntries) {
    const file = zip.file(entryName);
    if (!file) continue;
    const base64 = await file.async('base64');
    const fname = fileNameFromUri(entryName);
    const destUri = `${receiptsDir}${fname}`;
    await writeBase64File(destUri, base64);
    restoredReceiptMap.set(fname, destUri);
    receiptsRestored++;
  }

  const now = Date.now();
  const targetWeddingId = manifest.weddingId;

  if (mode === 'replace') {
    await db
      .update(wedding)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(wedding.id, targetWeddingId));
  }

  // Upsert helper for tables with `id` primary key
  for (const row of payload.wedding) {
    await db.insert(wedding).values(row).onConflictDoUpdate({
      target: wedding.id,
      set: { ...row, deletedAt: null, updatedAt: now },
    });
  }
  for (const row of payload.member) {
    await db.insert(member).values(row).onConflictDoUpdate({
      target: member.id,
      set: row,
    });
  }
  for (const row of payload.event) {
    await db.insert(event).values(row).onConflictDoUpdate({
      target: event.id,
      set: row,
    });
  }
  for (const row of payload.subEvent ?? []) {
    await db.insert(subEvent).values(row).onConflictDoUpdate({
      target: subEvent.id,
      set: row,
    });
  }
  for (const row of payload.eventChecklistItem) {
    await db.insert(eventChecklistItem).values(row).onConflictDoUpdate({
      target: eventChecklistItem.id,
      set: row,
    });
  }
  for (const row of payload.reminder) {
    await db
      .insert(reminder)
      .values({ ...row, notificationId: null })
      .onConflictDoUpdate({
        target: reminder.id,
        set: { ...row, notificationId: null },
      });
  }
  for (const row of payload.expenseCategory) {
    await db.insert(expenseCategory).values(row).onConflictDoUpdate({
      target: expenseCategory.id,
      set: row,
    });
  }
  for (const row of payload.vendor) {
    await db.insert(vendor).values(row).onConflictDoUpdate({
      target: vendor.id,
      set: row,
    });
  }
  for (const row of payload.expense) {
    await db.insert(expense).values(row).onConflictDoUpdate({
      target: expense.id,
      set: row,
    });
  }
  for (const row of payload.payment) {
    const mappedPath = row.receiptPath
      ? restoredReceiptMap.get(fileNameFromUri(row.receiptPath)) ?? row.receiptPath
      : null;
    const nextRow = { ...row, receiptPath: mappedPath };
    await db.insert(payment).values(nextRow).onConflictDoUpdate({
      target: payment.id,
      set: nextRow,
    });
  }
  for (const row of payload.groceryList) {
    await db.insert(groceryList).values(row).onConflictDoUpdate({
      target: groceryList.id,
      set: row,
    });
  }
  for (const row of payload.groceryItem) {
    await db.insert(groceryItem).values(row).onConflictDoUpdate({
      target: groceryItem.id,
      set: row,
    });
  }
  for (const row of payload.stayUnit) {
    await db.insert(stayUnit).values(row).onConflictDoUpdate({
      target: stayUnit.id,
      set: row,
    });
  }
  for (const row of payload.guest) {
    await db.insert(guest).values(row).onConflictDoUpdate({
      target: guest.id,
      set: row,
    });
  }
  for (const row of payload.guestEvent) {
    await db.insert(guestEvent).values(row).onConflictDoNothing();
  }
  for (const row of payload.vyavharEntry) {
    await db.insert(vyavharEntry).values(row).onConflictDoUpdate({
      target: vyavharEntry.id,
      set: row,
    });
  }
  for (const row of payload.task) {
    await db.insert(task).values(row).onConflictDoUpdate({
      target: task.id,
      set: row,
    });
  }
  for (const row of payload.smsTemplate) {
    await db.insert(smsTemplate).values(row).onConflictDoUpdate({
      target: smsTemplate.id,
      set: row,
    });
  }
  for (const row of payload.smsBatch) {
    await db.insert(smsBatch).values(row).onConflictDoUpdate({
      target: smsBatch.id,
      set: row,
    });
  }
  for (const row of payload.smsMessage) {
    await db.insert(smsMessage).values(row).onConflictDoUpdate({
      target: smsMessage.id,
      set: row,
    });
  }
  for (const row of payload.appSetting) {
    await db.insert(appSetting).values(row).onConflictDoUpdate({
      target: appSetting.key,
      set: { value: row.value },
    });
  }

  await db.insert(backupLog).values({
    id: ulid(),
    kind: `restore_${mode}`,
    path: uri,
    sizeBytes: await getFileSize(uri),
    createdAt: now,
  });

  return { weddingId: targetWeddingId, receiptsRestored };
}
