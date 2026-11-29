import { randomUUID } from 'node:crypto';
import { Prisma } from '@prisma/client';
import prisma from '../config/database';
import { env } from '../config/env';
import { calculateBudgetProgress } from './budget-monitoring.service';
import { createInsightContent } from './insight-generator';
import type { InsightAIClient } from './insight-ai.service';
import { createOpenAIInsightClient } from './insight-ai.service';
import {
  getPeriodBounds,
  percentChange,
} from './insight-metrics';
import type {
  InsightBudgetMetric,
  InsightCategoryMetric,
  InsightMetrics,
  InsightSavingsMetric,
} from './insight-metrics';
import { calculateSavingsGoalProgress } from './planning.service';
import {
  insightDetailsSchema,
  insightSourceSchema,
} from '../validators/insight.validator';
import type { InsightDetails } from '../validators/insight.validator';

export const INSIGHT_DISCLAIMER =
  'These insights are for informational purposes only and do not constitute professional financial advice.';

const MAX_CATEGORY_METRICS = 10;
const MAX_BUDGET_METRICS = 10;
const INSIGHT_LEASE_BUFFER_MS = 30_000;

type InsightRecord = {
  id: string;
  userId: string;
  period: string;
  content: string;
  source: string;
  details: Prisma.JsonValue | null;
  createdAt: Date;
};

const emptyInsightDetails = (content: string): InsightDetails => ({
  observations: [content],
  positiveTrends: [],
  increasedCategories: [],
  budgetObservations: [],
  suggestions: [],
});

const insightResponse = (item: InsightRecord) => {
  const parsedDetails = item.details === null
    ? { success: true as const, data: emptyInsightDetails(item.content) }
    : insightDetailsSchema.safeParse(item.details);
  if (!parsedDetails.success) {
    throw new Error('Stored insight details are invalid.');
  }

  return {
    id: item.id,
    userId: item.userId,
    period: item.period,
    text: item.content,
    source: insightSourceSchema.parse(item.source),
    details: parsedDetails.data,
    createdAt: item.createdAt,
    disclaimer: INSIGHT_DISCLAIMER,
  };
};

export const listInsights = async (userId: string) => {
  const items = await prisma.insight.findMany({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });
  return items.map(insightResponse);
};

const amountOrZero = (amount: Prisma.Decimal | null): Prisma.Decimal =>
  amount ?? new Prisma.Decimal(0);

const sumDecimals = (values: Prisma.Decimal[]): Prisma.Decimal =>
  values.reduce((total, value) => total.plus(value), new Prisma.Decimal(0));

export const collectInsightMetrics = async (
  userId: string,
  period: string,
): Promise<InsightMetrics> => {
  const bounds = getPeriodBounds(period);
  const currentDate = { gte: bounds.start, lt: bounds.end };
  const previousDate = { gte: bounds.previousStart, lt: bounds.start };

  const [
    user,
    incomeAggregate,
    incomeCount,
    expenseAggregate,
    expenseCount,
    previousExpenseAggregate,
    currentCategoryRows,
    previousCategoryRows,
    budgets,
    goals,
  ] = await Promise.all([
    prisma.user.findUnique({
      where: { id: userId },
      select: { currency: true },
    }),
    prisma.income.aggregate({
      where: { userId, date: currentDate },
      _sum: { amount: true },
    }),
    prisma.income.count({ where: { userId, date: currentDate } }),
    prisma.expense.aggregate({
      where: { userId, date: currentDate },
      _sum: { amount: true },
    }),
    prisma.expense.count({ where: { userId, date: currentDate } }),
    prisma.expense.aggregate({
      where: { userId, date: previousDate },
      _sum: { amount: true },
    }),
    prisma.expense.groupBy({
      by: ['categoryId'],
      where: { userId, date: currentDate },
      _sum: { amount: true },
    }),
    prisma.expense.groupBy({
      by: ['categoryId'],
      where: { userId, date: previousDate },
      _sum: { amount: true },
    }),
    prisma.budget.findMany({
      where: { userId, month: bounds.start },
      select: { categoryId: true, amount: true },
    }),
    prisma.savingsGoal.findMany({
      where: { userId, createdAt: { lt: bounds.end } },
      select: { id: true, targetAmount: true },
    }),
  ]);
  if (!user) throw new Error('Insight owner is unavailable.');

  const categoryIds = [...new Set([
    ...currentCategoryRows.map(({ categoryId }) => categoryId),
    ...previousCategoryRows.map(({ categoryId }) => categoryId),
    ...budgets.flatMap(({ categoryId }) => categoryId ? [categoryId] : []),
  ])];
  const categoryRows = categoryIds.length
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
  const categoryNames = new Map(categoryRows.map(({ id, name }) => [id, name]));
  const currentByCategory = new Map(
    currentCategoryRows.map(({ categoryId, _sum }) => [
      categoryId,
      amountOrZero(_sum.amount),
    ]),
  );
  const previousByCategory = new Map(
    previousCategoryRows.map(({ categoryId, _sum }) => [
      categoryId,
      amountOrZero(_sum.amount),
    ]),
  );
  const totalIncome = amountOrZero(incomeAggregate._sum.amount);
  const totalExpenses = amountOrZero(expenseAggregate._sum.amount);
  const previousExpenses = amountOrZero(previousExpenseAggregate._sum.amount);

  const categories: InsightCategoryMetric[] = categoryIds
    .map((categoryId) => {
      const current = currentByCategory.get(categoryId) ?? new Prisma.Decimal(0);
      const previous = previousByCategory.get(categoryId) ?? new Prisma.Decimal(0);
      const change = current.minus(previous);
      return {
        key: '',
        name: categoryNames.get(categoryId) ?? 'Other category',
        current,
        previous,
        change,
        percentageChange: percentChange(current, previous),
      };
    })
    .sort((left, right) =>
      right.current.comparedTo(left.current) ||
      right.previous.comparedTo(left.previous)
    )
    .slice(0, MAX_CATEGORY_METRICS)
    .map((category, index) => ({ ...category, key: `category_${index + 1}` }));

  const categoryAmountById = new Map(categoryIds.map((id) => [
    id,
    currentByCategory.get(id) ?? new Prisma.Decimal(0),
  ]));
  const budgetMetrics: InsightBudgetMetric[] = budgets
    .map((budget) => {
      const spent = budget.categoryId
        ? categoryAmountById.get(budget.categoryId) ?? new Prisma.Decimal(0)
        : totalExpenses;
      const progress = calculateBudgetProgress(budget.amount, spent);
      return {
        key: '',
        categoryName: budget.categoryId
          ? categoryNames.get(budget.categoryId) ?? 'Other category'
          : null,
        budgetAmount: budget.amount,
        spent,
        remaining: progress.remaining,
        percentageUsed: progress.percentage,
      };
    })
    .sort((left, right) => right.percentageUsed.comparedTo(left.percentageUsed))
    .slice(0, MAX_BUDGET_METRICS)
    .map((budget, index) => ({ ...budget, key: `budget_${index + 1}` }));

  const goalIds = goals.map(({ id }) => id);
  const contributions = goalIds.length
    ? await prisma.savingsContribution.groupBy({
        by: ['goalId'],
        where: { goalId: { in: goalIds }, date: { lt: bounds.end } },
        _sum: { amount: true },
      })
    : [];
  const contributionsByGoal = new Map(
    contributions.map(({ goalId, _sum }) => [goalId, amountOrZero(_sum.amount)]),
  );
  let savings: InsightSavingsMetric | null = null;
  if (goals.length) {
    const progressRows = goals.map((goal) =>
      calculateSavingsGoalProgress(
        goal.targetAmount,
        contributionsByGoal.get(goal.id) ?? new Prisma.Decimal(0),
      )
    );
    const targetAmount = sumDecimals(goals.map(({ targetAmount: amount }) => amount));
    const savedAmount = sumDecimals(progressRows.map(({ savedAmount: amount }) => amount));
    const remainingAmount = sumDecimals(progressRows.map(({ remainingAmount: amount }) => amount));
    const amountAppliedToTargets = targetAmount.minus(remainingAmount);
    savings = {
      targetAmount,
      savedAmount,
      remainingAmount,
      percentage: targetAmount.gt(0)
        ? amountAppliedToTargets.div(targetAmount).mul(100)
        : new Prisma.Decimal(0),
    };
  }

  return {
    period,
    previousPeriod: bounds.previousPeriod,
    currency: user.currency,
    income: totalIncome,
    expenses: totalExpenses,
    netBalance: totalIncome.minus(totalExpenses),
    previousExpenses,
    expenseChange: totalExpenses.minus(previousExpenses),
    expensePercentageChange: percentChange(totalExpenses, previousExpenses),
    categories,
    budgets: budgetMetrics,
    savings,
    transactionCount: incomeCount + expenseCount,
  };
};

type InsightGenerationResult =
  | { status: 'created'; insight: ReturnType<typeof insightResponse> }
  | { status: 'cached'; insight: ReturnType<typeof insightResponse> }
  | { status: 'insufficient' }
  | { status: 'busy' };

const findInsight = async (userId: string, period: string) =>
  prisma.insight.findFirst({
    where: { userId, period },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

const findLatestInsight = async (userId: string) =>
  prisma.insight.findFirst({
    where: { userId },
    orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
  });

const claimGenerationLease = async (
  userId: string,
  period: string,
  leaseToken: string,
  expiresAt: Date,
) => {
  const now = new Date();
  try {
    await prisma.insightGenerationLock.create({
      data: { userId, period, leaseToken, expiresAt },
    });
    return true;
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
      throw error;
    }
    const reclaimed = await prisma.insightGenerationLock.updateMany({
      where: { userId, period, expiresAt: { lte: now } },
      data: { leaseToken, expiresAt },
    });
    return reclaimed.count === 1;
  }
};

let openAIClient: InsightAIClient | undefined;

const configuredAIClient = (): InsightAIClient | undefined => {
  if (
    env.NODE_ENV === 'test' ||
    !env.INSIGHT_AI_ENABLED ||
    !env.OPENAI_API_KEY
  ) return undefined;

  openAIClient ??= createOpenAIInsightClient(
    env.OPENAI_API_KEY,
    env.INSIGHT_AI_TIMEOUT_MS,
  );
  return openAIClient;
};

export const generateInsight = async (
  userId: string,
  period = new Date().toISOString().slice(0, 7),
): Promise<InsightGenerationResult> => {
  const cached = await findInsight(userId, period);
  if (cached) return { status: 'cached', insight: insightResponse(cached) };

  const metrics = await collectInsightMetrics(userId, period);
  if (metrics.transactionCount === 0) {
    const latest = await findLatestInsight(userId);
    return latest
      ? { status: 'cached', insight: insightResponse(latest) }
      : { status: 'insufficient' };
  }

  const leaseToken = randomUUID();
  const leaseMilliseconds = env.INSIGHT_AI_TIMEOUT_MS + INSIGHT_LEASE_BUFFER_MS;
  const expiresAt = new Date(Date.now() + leaseMilliseconds);
  const claimed = await claimGenerationLease(userId, period, leaseToken, expiresAt);
  if (!claimed) {
    const concurrentResult = await findInsight(userId, period);
    return concurrentResult
      ? { status: 'cached', insight: insightResponse(concurrentResult) }
      : { status: 'busy' };
  }

  try {
    const alreadyGenerated = await findInsight(userId, period);
    if (alreadyGenerated) {
      return { status: 'cached', insight: insightResponse(alreadyGenerated) };
    }

    const generated = await createInsightContent(
      metrics,
      configuredAIClient(),
      env.OPENAI_MODEL,
      env.INSIGHT_AI_TIMEOUT_MS,
    );
    const details = insightDetailsSchema.parse(generated.details);
    const source = insightSourceSchema.parse(generated.source);
    const saved = await prisma.$transaction(async (transaction) => {
      const refreshedLease = await transaction.insightGenerationLock.updateMany({
        where: {
          userId,
          period,
          leaseToken,
          expiresAt: { gt: new Date() },
        },
        data: { expiresAt: new Date(Date.now() + leaseMilliseconds) },
      });
      if (refreshedLease.count !== 1) return null;

      const alreadySaved = await transaction.insight.findFirst({
        where: { userId, period },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      });
      if (alreadySaved) return alreadySaved;

      return transaction.insight.create({
        data: {
          userId,
          period,
          content: generated.content,
          source,
          details,
        },
      });
    });
    if (!saved) {
      const latest = await findInsight(userId, period);
      return latest
        ? { status: 'cached', insight: insightResponse(latest) }
        : { status: 'busy' };
    }
    return { status: 'created', insight: insightResponse(saved) };
  } finally {
    await prisma.insightGenerationLock.deleteMany({
      where: { userId, period, leaseToken },
    });
  }
};
