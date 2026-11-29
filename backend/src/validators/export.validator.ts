import { z } from 'zod';

const exportDateSchema = z
  .string()
  .trim()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must use YYYY-MM-DD format.')
  .refine((value) => {
    const [year, month, day] = value.split('-').map(Number);
    if (year < 1) return false;
    const date = new Date(0);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCFullYear(year, month - 1, day);
    return (
      date.getUTCFullYear() === year &&
      date.getUTCMonth() === month - 1 &&
      date.getUTCDate() === day
    );
  }, 'Date must be a valid calendar date.')
  .transform((value) => new Date(`${value}T00:00:00.000Z`));

export const exportQuerySchema = z
  .object({
    from: exportDateSchema,
    to: exportDateSchema,
  })
  .strict()
  .refine(({ from, to }) => from <= to, {
    message: 'from must be on or before to.',
    path: ['to'],
  });

export type ExportQuery = z.infer<typeof exportQuerySchema>;
