import { Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { parsePagination, paginatedResponse } from '../utils/pagination';

export interface AuditInput {
  merchantId: string;
  userId?: string | null;
  action: string;
  resourceType: string;
  resourceId?: string | null;
  details?: Record<string, unknown>;
  ipAddress?: string | null;
  userAgent?: string | null;
}

export async function recordAuditLog(
  input: AuditInput,
  tx?: Prisma.TransactionClient
): Promise<void> {
  const client = tx ?? prisma;
  await client.auditLog.create({
    data: {
      merchantId: input.merchantId,
      userId: input.userId ?? null,
      action: input.action,
      resourceType: input.resourceType,
      resourceId: input.resourceId ?? null,
      details: (input.details ?? undefined) as Prisma.InputJsonValue | undefined,
      ipAddress: input.ipAddress ?? null,
      userAgent: input.userAgent ?? null,
    },
  });
}

export async function listAuditLogs(
  merchantId: string,
  query: { page?: unknown; limit?: unknown; resourceType?: string; action?: string }
) {
  const pagination = parsePagination(query);
  const where: Prisma.AuditLogWhereInput = {
    merchantId,
    ...(query.resourceType ? { resourceType: query.resourceType } : {}),
    ...(query.action ? { action: query.action } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.auditLog.findMany({
      where,
      include: {
        user: {
          select: { id: true, fullName: true, email: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.limit,
    }),
    prisma.auditLog.count({ where }),
  ]);

  return paginatedResponse(items, total, pagination);
}
