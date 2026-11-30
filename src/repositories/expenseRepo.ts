import { and, asc, desc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import {
  expenseCategory,
  expense,
  payment,
  vendor,
  event,
} from '@/db/schema';
import { ulid } from '@/utils/ids';
import { computeExpenseSummary } from '@/utils/money';

export type ExpenseCategoryRow = typeof expenseCategory.$inferSelect;
export type ExpenseRow = typeof expense.$inferSelect;
export type PaymentRow = typeof payment.$inferSelect;
export type VendorRow = typeof vendor.$inferSelect;
export type EventRow = typeof event.$inferSelect;

export type ExpenseStatus = 'unpaid' | 'partial' | 'paid' | 'overpaid';

export interface CreateCategoryInput {
  name: string;
  nameHi?: string | null;
  icon?: string | null;
  budgetPaise?: number;
  isDefault?: number;
}

export type UpdateCategoryInput = Partial<CreateCategoryInput>;

export interface ExpenseFilters {
  categoryId?: string;
  vendorId?: string;
  eventId?: string;
  status?: ExpenseStatus;
  search?: string;
}

export interface ExpenseWithPayments extends ExpenseRow {
  category: ExpenseCategoryRow | null;
  vendor: VendorRow | null;
  event: EventRow | null;
  payments: PaymentRow[];
  paidPaise: number;
  balancePaise: number;
  status: ExpenseStatus;
}

export interface ExpenseDetail extends ExpenseRow {
  payments: PaymentRow[];
  paidPaise: number;
  balancePaise: number;
  status: ExpenseStatus;
}

export interface CreateExpenseInput {
  categoryId?: string | null;
  vendorId?: string | null;
  eventId?: string | null;
  title: string;
  totalPaise: number;
  dueOn?: number | null;
  notes?: string | null;
  importBatchId?: string | null;
}

export type UpdateExpenseInput = Partial<CreateExpenseInput>;

export interface CreatePaymentInput {
  amountPaise: number;
  mode?: 'cash' | 'upi' | 'cheque' | 'bank' | 'other';
  paidOn: number;
  paidByMemberId?: string | null;
  reference?: string | null;
  note?: string | null;
  receiptPath?: string | null;
}

export interface CategoryBreakdownItem {
  categoryId: string | null;
  name: string;
  nameHi: string | null;
  icon: string | null;
  budgetPaise: number;
  committedPaise: number;
  paidPaise: number;
  balancePaise: number;
}

export interface BudgetSummary {
  totalCommitted: number;
  totalPaid: number;
  totalBalance: number;
  categoryBreakdown: CategoryBreakdownItem[];
  dueSoonExpenses: ExpenseWithPayments[];
}

export async function listCategories(
  weddingId: string
): Promise<ExpenseCategoryRow[]> {
  return db
    .select()
    .from(expenseCategory)
    .where(
      and(
        eq(expenseCategory.weddingId, weddingId),
        isNull(expenseCategory.deletedAt)
      )
    )
    .orderBy(desc(expenseCategory.isDefault), asc(expenseCategory.name));
}

export async function createCategory(
  weddingId: string,
  data: CreateCategoryInput
): Promise<ExpenseCategoryRow> {
  const now = Date.now();
  const row: typeof expenseCategory.$inferInsert = {
    id: ulid(now),
    weddingId,
    name: data.name,
    nameHi: data.nameHi ?? null,
    icon: data.icon ?? null,
    budgetPaise: data.budgetPaise ?? 0,
    isDefault: data.isDefault ?? 0,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await db.insert(expenseCategory).values(row);
  return row as ExpenseCategoryRow;
}

export async function updateCategory(
  id: string,
  data: UpdateCategoryInput
): Promise<ExpenseCategoryRow | null> {
  const now = Date.now();
  await db
    .update(expenseCategory)
    .set({ ...data, updatedAt: now })
    .where(and(eq(expenseCategory.id, id), isNull(expenseCategory.deletedAt)));

  const rows = await db
    .select()
    .from(expenseCategory)
    .where(and(eq(expenseCategory.id, id), isNull(expenseCategory.deletedAt)))
    .limit(1);
  return rows[0] ?? null;
}

export async function softDeleteCategory(id: string): Promise<void> {
  const now = Date.now();
  await db.transaction(async (tx) => {
    await tx
      .update(expense)
      .set({ categoryId: null, updatedAt: now })
      .where(and(eq(expense.categoryId, id), isNull(expense.deletedAt)));

    await tx
      .update(expenseCategory)
      .set({ deletedAt: now, updatedAt: now })
      .where(eq(expenseCategory.id, id));
  });
}

export async function listExpensesWithPayments(
  weddingId: string,
  filters?: ExpenseFilters
): Promise<ExpenseWithPayments[]> {
  const conditions = [
    eq(expense.weddingId, weddingId),
    isNull(expense.deletedAt),
  ];

  if (filters?.categoryId) {
    conditions.push(eq(expense.categoryId, filters.categoryId));
  }
  if (filters?.vendorId) {
    conditions.push(eq(expense.vendorId, filters.vendorId));
  }
  if (filters?.eventId) {
    conditions.push(eq(expense.eventId, filters.eventId));
  }

  const expenses = await db
    .select()
    .from(expense)
    .where(and(...conditions))
    .orderBy(desc(expense.createdAt));

  if (expenses.length === 0) return [];

  const expenseIds = expenses.map((e) => e.id);

  const [allPayments, categories, vendors, events] = await Promise.all([
    db
      .select()
      .from(payment)
      .where(
        and(inArray(payment.expenseId, expenseIds), isNull(payment.deletedAt))
      )
      .orderBy(desc(payment.paidOn)),
    db
      .select()
      .from(expenseCategory)
      .where(
        and(
          eq(expenseCategory.weddingId, weddingId),
          isNull(expenseCategory.deletedAt)
        )
      ),
    db
      .select()
      .from(vendor)
      .where(and(eq(vendor.weddingId, weddingId), isNull(vendor.deletedAt))),
    db
      .select()
      .from(event)
      .where(and(eq(event.weddingId, weddingId), isNull(event.deletedAt))),
  ]);

  const paymentMap = new Map<string, PaymentRow[]>();
  for (const p of allPayments) {
    const arr = paymentMap.get(p.expenseId);
    if (arr) arr.push(p);
    else paymentMap.set(p.expenseId, [p]);
  }

  const catMap = new Map(categories.map((c) => [c.id, c]));
  const vendorMap = new Map(vendors.map((v) => [v.id, v]));
  const eventMap = new Map(events.map((ev) => [ev.id, ev]));

  const searchLower = filters?.search?.trim().toLowerCase();

  const results: ExpenseWithPayments[] = [];
  for (const exp of expenses) {
    const expPayments = paymentMap.get(exp.id) ?? [];
    const { paidPaise, balancePaise, status } = computeExpenseSummary(
      exp.totalPaise,
      expPayments
    );

    if (filters?.status && status !== filters.status) {
      continue;
    }

    const cat = exp.categoryId ? (catMap.get(exp.categoryId) ?? null) : null;
    const vend = exp.vendorId ? (vendorMap.get(exp.vendorId) ?? null) : null;
    const ev = exp.eventId ? (eventMap.get(exp.eventId) ?? null) : null;

    if (searchLower) {
      const hay = [
        exp.title,
        exp.notes ?? '',
        cat?.name ?? '',
        vend?.name ?? '',
        ev?.title ?? '',
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(searchLower)) continue;
    }

    results.push({
      ...exp,
      category: cat,
      vendor: vend,
      event: ev,
      payments: expPayments,
      paidPaise,
      balancePaise,
      status,
    });
  }

  return results;
}

export async function getExpenseDetail(id: string): Promise<ExpenseDetail | null> {
  const rows = await db
    .select()
    .from(expense)
    .where(and(eq(expense.id, id), isNull(expense.deletedAt)))
    .limit(1);

  const exp = rows[0];
  if (!exp) return null;

  const payments = await db
    .select()
    .from(payment)
    .where(and(eq(payment.expenseId, id), isNull(payment.deletedAt)))
    .orderBy(desc(payment.paidOn));

  const { paidPaise, balancePaise, status } = computeExpenseSummary(
    exp.totalPaise,
    payments
  );

  return {
    ...exp,
    payments,
    paidPaise,
    balancePaise,
    status,
  };
}

export async function createExpense(
  weddingId: string,
  data: CreateExpenseInput,
  initialPayment?: CreatePaymentInput
): Promise<ExpenseDetail> {
  const now = Date.now();
  const expenseId = ulid(now);

  await db.transaction(async (tx) => {
    const newExpense: typeof expense.$inferInsert = {
      id: expenseId,
      weddingId,
      categoryId: data.categoryId ?? null,
      vendorId: data.vendorId ?? null,
      eventId: data.eventId ?? null,
      title: data.title,
      totalPaise: data.totalPaise,
      dueOn: data.dueOn ?? null,
      notes: data.notes ?? null,
      importBatchId: data.importBatchId ?? null,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    };

    await tx.insert(expense).values(newExpense);

    if (initialPayment && initialPayment.amountPaise > 0) {
      await tx.insert(payment).values({
        id: ulid(),
        expenseId,
        amountPaise: initialPayment.amountPaise,
        mode: initialPayment.mode ?? 'cash',
        paidOn: initialPayment.paidOn,
        paidByMemberId: initialPayment.paidByMemberId ?? null,
        reference: initialPayment.reference ?? null,
        note: initialPayment.note ?? null,
        receiptPath: initialPayment.receiptPath ?? null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      });
    }
  });

  return (await getExpenseDetail(expenseId))!;
}

export async function updateExpense(
  id: string,
  data: UpdateExpenseInput
): Promise<ExpenseDetail | null> {
  const now = Date.now();
  await db
    .update(expense)
    .set({ ...data, updatedAt: now })
    .where(and(eq(expense.id, id), isNull(expense.deletedAt)));
  return getExpenseDetail(id);
}

export async function softDeleteExpense(id: string): Promise<void> {
  const now = Date.now();
  await db.transaction(async (tx) => {
    await tx
      .update(expense)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(expense.id, id), isNull(expense.deletedAt)));

    await tx
      .update(payment)
      .set({ deletedAt: now, updatedAt: now })
      .where(and(eq(payment.expenseId, id), isNull(payment.deletedAt)));
  });
}

export async function addPayment(
  expenseId: string,
  data: CreatePaymentInput
): Promise<PaymentRow> {
  const now = Date.now();
  const row: typeof payment.$inferInsert = {
    id: ulid(now),
    expenseId,
    amountPaise: data.amountPaise,
    mode: data.mode ?? 'cash',
    paidOn: data.paidOn,
    paidByMemberId: data.paidByMemberId ?? null,
    reference: data.reference ?? null,
    note: data.note ?? null,
    receiptPath: data.receiptPath ?? null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  };
  await db.insert(payment).values(row);
  return row as PaymentRow;
}

export async function softDeletePayment(id: string): Promise<void> {
  const now = Date.now();
  await db
    .update(payment)
    .set({ deletedAt: now, updatedAt: now })
    .where(and(eq(payment.id, id), isNull(payment.deletedAt)));
}

export async function getBudgetSummary(
  weddingId: string
): Promise<BudgetSummary> {
  const [categories, expenses] = await Promise.all([
    listCategories(weddingId),
    listExpensesWithPayments(weddingId),
  ]);

  let totalCommitted = 0;
  let totalPaid = 0;

  const catTotals = new Map<
    string | null,
    { committedPaise: number; paidPaise: number }
  >();

  for (const exp of expenses) {
    totalCommitted += exp.totalPaise;
    totalPaid += exp.paidPaise;

    const key = exp.categoryId ?? null;
    const prev = catTotals.get(key) ?? { committedPaise: 0, paidPaise: 0 };
    prev.committedPaise += exp.totalPaise;
    prev.paidPaise += exp.paidPaise;
    catTotals.set(key, prev);
  }

  const categoryBreakdown: CategoryBreakdownItem[] = categories.map((cat) => {
    const t = catTotals.get(cat.id) ?? { committedPaise: 0, paidPaise: 0 };
    return {
      categoryId: cat.id,
      name: cat.name,
      nameHi: cat.nameHi,
      icon: cat.icon,
      budgetPaise: cat.budgetPaise,
      committedPaise: t.committedPaise,
      paidPaise: t.paidPaise,
      balancePaise: t.committedPaise - t.paidPaise,
    };
  });

  const uncategorized = catTotals.get(null);
  if (uncategorized && (uncategorized.committedPaise > 0 || uncategorized.paidPaise > 0)) {
    categoryBreakdown.push({
      categoryId: null,
      name: 'Uncategorized',
      nameHi: 'अवर्गीकृत',
      icon: 'dots-horizontal-circle',
      budgetPaise: 0,
      committedPaise: uncategorized.committedPaise,
      paidPaise: uncategorized.paidPaise,
      balancePaise: uncategorized.committedPaise - uncategorized.paidPaise,
    });
  }

  const sevenDaysFromNow = Date.now() + 7 * 24 * 60 * 60 * 1000;
  const dueSoonExpenses = expenses
    .filter(
      (exp) =>
        exp.dueOn !== null &&
        exp.dueOn <= sevenDaysFromNow &&
        exp.balancePaise > 0
    )
    .sort((a, b) => (a.dueOn ?? 0) - (b.dueOn ?? 0));

  return {
    totalCommitted,
    totalPaid,
    totalBalance: totalCommitted - totalPaid,
    categoryBreakdown,
    dueSoonExpenses,
  };
}
