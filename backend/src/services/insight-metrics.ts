import { Prisma } from '@prisma/client';

export interface InsightCategoryMetric {
  key: string;
  name: string;
  current: Prisma.Decimal;
  previous: Prisma.Decimal;
  change: Prisma.Decimal;
  percentageChange: Prisma.Decimal | null;
}

export interface InsightBudgetMetric {
  key: string;
  categoryName: string | null;
  budgetAmount: Prisma.Decimal;
  spent: Prisma.Decimal;
  remaining: Prisma.Decimal;
  percentageUsed: Prisma.Decimal;
}

export interface InsightSavingsMetric {
  targetAmount: Prisma.Decimal;
  savedAmount: Prisma.Decimal;
  remainingAmount: Prisma.Decimal;
  percentage: Prisma.Decimal;
}

export interface InsightMetrics {
  period: string;
  previousPeriod: string;
  currency: string;
  income: Prisma.Decimal;
  expenses: Prisma.Decimal;
  netBalance: Prisma.Decimal;
  previousExpenses: Prisma.Decimal;
  expenseChange: Prisma.Decimal;
  expensePercentageChange: Prisma.Decimal | null;
  categories: InsightCategoryMetric[];
  budgets: InsightBudgetMetric[];
  savings: InsightSavingsMetric | null;
  transactionCount: number;
}

export const percentChange = (
  current: Prisma.Decimal,
  previous: Prisma.Decimal,
): Prisma.Decimal | null =>
  previous.isZero() ? null : current.minus(previous).div(previous).mul(100);

export const getPeriodBounds = (period: string) => {
  const [year, month] = period.split('-').map(Number);
  const utcDate = (dateYear: number, monthIndex: number) => {
    const date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(dateYear, monthIndex, 1);
    return date;
  };
  const start = utcDate(year, month - 1);
  const end = utcDate(year, month);
  const previousStart = utcDate(year, month - 2);
  const formatMonth = (date: Date) =>
    `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

  return {
    start,
    end,
    previousStart,
    previousPeriod: formatMonth(previousStart),
  };
};

export const expectedCashFlowCode = (metrics: InsightMetrics) => {
  if (metrics.income.gt(metrics.expenses)) return 'POSITIVE';
  if (metrics.income.lt(metrics.expenses)) return 'NEGATIVE';
  return 'BREAK_EVEN';
};

export const expectedExpenseTrendCode = (metrics: InsightMetrics) => {
  if (metrics.expenses.gt(metrics.previousExpenses)) return 'INCREASED';
  if (metrics.expenses.lt(metrics.previousExpenses)) return 'DECREASED';
  if (metrics.previousExpenses.isZero()) return 'NO_PREVIOUS_SPENDING';
  return 'UNCHANGED';
};
