import { Prisma } from '@prisma/client';
import { insightDetailsSchema } from '../validators/insight.validator.js';
import type { InsightDetails, InsightSource } from '../validators/insight.validator.js';
import {
  requestInsightAICodes,
} from './insight-ai.service.js';
import type {
  InsightAIClient,
  InsightAICodes,
  InsightAIPayload,
} from './insight-ai.service.js';
import {
  expectedCashFlowCode,
  expectedExpenseTrendCode,
} from './insight-metrics.js';
import type { InsightMetrics } from './insight-metrics.js';

const currencyAmount = (currency: string, value: Prisma.Decimal) =>
  `${currency} ${value.toFixed(2)}`;

const summaryObservation = (metrics: InsightMetrics) =>
  `For ${metrics.period}, income was ${currencyAmount(metrics.currency, metrics.income)} and expenses were ${currencyAmount(metrics.currency, metrics.expenses)}.`;

const cashFlowObservation = (metrics: InsightMetrics) => {
  const net = metrics.netBalance.abs();
  if (metrics.netBalance.gt(0)) {
    return `Income exceeded expenses by ${currencyAmount(metrics.currency, net)}.`;
  }
  if (metrics.netBalance.lt(0)) {
    return `Expenses exceeded income by ${currencyAmount(metrics.currency, net)}.`;
  }
  return 'Income and expenses were equal for this period.';
};

const expenseTrendObservation = (metrics: InsightMetrics) => {
  if (metrics.expenses.gt(metrics.previousExpenses)) {
    return `Expenses increased by ${currencyAmount(metrics.currency, metrics.expenseChange)} compared with ${metrics.previousPeriod}.`;
  }
  if (metrics.expenses.lt(metrics.previousExpenses)) {
    return `Expenses decreased by ${currencyAmount(metrics.currency, metrics.expenseChange.abs())} compared with ${metrics.previousPeriod}.`;
  }
  if (metrics.previousExpenses.isZero()) {
    return `No expenses were recorded in ${metrics.previousPeriod}.`;
  }
  return `Expenses were unchanged from ${metrics.previousPeriod}.`;
};

const categoryObservation = (metrics: InsightMetrics, categoryKey: string) => {
  const category = metrics.categories.find(({ key }) => key === categoryKey);
  if (!category) return null;
  const change = category.change;
  return category.previous.isZero()
    ? `${category.name} had ${currencyAmount(metrics.currency, category.current)} in spending; no spending was recorded for it in the previous month.`
    : `${category.name} spending increased by ${currencyAmount(metrics.currency, change)} compared with the previous month.`;
};

const budgetObservation = (metrics: InsightMetrics, budgetKey: string) => {
  const budget = metrics.budgets.find(({ key }) => key === budgetKey);
  if (!budget) return null;
  const scope = budget.categoryName ?? 'Overall';
  return `${scope} budget used ${budget.percentageUsed.toFixed(1)}%; ${currencyAmount(metrics.currency, budget.remaining)} remains.`;
};

const suggestionText = (
  code: InsightAICodes['suggestionCodes'][number],
  metrics: InsightMetrics,
): string | null => {
  switch (code) {
    case 'REVIEW_INCREASED_CATEGORIES':
      return metrics.categories.some((category) => category.change.gt(0))
        ? 'Review the categories with increased spending to understand what changed.'
        : null;
    case 'REVIEW_BUDGET_UTILIZATION':
      return metrics.budgets.length
        ? 'Review budget utilization and adjust category plans if needed.'
        : null;
    case 'KEEP_SAVING':
      return metrics.savings?.savedAmount.gt(0)
        ? 'Continue tracking contributions toward your savings goals.'
        : null;
    case 'TRACK_EXPENSES':
      return 'Continue recording expenses to make future comparisons more useful.';
    case 'MAINTAIN_POSITIVE_CASHFLOW':
      return metrics.netBalance.gt(0)
        ? 'Maintain awareness of the balance between income and expenses.'
        : null;
  }
};

const validateAICodes = (
  codes: InsightAICodes,
  metrics: InsightMetrics,
): boolean => {
  if (codes.cashFlow !== expectedCashFlowCode(metrics)) return false;
  if (codes.expenseTrend !== expectedExpenseTrendCode(metrics)) return false;
  if (codes.increasedCategoryKeys.some((key) =>
    !metrics.categories.some((category) => category.key === key && category.change.gt(0))
  )) return false;
  if (codes.budgetObservationKeys.some((key) =>
    !metrics.budgets.some((budget) => budget.key === key)
  )) return false;
  return true;
};

const renderAICodes = (
  codes: InsightAICodes,
  metrics: InsightMetrics,
): InsightDetails => {
  const positiveTrends: string[] = [];
  if (codes.cashFlow === 'POSITIVE') {
    positiveTrends.push(`Net cash flow was positive at ${currencyAmount(metrics.currency, metrics.netBalance)}.`);
  }
  if (codes.expenseTrend === 'DECREASED') {
    positiveTrends.push(`Expenses were lower than in ${metrics.previousPeriod}.`);
  }
  if (metrics.savings?.savedAmount.gt(0)) {
    positiveTrends.push(`Savings progress is ${metrics.savings.percentage.toFixed(1)}% across tracked goals.`);
  }

  return insightDetailsSchema.parse({
    observations: [
      summaryObservation(metrics),
      cashFlowObservation(metrics),
      expenseTrendObservation(metrics),
    ],
    positiveTrends,
    increasedCategories: codes.increasedCategoryKeys
      .map((key) => categoryObservation(metrics, key))
      .filter((value): value is string => value !== null),
    budgetObservations: codes.budgetObservationKeys
      .map((key) => budgetObservation(metrics, key))
      .filter((value): value is string => value !== null),
    suggestions: codes.suggestionCodes
      .map((code) => suggestionText(code, metrics))
      .filter((value): value is string => value !== null),
  });
};

const renderRuleBasedDetails = (metrics: InsightMetrics): InsightDetails => {
  const positiveTrends: string[] = [];
  if (metrics.netBalance.gt(0)) {
    positiveTrends.push(`Net cash flow was positive at ${currencyAmount(metrics.currency, metrics.netBalance)}.`);
  }
  if (metrics.expenses.lt(metrics.previousExpenses)) {
    positiveTrends.push(`Expenses decreased compared with ${metrics.previousPeriod}.`);
  }
  if (metrics.savings?.savedAmount.gt(0)) {
    positiveTrends.push(`Savings progress is ${metrics.savings.percentage.toFixed(1)}% across tracked goals.`);
  }

  const increasedCategories = metrics.categories
    .filter((category) => category.change.gt(0))
    .slice(0, 3)
    .map((category) => categoryObservation(metrics, category.key))
    .filter((value): value is string => value !== null);
  const budgetObservations = metrics.budgets
    .filter((budget) => budget.percentageUsed.gte(80))
    .slice(0, 3)
    .map((budget) => budgetObservation(metrics, budget.key))
    .filter((value): value is string => value !== null);
  const suggestions: string[] = [];
  if (increasedCategories.length) {
    suggestions.push('Review the categories with increased spending to understand what changed.');
  }
  if (budgetObservations.length) {
    suggestions.push('Review budget utilization and adjust category plans if needed.');
  }
  if (metrics.savings?.savedAmount.gt(0)) {
    suggestions.push('Continue tracking contributions toward your savings goals.');
  }
  if (!suggestions.length) {
    suggestions.push('Continue recording transactions to make future comparisons more useful.');
  }

  return insightDetailsSchema.parse({
    observations: [
      summaryObservation(metrics),
      cashFlowObservation(metrics),
      expenseTrendObservation(metrics),
    ],
    positiveTrends,
    increasedCategories,
    budgetObservations,
    suggestions,
  });
};

export const buildInsightAIPayload = (metrics: InsightMetrics): InsightAIPayload => ({
  period: metrics.period,
  currency: metrics.currency,
  incomeAmount: metrics.income.toFixed(2),
  expenseAmount: metrics.expenses.toFixed(2),
  previousMonthExpenseAmount: metrics.previousExpenses.toFixed(2),
  categoryChanges: metrics.categories.map((category) => ({
    key: category.key,
    currentAmount: category.current.toFixed(2),
    previousAmount: category.previous.toFixed(2),
    changeAmount: category.change.toFixed(2),
  })),
  budgetUtilization: metrics.budgets.map((budget) => ({
    key: budget.key,
    budgetAmount: budget.budgetAmount.toFixed(2),
    spentAmount: budget.spent.toFixed(2),
    remainingAmount: budget.remaining.toFixed(2),
    percentageUsed: budget.percentageUsed.toFixed(2),
  })),
  savingsProgress: metrics.savings
    ? {
        targetAmount: metrics.savings.targetAmount.toFixed(2),
        savedAmount: metrics.savings.savedAmount.toFixed(2),
        remainingAmount: metrics.savings.remainingAmount.toFixed(2),
        percentage: metrics.savings.percentage.toFixed(2),
      }
    : null,
});

export const createInsightContent = async (
  metrics: InsightMetrics,
  aiClient?: InsightAIClient,
  model = 'gpt-4o-mini',
  timeoutMs = 15_000,
): Promise<{ source: 'AI' | 'RULE'; details: InsightDetails; content: string }> => {
  let codes: InsightAICodes | null = null;
  if (aiClient) {
    let timeout: ReturnType<typeof setTimeout> | undefined;
    try {
      const timedOut = new Promise<null>((resolve) => {
        timeout = setTimeout(() => resolve(null), timeoutMs);
      });
      codes = await Promise.race([
        requestInsightAICodes(aiClient, model, buildInsightAIPayload(metrics)),
        timedOut,
      ]);
    } catch {
      codes = null;
    } finally {
      if (timeout) clearTimeout(timeout);
    }
  }

  const source = codes && validateAICodes(codes, metrics) ? 'AI' : 'RULE';
  const details = source === 'AI' && codes
    ? renderAICodes(codes, metrics)
    : renderRuleBasedDetails(metrics);
  const content = [
    ...details.observations,
    ...details.positiveTrends,
    ...details.increasedCategories,
    ...details.budgetObservations,
    ...details.suggestions,
  ].join(' ');

  return { source, details, content };
};
