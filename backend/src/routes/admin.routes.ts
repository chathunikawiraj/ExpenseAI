import { Router } from 'express';
import { authenticate, requireRole } from '../middleware/auth.middleware';
import { validateBody, validateParams, validateQuery } from '../middleware/validate.middleware';
import {
  adminCategoryListQuerySchema,
  adminStatsQuerySchema,
  adminUserIdParamSchema,
  adminUserListQuerySchema,
  adminUserStatusSchema,
  createAdminCategorySchema,
  updateAdminCategorySchema,
} from '../validators/admin.validator';
import {
  createAdminDefaultCategory,
  deleteAdminDefaultCategory,
  deleteAdminUserAccount,
  getAdminCategories,
  getAdminStats,
  getAdminUser,
  getAdminUsers,
  patchAdminUserStatus,
  updateAdminDefaultCategory,
} from '../controllers/admin.controller';

const router = Router();

router.use(authenticate, requireRole('ADMIN'));

router.get('/stats', validateQuery(adminStatsQuerySchema), getAdminStats);
router.get('/users', validateQuery(adminUserListQuerySchema), getAdminUsers);
router.get('/users/:id', validateParams(adminUserIdParamSchema), getAdminUser);
router.patch('/users/:id/status',
  validateParams(adminUserIdParamSchema),
  validateBody(adminUserStatusSchema),
  patchAdminUserStatus,
);
router.delete('/users/:id',
  validateParams(adminUserIdParamSchema),
  deleteAdminUserAccount,
);
router.get('/categories', validateQuery(adminCategoryListQuerySchema), getAdminCategories);
router.post('/categories', validateBody(createAdminCategorySchema), createAdminDefaultCategory);
router.put('/categories/:id',
  validateParams(adminUserIdParamSchema),
  validateBody(updateAdminCategorySchema),
  updateAdminDefaultCategory,
);
router.delete('/categories/:id',
  validateParams(adminUserIdParamSchema),
  deleteAdminDefaultCategory,
);

export default router;
