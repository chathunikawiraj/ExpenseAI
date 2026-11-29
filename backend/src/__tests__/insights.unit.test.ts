import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Prisma } from '@prisma/client';
import {
  createInsightAIRequest,
  requestInsightAICodes,
} from '../services/insight-ai.service.js';
import type {
  InsightAIClient,
  InsightChatRequest,
} from '../services/insight-ai.service.js';
import {
  buildInsightAIPayload,
  createInsightContent,
} from '../services/insight-generator.js';
import type { InsightMetrics } from '../services/insight-metrics.js';
import {
  expectedCashFlowCode,
  expectedExpenseTrendCode,
  getPeriodBounds,
  percentChange,
} from '../services/insight-metrics.js';
import { generateInsightBodySchema } from '../validators/insight.validator.js';
import { setFinancialDataPrivacyHeaders } from '../middleware/financialDataPrivacy.middleware.js';
import type { NextFunction, Request, Response } from 'express';

const decimal = (amount: string) => new Prisma.Decimal(amount);

const sampleMetrics = (): InsightMetrics => ({
  period: '2026-11',
  previousPeriod: '2026-10',
  currency: 'LKR',
  income: decimal('1000.10'),
  expenses: decimal('100.20'),
  netBalance: decimal('899.90'),
  previousExpenses: decimal('200.00'),
  expenseChange: decimal('-99.80'),
  expensePercentageChange: decimal('-49.9'),
  categories: [{
    key: 'category_1',
    name: 'PRIVATE_CATEGORY_NAME_SENTINEL',
    current: decimal('60.20'),
    previous: decimal('20.00'),
    change: decimal('40.20'),
    percentageChange: decimal('201'),
  }],
  budgets: [{
    key: 'budget_1',
    categoryName: 'PRIVATE_BUDGET_NAME_SENTINEL',
    budgetAmount: decimal('150.00'),
    spent: decimal('100.20'),
    remaining: decimal('49.80'),
    percentageUsed: decimal('66.8'),
  }],
  savings: {
    targetAmount: decimal('500'),
    savedAmount: decimal('100'),
    remainingAmount: decimal('400'),
    percentage: decimal('20'),
  },
  transactionCount: 3,
});

const mockAI = (generate: InsightAIClient['generate']): InsightAIClient => ({ generate });

const validAIResponse = JSON.stringify({
  cashFlow: 'POSITIVE',
  expenseTrend: 'DECREASED',
  increasedCategoryKeys: ['category_1'],
  budgetObservationKeys: ['budget_1'],
  suggestionCodes: ['KEEP_SAVING'],
});

test('period validation and boundaries handle calendar edges', () => {
  assert.equal(generateInsightBodySchema.safeParse({ period: '2026-11' }).success, true);
  assert.equal(generateInsightBodySchema.safeParse({ period: '2026-13' }).success, false);
  assert.equal(generateInsightBodySchema.safeParse({ period: '2026-2' }).success, false);
  assert.equal(generateInsightBodySchema.safeParse({ period: '2026-11', userId: 'other' }).success, false);

  const january = getPeriodBounds('2026-01');
  assert.equal(january.start.toISOString(), '2026-01-01T00:00:00.000Z');
  assert.equal(january.end.toISOString(), '2026-02-01T00:00:00.000Z');
  assert.equal(january.previousPeriod, '2025-12');
  const leapFebruary = getPeriodBounds('2024-02');
  assert.equal(leapFebruary.end.toISOString(), '2024-03-01T00:00:00.000Z');
});

test('financial changes use Decimal math and distinguish a zero baseline', () => {
  assert.equal(percentChange(decimal('5.25'), decimal('0')), null);
  assert.equal(percentChange(decimal('110.10'), decimal('100.00'))?.toFixed(2), '10.10');
  assert.equal(expectedCashFlowCode(sampleMetrics()), 'POSITIVE');
  assert.equal(expectedExpenseTrendCode(sampleMetrics()), 'DECREASED');

  const zeroBaseline = sampleMetrics();
  zeroBaseline.previousExpenses = decimal('0');
  assert.equal(expectedExpenseTrendCode(zeroBaseline), 'INCREASED');
});

test('outgoing OpenAI request includes only explicit aggregated statistics', () => {
  const metrics = sampleMetrics();
  const payload = buildInsightAIPayload(metrics);
  const request = createInsightAIRequest('gpt-4o-mini', payload);
  const serializedPayload = request.messages.find(({ role }) => role === 'user')?.content;

  assert.ok(serializedPayload);
  assert.equal(serializedPayload.includes('PRIVATE_CATEGORY_NAME_SENTINEL'), false);
  assert.equal(serializedPayload.includes('PRIVATE_BUDGET_NAME_SENTINEL'), false);
  assert.equal(serializedPayload.includes('userId'), false);
  assert.equal(serializedPayload.includes('email'), false);
  assert.equal(serializedPayload.includes('description'), false);
  assert.deepEqual(Object.keys(payload).sort(), [
    'budgetUtilization',
    'categoryChanges',
    'currency',
    'expenseAmount',
    'incomeAmount',
    'period',
    'previousMonthExpenseAmount',
    'savingsProgress',
  ]);
});

test('valid AI codes are validated and rendered with backend-calculated values', async () => {
  const result = await createInsightContent(
    sampleMetrics(),
    mockAI(async (_request: InsightChatRequest) => validAIResponse),
  );
  assert.equal(result.source, 'AI');
  assert.match(result.content, /LKR 1000\.10/);
  assert.match(result.content, /PRIVATE_CATEGORY_NAME_SENTINEL/);
  assert.ok(result.details.suggestions.length > 0);
});

test('malformed, unavailable, and timed-out AI responses use deterministic fallback', async () => {
  const invalid = await createInsightContent(
    sampleMetrics(),
    mockAI(async () => '{"cashFlow":"invented"}'),
  );
  const unavailable = await createInsightContent(
    sampleMetrics(),
    mockAI(async () => { throw new Error('provider unavailable'); }),
  );
  const timedOut = await createInsightContent(
    sampleMetrics(),
    mockAI(async () => new Promise<string>(() => undefined)),
    'gpt-4o-mini',
    5,
  );

  assert.equal(invalid.source, 'RULE');
  assert.equal(unavailable.source, 'RULE');
  assert.equal(timedOut.source, 'RULE');
  assert.match(invalid.content, /LKR 1000\.10/);
});

test('AI code parser rejects unexpected personal or free-text fields', async () => {
  const client = mockAI(async () => JSON.stringify({
    cashFlow: 'POSITIVE',
    expenseTrend: 'DECREASED',
    increasedCategoryKeys: [],
    budgetObservationKeys: [],
    suggestionCodes: [],
    description: 'untrusted text',
  }));
  assert.equal(await requestInsightAICodes(client, 'gpt-4o-mini', buildInsightAIPayload(sampleMetrics())), null);
});

test('financial data routes set private no-store cache headers', () => {
  const headers = new Map<string, string>();
  let nextCalled = false;
  const response = {
    setHeader: (name: string, value: string | number | readonly string[]) =>
      headers.set(name, String(value)),
  } as unknown as Response;

  setFinancialDataPrivacyHeaders(
    {} as Request,
    response,
    (() => { nextCalled = true; }) as NextFunction,
  );

  assert.equal(nextCalled, true);
  assert.equal(headers.get('Cache-Control'), 'private, no-store, max-age=0');
  assert.equal(headers.get('Pragma'), 'no-cache');
  assert.equal(headers.get('Expires'), '0');
});

test('strict AI payload rejects names, IDs, descriptions, and receipt fields', () => {
  const payload = buildInsightAIPayload(sampleMetrics()) as unknown as Record<string, unknown>;
  payload.email = 'private@example.test';
  payload.userId = 'private-user-id';
  payload.description = 'private transaction description';
  payload.receiptText = 'private OCR text';

  assert.throws(
    () => createInsightAIRequest(
      'gpt-4o-mini',
      payload as unknown as Parameters<typeof createInsightAIRequest>[1],
    ),
  );
});
