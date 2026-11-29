import { z } from 'zod';

export const adminUserIdParamSchema = z.object({
  id: z.string().uuid(),
}).strict();

export const adminUserListQuerySchema = z.object({
  search: z.string().trim().min(1).max(100).optional(),
  status: z.enum(['ACTIVE', 'SUSPENDED']).optional(),
  page: z.coerce.number().int().min(1).max(100_000).default(1),
  limit: z.coerce.number().int().min(1).max(100).default(20),
}).strict();

export const adminUserStatusSchema = z.object({
  status: z.enum(['ACTIVE', 'SUSPENDED']),
}).strict();

export const adminCategoryNameSchema = z.string()
  .trim()
  .min(2)
  .max(80)
  .regex(/^[\p{L}\p{N}][\p{L}\p{N} &/'-]*$/u, 'Category name contains unsupported characters.');

export const createAdminCategorySchema = z.object({
  name: adminCategoryNameSchema,
}).strict();

export const updateAdminCategorySchema = z.object({
  name: adminCategoryNameSchema.optional(),
  isActive: z.boolean().optional(),
}).strict().refine(
  (value) => value.name !== undefined || value.isActive !== undefined,
  'Provide a name or isActive.',
);

export const adminCategoryListQuerySchema = z.object({
  includeDeactivated: z.enum(['true', 'false']).optional().transform((value) => value === 'true'),
}).strict();

const adminDateSchema = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const date = new Date(`${value}T00:00:00.000Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}).transform((value) => new Date(`${value}T00:00:00.000Z`));

export const adminStatsQuerySchema = z.object({
  from: adminDateSchema.optional(),
  to: adminDateSchema.optional(),
}).strict().refine(({ from, to }) => !from || !to || from <= to, {
  message: 'from must be on or before to.',
  path: ['to'],
});
