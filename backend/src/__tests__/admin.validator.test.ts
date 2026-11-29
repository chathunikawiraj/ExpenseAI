import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  adminCategoryListQuerySchema,
  adminStatsQuerySchema,
  adminUserIdParamSchema,
  adminUserListQuerySchema,
  adminUserStatusSchema,
  createAdminCategorySchema,
  updateAdminCategorySchema,
} from '../validators/admin.validator';
import { registerSchema, updateProfileSchema } from '../validators/auth.validator';

test('admin user and stats validators reject malformed ownership inputs', () => {
  assert.equal(adminUserIdParamSchema.safeParse({ id: 'not-a-uuid' }).success, false);
  assert.equal(adminUserIdParamSchema.safeParse({ id: '4a0f4ba2-f55d-47da-99ba-65e6a3c7942d' }).success, true);
  assert.equal(adminUserStatusSchema.safeParse({ status: 'BLOCKED' }).success, false);
  assert.equal(adminUserStatusSchema.safeParse({ status: 'ACTIVE' }).success, true);

  assert.equal(adminUserListQuerySchema.safeParse({ page: 0 }).success, false);
  assert.equal(adminUserListQuerySchema.safeParse({ limit: 101 }).success, false);
  assert.equal(adminUserListQuerySchema.safeParse({ search: '  sam  ', status: 'SUSPENDED', page: 2, limit: 20 }).success, true);

  assert.equal(adminStatsQuerySchema.safeParse({ from: '2026-11-30', to: '2026-11-01' }).success, false);
  assert.equal(adminStatsQuerySchema.safeParse({ from: '2026-11-01', to: '2026-11-30' }).success, true);
  assert.equal(adminStatsQuerySchema.safeParse({ from: '2026-02-30' }).success, false);
});

test('admin category validators enforce names and safe updates', () => {
  assert.equal(createAdminCategorySchema.safeParse({ name: '  ' }).success, false);
  assert.equal(createAdminCategorySchema.safeParse({ name: 'Subscriptions & SaaS' }).success, true);
  assert.equal(createAdminCategorySchema.safeParse({ name: 'x'.repeat(81) }).success, false);
  assert.equal(updateAdminCategorySchema.safeParse({}).success, false);
  assert.equal(updateAdminCategorySchema.safeParse({ isActive: false }).success, true);
  assert.equal(updateAdminCategorySchema.safeParse({ name: 'Education', isActive: true }).success, true);
  assert.equal(adminCategoryListQuerySchema.safeParse({ includeDeactivated: 'true' }).success, true);
});

test('registration and profile schemas reject role assignment and unknown fields', () => {
  assert.equal(registerSchema.safeParse({
    name: 'Regular User',
    email: 'user@example.test',
    password: 'Password123',
    role: 'ADMIN',
  }).success, false);
  assert.equal(updateProfileSchema.safeParse({ name: 'Updated Name', role: 'ADMIN' }).success, false);
  assert.equal(updateProfileSchema.safeParse({ status: 'SUSPENDED' }).success, false);
  assert.equal(updateProfileSchema.safeParse({ name: 'Updated Name' }).success, true);
});
