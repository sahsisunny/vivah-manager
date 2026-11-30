import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { db } from '@/db/client';
import { expense, expenseCategory, payment, wedding } from '@/db/schema';
import { ulid } from '@/utils/ids';

export interface CategoryFinanceSummary {
  categoryId: string;
  name: string;
  nameHi: string | null;
  icon: string | null;
  budgetPaise: number;
  spentPaise: number;
  paidPaise: number;
  pendingPaise: number;
}

export interface UpcomingDueExpense {
  expenseId: string;
  title: string;
  totalPaise: number;
  paidPaise: number;
  balancePaise: number;
  dueOn: number;
}

export interface DashboardFinanceSummary {
  totalBudgetPaise: number;
  totalExpensePaise: number;
  totalPaidPaise: number;
  totalPendingPaise: number;
  remainingBudgetPaise: number;
  byCategory: CategoryFinanceSummary[];
  upcomingDues: UpcomingDueExpense[];
}

export async function getDashboardFinanceSummary(
  weddingId: string
): Promise<DashboardFinanceSummary> {
  const [wed] = await db
    .select()
    .from(wedding)
    .where(and(eq(wedding.id, weddingId), isNull(wedding.deletedAt)))
    .limit(1);

  const categories = await db
    .select()
    .from(expenseCategory)
    .where(and(eq(expenseCategory.weddingId, weddingId), isNull(expenseCategory.deletedAt)));

  const expenses = await db
    .select()
    .from(expense)
    .where(and(eq(expense.weddingId, weddingId), isNull(expense.deletedAt)))
    .orderBy(asc(expense.dueOn));

  const expenseIds = expenses.map((e) => e.id);
  const payments =
    expenseIds.length > 0
      ? await db
          .select()
          .from(payment)
          .where(and(inArray(payment.expenseId, expenseIds), isNull(payment.deletedAt)))
      : [];

  const paidByExpense = new Map<string, number>();
  for (const p of payments) {
    paidByExpense.set(p.expenseId, (paidByExpense.get(p.expenseId) ?? 0) + p.amountPaise);
  }

  let totalExpensePaise = 0;
  let totalPaidPaise = 0;

  const catTotals = new Map<string, { spent: number; paid: number }>();
  const upcomingDues: UpcomingDueExpense[] = [];

  for (const exp of expenses) {
    const paid = paidByExpense.get(exp.id) ?? 0;
    totalExpensePaise += exp.totalPaise;
    totalPaidPaise += paid;

    if (exp.categoryId) {
      const prev = catTotals.get(exp.categoryId) ?? { spent: 0, paid: 0 };
      catTotals.set(exp.categoryId, {
        spent: prev.spent + exp.totalPaise,
        paid: prev.paid + paid,
      });
    }

    const balance = exp.totalPaise - paid;
    if (exp.dueOn !== null && balance > 0) {
      upcomingDues.push({
        expenseId: exp.id,
        title: exp.title,
        totalPaise: exp.totalPaise,
        paidPaise: paid,
        balancePaise: balance,
        dueOn: exp.dueOn,
      });
    }
  }

  const byCategory: CategoryFinanceSummary[] = categories.map((cat) => {
    const totals = catTotals.get(cat.id) ?? { spent: 0, paid: 0 };
    return {
      categoryId: cat.id,
      name: cat.name,
      nameHi: cat.nameHi,
      icon: cat.icon,
      budgetPaise: cat.budgetPaise,
      spentPaise: totals.spent,
      paidPaise: totals.paid,
      pendingPaise: Math.max(0, totals.spent - totals.paid),
    };
  });

  const totalBudgetPaise = wed?.totalBudget ?? 0;

  return {
    totalBudgetPaise,
    totalExpensePaise,
    totalPaidPaise,
    totalPendingPaise: Math.max(0, totalExpensePaise - totalPaidPaise),
    remainingBudgetPaise: totalBudgetPaise - totalExpensePaise,
    byCategory,
    upcomingDues,
  };
}

export async function createExpenseFromGroceryList(
  weddingId: string,
  listId: string,
  title: string,
  totalPaise: number,
  categoryId: string | null,
  eventId?: string | null
): Promise<string> {
  const now = Date.now();
  const id = ulid();

  await db.insert(expense).values({
    id,
    weddingId,
    categoryId: categoryId ?? null,
    vendorId: null,
    eventId: eventId ?? null,
    title,
    totalPaise,
    dueOn: null,
    notes: `Generated from grocery list ${listId}`,
    importBatchId: null,
    createdAt: now,
    updatedAt: now,
    deletedAt: null,
  });

  return id;
}
