import type { RequestHandler } from 'express';
import { getMonthlyReport } from '../services/report.service.js';
import { reportMonthParamSchema } from '../validators/report.validator.js';

export const getMonthlyReportData: RequestHandler = async (req, res) => {
  const parsed = reportMonthParamSchema.safeParse(req.params);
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

  res.status(200).json(
    await getMonthlyReport(req.authUser!.userId, parsed.data.month),
  );
};
