import { and, eq, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { smsBatch, smsMessage } from '@/db/schema';
import { sendDirectSms } from '@/adapters/sms';

interface BatchControlState {
  paused: boolean;
  cancelled: boolean;
}

const batchControls = new Map<string, BatchControlState>();

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function pauseSmsBatch(batchId: string): Promise<void> {
  const ctrl = batchControls.get(batchId) ?? { paused: false, cancelled: false };
  ctrl.paused = true;
  batchControls.set(batchId, ctrl);

  await db
    .update(smsBatch)
    .set({ status: 'paused', updatedAt: Date.now() })
    .where(and(eq(smsBatch.id, batchId), isNull(smsBatch.deletedAt)));
}

export async function cancelSmsBatch(batchId: string): Promise<void> {
  const ctrl = batchControls.get(batchId) ?? { paused: false, cancelled: false };
  ctrl.cancelled = true;
  batchControls.set(batchId, ctrl);

  await db
    .update(smsBatch)
    .set({ status: 'cancelled', updatedAt: Date.now() })
    .where(and(eq(smsBatch.id, batchId), isNull(smsBatch.deletedAt)));
}

export interface SmsBatchProgress {
  sent: number;
  failed: number;
  total: number;
  currentPhone?: string;
}

export interface RunSmsBatchOptions {
  delayMs: number;
  chunk: number;
  onProgress?: (progress: SmsBatchProgress) => void;
}

export async function runSmsBatch(
  batchId: string,
  opts: RunSmsBatchOptions
): Promise<{
  sent: number;
  failed: number;
  total: number;
  status: 'completed' | 'paused' | 'cancelled';
}> {
  batchControls.set(batchId, { paused: false, cancelled: false });

  await db
    .update(smsBatch)
    .set({ status: 'running', updatedAt: Date.now() })
    .where(and(eq(smsBatch.id, batchId), isNull(smsBatch.deletedAt)));

  const queued = await db
    .select()
    .from(smsMessage)
    .where(
      and(
        eq(smsMessage.batchId, batchId),
        eq(smsMessage.status, 'queued'),
        isNull(smsMessage.deletedAt)
      )
    );

  const total = queued.length;
  let sent = 0;
  let failed = 0;
  const chunkSize = Math.max(1, opts.chunk);
  let finalStatus: 'completed' | 'paused' | 'cancelled' = 'completed';

  for (let i = 0; i < queued.length; i++) {
    const ctrl = batchControls.get(batchId);
    if (ctrl?.cancelled) {
      finalStatus = 'cancelled';
      break;
    }
    if (ctrl?.paused) {
      finalStatus = 'paused';
      break;
    }

    const msg = queued[i];
    const now = Date.now();
    const res = await sendDirectSms(msg.toPhone, msg.body);

    if (res.ok) {
      sent++;
      await db
        .update(smsMessage)
        .set({
          status: 'sent',
          attempts: msg.attempts + 1,
          sentAt: now,
          error: null,
          updatedAt: now,
        })
        .where(eq(smsMessage.id, msg.id));
    } else {
      failed++;
      await db
        .update(smsMessage)
        .set({
          status: 'failed',
          attempts: msg.attempts + 1,
          error: res.error ?? 'Failed to send SMS',
          updatedAt: now,
        })
        .where(eq(smsMessage.id, msg.id));
    }

    opts.onProgress?.({
      sent,
      failed,
      total,
      currentPhone: msg.toPhone,
    });

    if (i < queued.length - 1 && (i + 1) % chunkSize === 0 && opts.delayMs > 0) {
      await sleep(opts.delayMs);
    }
  }

  await db
    .update(smsBatch)
    .set({ status: finalStatus, updatedAt: Date.now() })
    .where(and(eq(smsBatch.id, batchId), isNull(smsBatch.deletedAt)));

  batchControls.delete(batchId);

  return { sent, failed, total, status: finalStatus };
}
