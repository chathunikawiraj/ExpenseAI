import type { RequestHandler } from 'express';
import { AuthError } from '../services/auth.service';
import {
  deleteAdminUser,
  getAdminStats as fetchAdminStats,
  getAdminUser as fetchAdminUser,
  listAdminUsers,
  updateAdminUserStatus,
} from '../services/admin.service';
import {
  createAdminCategory,
  deactivateOrDeleteAdminCategory,
  listAdminCategories,
  updateAdminCategory,
} from '../services/admin-category.service';

export const getAdminStats: RequestHandler = async (req, res) => {
  const stats = await fetchAdminStats({
    from: req.query.from instanceof Date ? req.query.from : undefined,
    to: req.query.to instanceof Date ? req.query.to : undefined,
  });
  res.status(200).json(stats);
};

export const getAdminUsers: RequestHandler = async (req, res) => {
  const page = typeof req.query.page === 'number' ? req.query.page : Number(req.query.page);
  const limit = typeof req.query.limit === 'number' ? req.query.limit : Number(req.query.limit);
  const result = await listAdminUsers({
    search: typeof req.query.search === 'string' ? req.query.search : undefined,
    status: req.query.status as 'ACTIVE' | 'SUSPENDED' | undefined,
    page,
    limit,
  });
  res.status(200).json(result);
};

export const getAdminUser: RequestHandler = async (req, res) => {
  const user = await fetchAdminUser(req.params.id as string);
  if (!user) throw new AuthError('User account was not found.', 404, 'USER_NOT_FOUND');
  res.status(200).json(user);
};

export const patchAdminUserStatus: RequestHandler = async (req, res) => {
  const user = await updateAdminUserStatus(
    req.authUser!.userId,
    req.params.id as string,
    req.body.status,
  );
  res.status(200).json({
    message: `User status updated to ${req.body.status}.`,
    user,
  });
};

export const deleteAdminUserAccount: RequestHandler = async (req, res) => {
  await deleteAdminUser(req.authUser!.userId, req.params.id as string);
  res.status(200).json({ message: 'User account deleted successfully.' });
};

export const getAdminCategories: RequestHandler = async (req, res) => {
  const categories = await listAdminCategories(
    typeof req.query.includeDeactivated === 'boolean'
      ? req.query.includeDeactivated
      : req.query.includeDeactivated === 'true',
  );
  res.status(200).json({ data: categories });
};

export const createAdminDefaultCategory: RequestHandler = async (req, res) => {
  const category = await createAdminCategory(req.authUser!.userId, req.body.name);
  res.status(201).json(category);
};

export const updateAdminDefaultCategory: RequestHandler = async (req, res) => {
  const category = await updateAdminCategory(
    req.authUser!.userId,
    req.params.id as string,
    req.body,
  );
  res.status(200).json(category);
};

export const deleteAdminDefaultCategory: RequestHandler = async (req, res) => {
  const result = await deactivateOrDeleteAdminCategory(
    req.authUser!.userId,
    req.params.id as string,
  );
  res.status(200).json({
    message: result.status === 'DELETED'
      ? 'Default category deleted successfully.'
      : 'Default category deactivated because it is in use.',
    ...result,
  });
};
