import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { authenticate } from '../middleware/auth.middleware';
import { generateInsights, getInsights } from '../controllers/insights.controller';
import { setFinancialDataPrivacyHeaders } from '../middleware/financialDataPrivacy.middleware';

const router = Router();
const insightGenerationRateLimit = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: (request) => request.authUser?.userId ?? request.ip ?? 'unknown',
  message: {
    error: 'Too many insight generation requests. Please try again later.',
    code: 'INSIGHT_GENERATION_RATE_LIMITED',
  },
});

router.use(setFinancialDataPrivacyHeaders);
router.use(authenticate);
router.get('/', getInsights);
router.post('/generate', insightGenerationRateLimit, generateInsights);

export default router;
