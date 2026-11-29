import { z } from 'zod';
import { monthStringSchema } from './budget.validator.js';

export const reportMonthParamSchema = z.object({
  month: monthStringSchema,
}).strict();

export type ReportMonth = z.infer<typeof reportMonthParamSchema>['month'];
