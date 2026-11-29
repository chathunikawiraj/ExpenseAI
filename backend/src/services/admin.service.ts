import { Prisma } from '@prisma/client';
import prisma from '../config/database';
import { AuthError } from './auth.service';
import {
  drainReceiptStorageCleanupQueue,
  enqueueReceiptStorageCleanup,
} from './receipt-cleanup.service';
import { recordAdminAudit } from './admin-audit.service';

export interface AdminStatsQuery {
  from?: Date;
  to?: Date;
}

const utcDay = (date: Date) => {
  const result = new Date(date);
  result.setUTCHours(0, 0, 0, 0);
  return result;
};

export const getAdminStats = async (query: AdminStatsQuery) => {
  const to = query.to ?? new Date();
  const from = query.from ?? new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);
  const activityFrom = new Date(to.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [
    totalUsers,
    newRegistrations,
    activeUserRows,
    totalReceiptUploads,
    succeededOcrJobs,
    completedOcrJobs,
  ] = await Promise.all([
    prisma.user.count(),
    prisma.user.count({
      where: { createdAt: { gte: from, lte: to } },
    }),
    prisma.refreshToken.findMany({
      where: {
        createdAt: { gte: activityFrom, lte: to },
        revokedAt: null,
        expiresAt: { gt: new Date() },
        user: { status: 'ACTIVE' },
      },
      select: { userId: true },
      distinct: ['userId'],
    }),
    prisma.receipt.count(),
    prisma.receipt.count({ where: { ocrStatus: 'SUCCEEDED' } }),
    prisma.receipt.count({
      where: { ocrStatus: { in: ['SUCCEEDED', 'FAILED'] } },
    }),
  ]);

  return {
    totalUsers,
    newRegistrations,
    activeUsers: activeUserRows.length,
    reportingPeriod: {
      from: utcDay(from).toISOString(),
      to: utcDay(to).toISOString(),
    },
    activityPeriodDays: 30,
    totalReceiptUploads,
    ocrSuccessRate: completedOcrJobs === 0
      ? 0
      : Number(((succeededOcrJobs / completedOcrJobs) * 100).toFixed(2)),
  };
};

export interface AdminUserListQuery {
  search?: string;
  status?: 'ACTIVE' | 'SUSPENDED';
  page: number;
  limit: number;
}

const userAdminSelect = {
  id: true,
  name: true,
  email: true,
  role: true,
  status: true,
  createdAt: true,
} satisfies Prisma.UserSelect;

export const listAdminUsers = async (query: AdminUserListQuery) => {
  const where: Prisma.UserWhereInput = {
    ...(query.status ? { status: query.status } : {}),
    ...(query.search ? {
      OR: [
        { name: { contains: query.search, mode: 'insensitive' as const } },
        { email: { contains: query.search, mode: 'insensitive' as const } },
      ],
    } : {}),
  };
  const [users, total] = await Promise.all([
    prisma.user.findMany({
      where,
      select: userAdminSelect,
      orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
      skip: (query.page - 1) * query.limit,
      take: query.limit,
    }),
    prisma.user.count({ where }),
  ]);

  return {
    data: users,
    meta: {
      total,
      page: query.page,
      limit: query.limit,
      totalPages: Math.ceil(total / query.limit),
    },
  };
};

export const getAdminUser = async (userId: string) =>
  prisma.user.findUnique({
    where: { id: userId },
    select: userAdminSelect,
  });

export const updateAdminUserStatus = async (
  adminId: string,
  targetId: string,
  status: 'ACTIVE' | 'SUSPENDED',
) => {
  if (adminId === targetId) {
    throw new AuthError('Administrators cannot suspend or reactivate their own account through this endpoint.', 409, 'SELF_STATUS_CHANGE');
  }

  return prisma.$transaction(async (transaction) => {
    const target = await transaction.user.findUnique({
      where: { id: targetId },
      select: { id: true, name: true, status: true },
    });
    if (!target) {
      throw new AuthError('User account was not found.', 404, 'USER_NOT_FOUND');
    }

    if (status === 'SUSPENDED') {
      await transaction.refreshToken.updateMany({
        where: { userId: targetId, revokedAt: null },
        data: { revokedAt: new Date() },
      });
    }

    const updated = await transaction.user.update({
      where: { id: targetId },
      data: { status },
      select: userAdminSelect,
    });

    await recordAdminAudit(
      transaction,
      adminId,
      status === 'SUSPENDED' ? 'USER_SUSPEND' : 'USER_REACTIVATE',
      targetId,
      'SUCCESS',
      { status },
    );
    return updated;
  });
};

export const deleteAdminUser = async (adminId: string, targetId: string) => {
  if (adminId === targetId) {
    throw new AuthError('Administrators cannot delete their own account.', 409, 'SELF_DELETE');
  }

  await prisma.$transaction(async (transaction) => {
    const target = await transaction.user.findUnique({
      where: { id: targetId },
      select: { id: true, role: true, status: true },
    });
    if (!target) {
      throw new AuthError('User account was not found.', 404, 'USER_NOT_FOUND');
    }

    if (target.role === 'ADMIN' && target.status === 'ACTIVE') {
      const activeAdminCount = await transaction.user.count({
        where: { role: 'ADMIN', status: 'ACTIVE' },
      });
      if (activeAdminCount <= 1) {
        throw new AuthError('The last active administrator cannot be deleted.', 409, 'LAST_ACTIVE_ADMIN');
      }
    }

    await transaction.refreshToken.updateMany({
      where: { userId: targetId, revokedAt: null },
      data: { revokedAt: new Date() },
    });

    const receipts = await transaction.receipt.findMany({
      where: { userId: targetId },
      select: { id: true, storageProvider: true, storageKey: true, storageFormat: true },
    });
    for (const receipt of receipts) {
      await enqueueReceiptStorageCleanup(transaction, receipt);
    }

    await recordAdminAudit(
      transaction,
      adminId,
      'USER_DELETE',
      targetId,
      'SUCCESS',
      { deletedRole: target.role },
    );
    await transaction.user.delete({ where: { id: targetId } });
  }, {
    isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
  });

  await drainReceiptStorageCleanupQueue().catch((error: unknown) => {
    console.error('[ExpenseAI receipt cleanup] Account deletion cleanup remains queued:', error);
  });
};
