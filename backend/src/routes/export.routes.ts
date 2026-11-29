import { Router } from 'express';
import { downloadTransactionsCsv } from '../controllers/export.controller.js';
import { authenticate } from '../middleware/auth.middleware.js';
import { setFinancialDataPrivacyHeaders } from '../middleware/financialDataPrivacy.middleware.js';

const router = Router();

router.use(setFinancialDataPrivacyHeaders);
router.use(authenticate);
router.get('/csv', downloadTransactionsCsv);

export default router;
