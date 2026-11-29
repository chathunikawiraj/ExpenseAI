import type { RequestHandler } from 'express';
import { generateInsight, listInsights } from '../services/insights.service';
import { INSIGHT_DISCLAIMER } from '../services/insights.service';
import { generateInsightBodySchema } from '../validators/insight.validator';

export const getInsights: RequestHandler = async (req, res) => {
  res.setHeader('X-Insight-Disclaimer', INSIGHT_DISCLAIMER);
  res.status(200).json(await listInsights(req.authUser!.userId));
};

export const generateInsights: RequestHandler = async (req, res) => {
  const parsed = generateInsightBodySchema.safeParse(req.body ?? {});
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

  const result = await generateInsight(req.authUser!.userId, parsed.data.period);
  if (result.status === 'insufficient') {
    res.status(422).json({
      error: 'There is not enough financial activity to generate an insight yet.',
      code: 'INSUFFICIENT_FINANCIAL_DATA',
      disclaimer: INSIGHT_DISCLAIMER,
    });
    return;
  }
  if (result.status === 'busy') {
    res.status(409).json({
      error: 'Insight generation is already in progress for this period.',
      code: 'INSIGHT_GENERATION_IN_PROGRESS',
      disclaimer: INSIGHT_DISCLAIMER,
    });
    return;
  }

  res.status(result.status === 'created' ? 201 : 200).json({
    insight: result.insight,
    disclaimer: INSIGHT_DISCLAIMER,
  });
};
