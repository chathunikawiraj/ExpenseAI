import type { RequestHandler } from 'express';
import { getTransactionsCsv } from '../services/export.service.js';
import { exportQuerySchema } from '../validators/export.validator.js';

export const downloadTransactionsCsv: RequestHandler = async (req, res) => {
  const parsed = exportQuerySchema.safeParse(req.query);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Validation failed.',
      details: parsed.error.issues.map((issue) => ({
        field: issue.path.join('.'),
        message: issue.message,
      })),
    });
    return;
  }

  const csv = await getTransactionsCsv(req.authUser!.userId, parsed.data);
  const from = parsed.data.from.toISOString().slice(0, 10);
  const to = parsed.data.to.toISOString().slice(0, 10);

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="expenseai-transactions_${from}_to_${to}.csv"`,
  );
  res.status(200).send(csv);
};
