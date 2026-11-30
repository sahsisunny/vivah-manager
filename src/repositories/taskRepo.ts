import { and, asc, desc, eq, isNotNull, isNull, lt, ne } from 'drizzle-orm';
import { db } from '@/db/client';
import { task } from '@/db/schema';
import { ulid } from '@/utils/ids';

export type TaskRow = typeof task.$inferSelect;
export type TaskStatus = TaskRow['status'];

export interface CreateTaskInput {
  title: string;
  notes?: string | null;
  dueAt?: number | null;
  completedAt?: number | null;
  status?: TaskStatus;
  priority?: number;
  assigneeMemberId?: string | null;
  eventId?: string | null;
}

export type UpdateTaskInput = Partial<CreateTaskInput>;

export async function listTasks(
  weddingId: string,
  status?: TaskStatus
): Promise<TaskRow[]> {
  const conditions = [eq(task.weddingId, weddingId), isNull(task.deletedAt)];

  if (status) {
    conditions.push(eq(task.status, status));
  }

  return db
    .select()
    .from(task)
    .where(and(...conditions))
    .orderBy(asc(task.priority), asc(task.dueAt), desc(task.createdAt))
    .all();
}

export async function createTask(
  weddingId: string,
  data: CreateTaskInput
): Promise<TaskRow> {
  const now = Date.now();
  const status: TaskStatus = data.status ?? 'todo';
  const completedAt =
    data.completedAt !== undefined
      ? data.completedAt
      : status === 'done'
        ? now
        : null;

  return db
    .insert(task)
    .values({
      id: ulid(),
      weddingId,
      title: data.title,
      notes: data.notes ?? null,
      dueAt: data.dueAt ?? null,
      completedAt,
      status,
      priority: data.priority ?? 2,
      assigneeMemberId: data.assigneeMemberId ?? null,
      eventId: data.eventId ?? null,
      createdAt: now,
      updatedAt: now,
    })
    .returning()
    .get();
}

export async function updateTask(
  id: string,
  data: UpdateTaskInput
): Promise<TaskRow | undefined> {
  const now = Date.now();
  const patch: UpdateTaskInput & { updatedAt: number } = {
    ...data,
    updatedAt: now,
  };

  if (data.status !== undefined && data.completedAt === undefined) {
    patch.completedAt = data.status === 'done' ? now : null;
  }

  return db
    .update(task)
    .set(patch)
    .where(and(eq(task.id, id), isNull(task.deletedAt)))
    .returning()
    .get();
}

export async function setTaskStatus(
  id: string,
  status: TaskStatus
): Promise<TaskRow | undefined> {
  const now = Date.now();
  return db
    .update(task)
    .set({
      status,
      completedAt: status === 'done' ? now : null,
      updatedAt: now,
    })
    .where(and(eq(task.id, id), isNull(task.deletedAt)))
    .returning()
    .get();
}

export async function softDeleteTask(id: string): Promise<void> {
  const now = Date.now();
  db.update(task)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(task.id, id), isNull(task.deletedAt)))
    .run();
}

export async function getOverdueTasks(weddingId: string): Promise<TaskRow[]> {
  const now = Date.now();
  return db
    .select()
    .from(task)
    .where(
      and(
        eq(task.weddingId, weddingId),
        isNull(task.deletedAt),
        ne(task.status, 'done'),
        isNotNull(task.dueAt),
        lt(task.dueAt, now)
      )
    )
    .orderBy(asc(task.dueAt))
    .all();
}
