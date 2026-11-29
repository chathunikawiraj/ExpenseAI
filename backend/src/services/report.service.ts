import { Prisma } from '@prisma/client';
import prisma from '../config/database.js';
import {
  calculateBudgetProgress,
} from './budget-monitoring.service.js';
import {
  calculateSavingsGoalProgress,
} from './planning.service.js';

const utcDate = (year: number, monthIndex: number, day: number): Date => {
  const date = new Date(0);
  date.setUTCHours(0, 0, 0, 0);
  date.setUTCFullYear(year, monthIndex, day);
  return date;
};

const formatMonth = (date: Date): string =>
  `${String(date.getUTCFullYear()).padStart(4, '0')}-${String(date.getUTCMonth() + 1).padStart(2, '0')}`;

const amountOrZero = (amount: Prisma.Decimal | null): Prisma.Decimal =>
  amount ?? new Prisma.Decimal(0);

const amountChange = (current: Prisma.Decimal, previous: Prisma.Decimal) => {
  const difference = current.minus(previous);
  return {
    amount: difference.toNumber(),
    percentage: previous.isZero()
      ? null
      : difference.div(previous).mul(100).toNumber(),
  };
};

export const getMonthlyReport = async (userId: string, month: string) => {
  const [year, monthNumber] = month.split('-').map(Number);
  const start = utcDate(year, monthNumber - 1, 1);
  const end = utcDate(year, monthNumber, 1);
  const previousStart = utcDate(year, monthNumber - 2, 1);
  const previousMonth = formatMonth(previousStart);
  const selectedDateFilter = { gte: start, lt: end };
  const previousDateFilter = { gte: previousStart, lt: start };

  const [
    incomeAggregate,
    expenseAggregate,
    incomeCount,
    expenseCount,
    previousIncomeAggregate,
    previousExpenseAggregate,
    previousIncomeCount,
    previousExpenseCount,
    categoryAggregates,
    budgets,
    goals,
  ] = await Promise.all([
    prisma.income.aggregate({
      where: { userId, date: selectedDateFilter },
      _sum: { amount: true },
    }),
    prisma.expense.aggregate({
      where: { userId, date: selectedDateFilter },
      _sum: { amount: true },
    }),
    prisma.income.count({ where: { userId, date: selectedDateFilter } }),
    prisma.expense.count({ where: { userId, date: selectedDateFilter } }),
    prisma.income.aggregate({
      where: { userId, date: previousDateFilter },
      _sum: { amount: true },
    }),
    prisma.expense.aggregate({
      where: { userId, date: previousDateFilter },
      _sum: { amount: true },
    }),
    prisma.income.count({ where: { userId, date: previousDateFilter } }),
    prisma.expense.count({ where: { userId, date: previousDateFilter } }),
    prisma.expense.groupBy({
      by: ['categoryId'],
      where: { userId, date: selectedDateFilter },
      _sum: { amount: true },
    }),
    prisma.budget.findMany({
      where: { userId, month: start },
      orderBy: [{ categoryId: 'asc' }, { createdAt: 'asc' }],
    }),
    prisma.savingsGoal.findMany({
      where: { userId, createdAt: { lt: end } },
      orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    }),
  ]);

  const categoryIds = [
    ...new Set([
      ...categoryAggregates.map((item) => item.categoryId),
      ...budgets.flatMap((budget) => budget.categoryId ? [budget.categoryId] : []),
    ]),
  ];
  const categories = categoryIds.length
    ? await prisma.category.findMany({
        where: {
          id: { in: categoryIds },
          OR: [
            { userId: null, isDefault: true },
            { userId, isDefault: false },
          ],
        },
        select: { id: true, name: true },
      })
    : [];
  const categoryNames = new Map(categories.map((category) => [category.id, category.name]));

  const totalIncome = amountOrZero(incomeAggregate._sum.amount);
  const totalExpenses = amountOrZero(expenseAggregate._sum.amount);
  const previousIncome = amountOrZero(previousIncomeAggregate._sum.amount);
  const previousExpenses = amountOrZero(previousExpenseAggregate._sum.amount);
  const netBalance = totalIncome.minus(totalExpenses);
  const previousNetBalance = previousIncome.minus(previousExpenses);

  const categoryTotals = new Map(
    categoryAggregates.map((item) => [
      item.categoryId,
      amountOrZero(item._sum.amount),
    ]),
  );
  const categoryBreakdown = categoryAggregates
    .map((item) => {
      const amount = amountOrZero(item._sum.amount);
      return {
        categoryId: item.categoryId,
        categoryName: categoryNames.get(item.categoryId) ?? 'Uncategorized',
        amount: amount.toNumber(),
        percentage: totalExpenses.gt(0)
          ? amount.div(totalExpenses).mul(100).toNumber()
          : 0,
      };
    })
    .sort((left, right) => right.amount - left.amount);

  const goalIds = goals.map((goal) => goal.id);
  const [contributionsToDate, contributionsThisMonth] = goalIds.length
    ? await Promise.all([
        prisma.savingsContribution.groupBy({
          by: ['goalId'],
          where: { goalId: { in: goalIds }, date: { lt: end } },
          _sum: { amount: true },
        }),
        prisma.savingsContribution.groupBy({
          by: ['goalId'],
          where: {
            goalId: { in: goalIds },
            date: selectedDateFilter,
          },
          _sum: { amount: true },
        }),
      ])
    : [[], []];
  const savedByGoal = new Map(
    contributionsToDate.map((item) => [item.goalId, amountOrZero(item._sum.amount)]),
  );
  const contributedByGoal = new Map(
    contributionsThisMonth.map((item) => [item.goalId, amountOrZero(item._sum.amount)]),
  );

  const budgetPerformance = budgets.map((budget) => {
    const spent = budget.categoryId
      ? categoryTotals.get(budget.categoryId) ?? new Prisma.Decimal(0)
      : totalExpenses;
    const progress = calculateBudgetProgress(budget.amount, spent);
    return {
      budgetId: budget.id,
      categoryId: budget.categoryId,
      categoryName: budget.categoryId
        ? categoryNames.get(budget.categoryId) ?? 'Uncategorized'
        : null,
      budgetAmount: budget.amount.toNumber(),
      actualSpending: spent.toNumber(),
      remainingAmount: progress.remaining.toNumber(),
      percentageUsed: progress.percentage.toNumber(),
    };
  });

  const savingsProgress = goals.map((goal) => {
    const savedAmount = savedByGoal.get(goal.id) ?? new Prisma.Decimal(0);
    const progress = calculateSavingsGoalProgress(goal.targetAmount, savedAmount);
    return {
      goalId: goal.id,
      name: goal.name,
      targetAmount: goal.targetAmount.toNumber(),
      savedAmount: progress.savedAmount.toNumber(),
      remainingAmount: progress.remainingAmount.toNumber(),
      percentage: progress.percentage.toNumber(),
      isCompleted: progress.isCompleted,
      contributedThisMonth: (contributedByGoal.get(goal.id) ?? new Prisma.Decimal(0)).toNumber(),
    };
  });

  const transactionCount = incomeCount + expenseCount;
  const previousTransactionCount = previousIncomeCount + previousExpenseCount;

  return {
    month,
    summary: {
      totalIncome: totalIncome.toNumber(),
      totalExpenses: totalExpenses.toNumber(),
      netBalance: netBalance.toNumber(),
      incomeCount,
      expenseCount,
      transactionCount,
      hasTransactions: transactionCount > 0,
    },
    categoryBreakdown,
    budgetPerformance,
    savingsProgress,
    comparison: {
      previousMonth: {
        month: previousMonth,
        totalIncome: previousIncome.toNumber(),
        totalExpenses: previousExpenses.toNumber(),
        netBalance: previousNetBalance.toNumber(),
        incomeCount: previousIncomeCount,
        expenseCount: previousExpenseCount,
        hasTransactions: previousTransactionCount > 0,
      },
      incomeChange: amountChange(totalIncome, previousIncome),
      expenseChange: amountChange(totalExpenses, previousExpenses),
      netBalanceChange: amountChange(netBalance, previousNetBalance),
    },
  };
};
