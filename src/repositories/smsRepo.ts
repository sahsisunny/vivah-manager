import { and, asc, desc, eq, isNull, sql } from 'drizzle-orm';
import { db } from '@/db/client';
import { smsBatch, smsMessage, smsTemplate } from '@/db/schema';
import { ulid } from '@/utils/ids';

export type SmsTemplateRow = typeof smsTemplate.$inferSelect;
export type SmsBatchRow = typeof smsBatch.$inferSelect;
export type SmsMessageRow = typeof smsMessage.$inferSelect;
export type SmsBatchStatus = SmsBatchRow['status'];
export type SmsMessageResultStatus = 'sent' | 'failed' | 'skipped';

export interface CreateSmsTemplateInput {
  name: string;
  body: string;
}

export type UpdateSmsTemplateInput = Partial<CreateSmsTemplateInput>;

export interface CreateSmsBatchInput {
  eventId?: string | null;
  templateId?: string | null;
  bodySnapshot?: string | null;
  status?: SmsBatchStatus;
}

export interface CreateSmsMessageInput {
  guestId?: string | null;
  vendorId?: string | null;
  toPhone: string;
  body: string;
  segments?: number;
}

export async function listTemplates(
  weddingId: string
): Promise<SmsTemplateRow[]> {
  return db
    .select()
    .from(smsTemplate)
    .where(
      and(
        eq(smsTemplate.weddingId, weddingId),
        isNull(smsTemplate.deletedAt)
      )
    )
    .orderBy(desc(smsTemplate.createdAt))
    .all();
}

export async function createTemplate(
  weddingId: string,
  data: CreateSmsTemplateInput
): Promise<SmsTemplateRow> {
  const now = Date.now();
  return db
    .insert(smsTemplate)
    .values({
      id: ulid(),
      weddingId,
      name: data.name,
      body: data.body,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
}

export async function updateTemplate(
  id: string,
  data: UpdateSmsTemplateInput
): Promise<SmsTemplateRow | undefined> {
  const now = Date.now();
  return db
    .update(smsTemplate)
    .set({
      ...data,
      updatedAt: now,
    })
    .where(and(eq(smsTemplate.id, id), isNull(smsTemplate.deletedAt)))
    .returning()
    .get();
}

export async function softDeleteTemplate(id: string): Promise<void> {
  const now = Date.now();
  db.update(smsTemplate)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(smsTemplate.id, id), isNull(smsTemplate.deletedAt)))
    .run();
}

export async function listBatches(weddingId: string): Promise<SmsBatchRow[]> {
  return db
    .select()
    .from(smsBatch)
    .where(
      and(eq(smsBatch.weddingId, weddingId), isNull(smsBatch.deletedAt))
    )
    .orderBy(desc(smsBatch.createdAt))
    .all();
}

export async function getBatchMessages(
  batchId: string
): Promise<SmsMessageRow[]> {
  return db
    .select()
    .from(smsMessage)
    .where(
      and(eq(smsMessage.batchId, batchId), isNull(smsMessage.deletedAt))
    )
    .orderBy(asc(smsMessage.createdAt))
    .all();
}

export async function createBatchWithMessages(
  weddingId: string,
  batchData: CreateSmsBatchInput,
  messages: CreateSmsMessageInput[]
): Promise<{ batch: SmsBatchRow; messages: SmsMessageRow[] }> {
  const now = Date.now();

  return db.transaction((tx) => {
    const batch = tx
      .insert(smsBatch)
      .values({
        id: ulid(),
        weddingId,
        eventId: batchData.eventId ?? null,
        templateId: batchData.templateId ?? null,
        bodySnapshot: batchData.bodySnapshot ?? null,
        status: batchData.status ?? 'queued',
        createdAt: now,
        updatedAt: now,
      })
      .returning()
      .get();

    const insertedMessages: SmsMessageRow[] = [];
    for (const msg of messages) {
      const inserted = tx
        .insert(smsMessage)
        .values({
          id: ulid(),
          batchId: batch.id,
          guestId: msg.guestId ?? null,
          vendorId: msg.vendorId ?? null,
          toPhone: msg.toPhone,
          body: msg.body,
          segments: msg.segments ?? 1,
          status: 'queued',
          error: null,
          attempts: 0,
          sentAt: null,
          createdAt: now,
          updatedAt: now,
        })
        .returning()
        .get();
      insertedMessages.push(inserted);
    }

    return { batch, messages: insertedMessages };
  });
}

export async function listQueuedMessages(
  batchId: string
): Promise<SmsMessageRow[]> {
  return db
    .select()
    .from(smsMessage)
    .where(
      and(
        eq(smsMessage.batchId, batchId),
        eq(smsMessage.status, 'queued'),
        isNull(smsMessage.deletedAt)
      )
    )
    .orderBy(asc(smsMessage.createdAt))
    .all();
}

export async function markMessageResult(
  id: string,
  status: SmsMessageResultStatus,
  error?: string
): Promise<SmsMessageRow | undefined> {
  const now = Date.now();
  return db
    .update(smsMessage)
    .set({
      status,
      error: error ?? null,
      attempts:
        status === 'skipped'
          ? smsMessage.attempts
          : sql`${smsMessage.attempts} + 1`,
      sentAt: status === 'sent' ? now : null,
      updatedAt: now,
    })
    .where(and(eq(smsMessage.id, id), isNull(smsMessage.deletedAt)))
    .returning()
    .get();
}

export async function updateBatchStatus(
  batchId: string,
  status: SmsBatchStatus
): Promise<SmsBatchRow | undefined> {
  const now = Date.now();
  return db
    .update(smsBatch)
    .set({ status, updatedAt: now })
    .where(and(eq(smsBatch.id, batchId), isNull(smsBatch.deletedAt)))
    .returning()
    .get();
}
