import { z } from 'zod';
import { monthStringSchema } from './budget.validator.js';

export const generateInsightBodySchema = z.object({
  period: monthStringSchema.optional(),
}).strict();

export const insightDetailsSchema = z.object({
  observations: z.array(z.string().trim().min(1).max(400)).max(6),
  positiveTrends: z.array(z.string().trim().min(1).max(400)).max(6),
  increasedCategories: z.array(z.string().trim().min(1).max(400)).max(6),
  budgetObservations: z.array(z.string().trim().min(1).max(400)).max(6),
  suggestions: z.array(z.string().trim().min(1).max(400)).max(6),
}).strict();

export const insightSourceSchema = z.enum(['AI', 'RULE']);

export type InsightDetails = z.infer<typeof insightDetailsSchema>;
export type InsightSource = z.infer<typeof insightSourceSchema>;
