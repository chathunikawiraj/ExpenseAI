import type { Prisma } from '@prisma/client';
import prisma from '../config/database';

export type AdminAuditAction =
  | 'USER_SUSPEND'
  | 'USER_REACTIVATE'
  | 'USER_DELETE'
  | 'CATEGORY_CREATE'
  | 'CATEGORY_UPDATE'
  | 'CATEGORY_DEACTIVATE';

type AuditClient = Prisma.TransactionClient;

export const recordAdminAudit = async (
  client: AuditClient,
  adminId: string,
  action: AdminAuditAction,
  targetId: string | null,
  result: 'SUCCESS' | 'FAILED',
  metadata: Record<string, string | number | boolean | null> = {},
) => {
  await client.adminAuditLog.create({
    data: {
      adminId,
      action,
      targetId,
      result,
      metadata,
    },
  });
};
