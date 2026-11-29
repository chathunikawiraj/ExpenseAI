import { Router } from 'express';
import { getMonthlyReportData } from '../controllers/report.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { setFinancialDataPrivacyHeaders } from '../middleware/financialDataPrivacy.middleware.js';

const router = Router();

router.use(setFinancialDataPrivacyHeaders);
router.use(authenticate);
router.get('/:month', getMonthlyReportData);

export default router;
