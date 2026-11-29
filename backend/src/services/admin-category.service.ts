import { Prisma } from '@prisma/client';
import prisma from '../config/database';
import { AuthError } from './auth.service';
import { recordAdminAudit } from './admin-audit.service';

export const listAdminCategories = async (includeDeactivated = false) =>
  prisma.category.findMany({
    where: {
      userId: null,
      isDefault: true,
      ...(includeDeactivated ? {} : { deactivatedAt: null }),
    },
    select: {
      id: true,
      name: true,
      isDefault: true,
      deactivatedAt: true,
      createdAt: true,
    },
    orderBy: { name: 'asc' },
  });

export const createAdminCategory = async (adminId: string, name: string) => {
  const normalizedName = name.trim();
  return prisma.$transaction(async (transaction) => {
    const existing = await transaction.category.findFirst({
      where: {
        userId: null,
        isDefault: true,
        deactivatedAt: null,
        name: { equals: normalizedName, mode: 'insensitive' },
      },
      select: { id: true },
    });
    if (existing) {
      throw new AuthError('A default category with this name already exists.', 409, 'CATEGORY_ALREADY_EXISTS');
    }

    try {
      const category = await transaction.category.create({
        data: { name: normalizedName, userId: null, isDefault: true },
        select: {
          id: true,
          name: true,
          isDefault: true,
          deactivatedAt: true,
          createdAt: true,
        },
      });
      await recordAdminAudit(
        transaction,
        adminId,
        'CATEGORY_CREATE',
        category.id,
        'SUCCESS',
        { name: normalizedName },
      );
      return category;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AuthError('A default category with this name already exists.', 409, 'CATEGORY_ALREADY_EXISTS');
      }
      throw error;
    }
  });
};

export const updateAdminCategory = async (
  adminId: string,
  categoryId: string,
  input: { name?: string; isActive?: boolean },
) =>
  prisma.$transaction(async (transaction) => {
    const category = await transaction.category.findFirst({
      where: { id: categoryId, userId: null, isDefault: true },
      select: { id: true, name: true, deactivatedAt: true },
    });
    if (!category) {
      throw new AuthError('Default category was not found.', 404, 'CATEGORY_NOT_FOUND');
    }

    const normalizedName = input.name?.trim();
    if (normalizedName) {
      const duplicate = await transaction.category.findFirst({
        where: {
          id: { not: categoryId },
          userId: null,
          isDefault: true,
          deactivatedAt: null,
          name: { equals: normalizedName, mode: 'insensitive' },
        },
        select: { id: true },
      });
      if (duplicate) {
        throw new AuthError('A default category with this name already exists.', 409, 'CATEGORY_ALREADY_EXISTS');
      }
    }

    try {
      const updated = await transaction.category.update({
        where: { id: categoryId },
        data: {
          ...(normalizedName ? { name: normalizedName } : {}),
          ...(input.isActive !== undefined
            ? { deactivatedAt: input.isActive ? null : new Date() }
            : {}),
        },
        select: {
          id: true,
          name: true,
          isDefault: true,
          deactivatedAt: true,
          createdAt: true,
        },
      });

      await recordAdminAudit(
        transaction,
        adminId,
        input.isActive === false ? 'CATEGORY_DEACTIVATE' : 'CATEGORY_UPDATE',
        categoryId,
        'SUCCESS',
        {
          name: updated.name,
          isActive: updated.deactivatedAt === null,
        },
      );
      return updated;
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002') {
        throw new AuthError('A default category with this name already exists.', 409, 'CATEGORY_ALREADY_EXISTS');
      }
      throw error;
    }
  });

export const deactivateOrDeleteAdminCategory = async (
  adminId: string,
  categoryId: string,
) =>
  prisma.$transaction(async (transaction) => {
    const category = await transaction.category.findFirst({
      where: { id: categoryId, userId: null, isDefault: true },
      select: { id: true, name: true, deactivatedAt: true },
    });
    if (!category) {
      throw new AuthError('Default category was not found.', 404, 'CATEGORY_NOT_FOUND');
    }

    const [expenseCount, budgetCount] = await Promise.all([
      transaction.expense.count({ where: { categoryId } }),
      transaction.budget.count({ where: { categoryId } }),
    ]);

    if (expenseCount > 0 || budgetCount > 0) {
      const updated = await transaction.category.update({
        where: { id: categoryId },
        data: { deactivatedAt: new Date() },
        select: { id: true, name: true, deactivatedAt: true, isDefault: true },
      });
      await recordAdminAudit(
        transaction,
        adminId,
        'CATEGORY_DEACTIVATE',
        categoryId,
        'SUCCESS',
        { expenseCount, budgetCount },
      );
      return { status: 'DEACTIVATED', category: updated };
    }

    await recordAdminAudit(
      transaction,
      adminId,
      'CATEGORY_DEACTIVATE',
      categoryId,
      'SUCCESS',
      { physicalDelete: true },
    );
    await transaction.category.delete({ where: { id: categoryId } });
    return { status: 'DELETED', category: null };
  });
