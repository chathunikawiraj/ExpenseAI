import OpenAI from 'openai';
import { z } from 'zod';

const cashFlowCodes = ['POSITIVE', 'NEGATIVE', 'BREAK_EVEN'] as const;
const expenseTrendCodes = [
  'INCREASED',
  'DECREASED',
  'UNCHANGED',
  'NO_PREVIOUS_SPENDING',
] as const;
const suggestionCodes = [
  'REVIEW_INCREASED_CATEGORIES',
  'REVIEW_BUDGET_UTILIZATION',
  'KEEP_SAVING',
  'TRACK_EXPENSES',
  'MAINTAIN_POSITIVE_CASHFLOW',
] as const;

export const insightAICodesSchema = z.object({
  cashFlow: z.enum(cashFlowCodes),
  expenseTrend: z.enum(expenseTrendCodes),
  increasedCategoryKeys: z.array(z.string().regex(/^category_\d+$/)).max(4),
  budgetObservationKeys: z.array(z.string().regex(/^budget_\d+$/)).max(4),
  suggestionCodes: z.array(z.enum(suggestionCodes)).max(4),
}).strict().superRefine((value, context) => {
  for (const [field, values] of [
    ['increasedCategoryKeys', value.increasedCategoryKeys],
    ['budgetObservationKeys', value.budgetObservationKeys],
    ['suggestionCodes', value.suggestionCodes],
  ] as const) {
    if (new Set(values).size !== values.length) {
      context.addIssue({
        code: 'custom',
        path: [field],
        message: 'Duplicate values are not allowed.',
      });
    }
  }
});

export type InsightAICodes = z.infer<typeof insightAICodesSchema>;

export interface InsightAIPayload {
  period: string;
  currency: string;
  incomeAmount: string;
  expenseAmount: string;
  previousMonthExpenseAmount: string;
  categoryChanges: Array<{
    key: string;
    currentAmount: string;
    previousAmount: string;
    changeAmount: string;
  }>;
  budgetUtilization: Array<{
    key: string;
    budgetAmount: string;
    spentAmount: string;
    remainingAmount: string;
    percentageUsed: string;
  }>;
  savingsProgress: {
    targetAmount: string;
    savedAmount: string;
    remainingAmount: string;
    percentage: string;
  } | null;
}

const insightAIPayloadSchema = z.object({
  period: z.string().regex(/^\d{4}-\d{2}$/),
  currency: z.string().regex(/^[A-Z]{3}$/),
  incomeAmount: z.string(),
  expenseAmount: z.string(),
  previousMonthExpenseAmount: z.string(),
  categoryChanges: z.array(z.object({
    key: z.string().regex(/^category_\d+$/),
    currentAmount: z.string(),
    previousAmount: z.string(),
    changeAmount: z.string(),
  }).strict()).max(10),
  budgetUtilization: z.array(z.object({
    key: z.string().regex(/^budget_\d+$/),
    budgetAmount: z.string(),
    spentAmount: z.string(),
    remainingAmount: z.string(),
    percentageUsed: z.string(),
  }).strict()).max(10),
  savingsProgress: z.object({
    targetAmount: z.string(),
    savedAmount: z.string(),
    remainingAmount: z.string(),
    percentage: z.string(),
  }).strict().nullable(),
}).strict();

export interface InsightChatRequest {
  model: string;
  temperature: number;
  max_completion_tokens: number;
  response_format: {
    type: 'json_schema';
    json_schema: {
      name: string;
      strict: true;
      schema: Record<string, unknown>;
    };
  };
  messages: Array<{
    role: 'system' | 'user';
    content: string;
  }>;
}

export interface InsightAIClient {
  generate(request: InsightChatRequest): Promise<string | null>;
}

export const createInsightAIRequest = (
  model: string,
  payload: InsightAIPayload,
): InsightChatRequest => {
  const validatedPayload = insightAIPayloadSchema.parse(payload);
  return {
    model,
    temperature: 0,
    max_completion_tokens: 300,
    response_format: {
      type: 'json_schema',
      json_schema: {
        name: 'expenseai_financial_insight_codes',
        strict: true,
        schema: {
        type: 'object',
        additionalProperties: false,
        properties: {
          cashFlow: { type: 'string', enum: [...cashFlowCodes] },
          expenseTrend: { type: 'string', enum: [...expenseTrendCodes] },
          increasedCategoryKeys: {
            type: 'array',
            maxItems: 4,
            items: { type: 'string', pattern: '^category_[0-9]+$' },
          },
          budgetObservationKeys: {
            type: 'array',
            maxItems: 4,
            items: { type: 'string', pattern: '^budget_[0-9]+$' },
          },
          suggestionCodes: {
            type: 'array',
            maxItems: 4,
            items: { type: 'string', enum: [...suggestionCodes] },
          },
        },
        required: [
          'cashFlow',
          'expenseTrend',
          'increasedCategoryKeys',
          'budgetObservationKeys',
          'suggestionCodes',
        ],
        },
      },
    },
    messages: [
      {
        role: 'system',
        content: [
          'Interpret only the anonymous, aggregated financial statistics supplied by the user message.',
          'Do not calculate, invent, infer, or return any amounts, percentages, names, descriptions, identifiers, or prose.',
          'Return only the required JSON codes. Use category and budget keys exactly as supplied.',
          'Select codes only when directly supported by the supplied values. Suggestions are informational, not professional financial advice.',
        ].join(' '),
      },
      {
        role: 'user',
        content: JSON.stringify(validatedPayload),
      },
    ],
  };
};

export const requestInsightAICodes = async (
  client: InsightAIClient,
  model: string,
  payload: InsightAIPayload,
): Promise<InsightAICodes | null> => {
  const response = await client.generate(createInsightAIRequest(model, payload));
  if (!response) return null;

  try {
    const parsed: unknown = JSON.parse(response);
    const validated = insightAICodesSchema.safeParse(parsed);
    return validated.success ? validated.data : null;
  } catch {
    return null;
  }
};

export const createOpenAIInsightClient = (
  apiKey: string,
  timeoutMs: number,
): InsightAIClient => {
  const client = new OpenAI({
    apiKey,
    timeout: timeoutMs,
    maxRetries: 0,
  });

  return {
    generate: async (request) => {
      const response = await client.chat.completions.create(request);
      return response.choices[0]?.message.content ?? null;
    },
  };
};
