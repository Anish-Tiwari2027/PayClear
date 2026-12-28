import { PaymentStatus, Prisma } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ConflictError, NotFoundError } from '../utils/errors';
import { paginatedResponse, parsePagination } from '../utils/pagination';
import { recordAuditLog } from './audit.service';

export async function listCustomers(
  merchantId: string,
  query: { page?: unknown; limit?: unknown; search?: string }
) {
  const pagination = parsePagination(query);
  const search = query.search?.trim();

  const where: Prisma.CustomerWhereInput = {
    merchantId,
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { email: { contains: search, mode: 'insensitive' } },
            { company: { contains: search, mode: 'insensitive' } },
          ],
        }
      : {}),
  };

  const [customers, total] = await Promise.all([
    prisma.customer.findMany({
      where,
      include: {
        _count: { select: { payments: true, subscriptions: true } },
        payments: {
          where: { status: { in: [PaymentStatus.CAPTURED, PaymentStatus.PARTIALLY_REFUNDED, PaymentStatus.REFUNDED] } },
          select: { amount: true, refundedAmount: true },
        },
      },
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.limit,
    }),
    prisma.customer.count({ where }),
  ]);

  const enriched = customers.map(({ payments, _count, ...rest }) => {
    const totalSpent = payments.reduce((sum, p) => sum + p.amount, 0);
    return {
      ...rest,
      paymentCount: _count.payments,
      subscriptionCount: _count.subscriptions,
      totalSpent,
    };
  });

  return paginatedResponse(enriched, total, pagination);
}

export async function getCustomerById(merchantId: string, customerId: string) {
  const customer = await prisma.customer.findFirst({
    where: { id: customerId, merchantId },
    include: {
      payments: {
        orderBy: { createdAt: 'desc' },
        take: 50,
      },
      subscriptions: {
        include: { plan: true },
        orderBy: { createdAt: 'desc' },
      },
    },
  });

  if (!customer) {
    throw new NotFoundError('Customer not found', 'CUSTOMER_NOT_FOUND');
  }

  return customer;
}

export async function createCustomer(
  merchantId: string,
  userId: string,
  input: {
    name: string;
    email: string;
    phone?: string | null;
    company?: string | null;
    metadata?: Record<string, unknown>;
  }
) {
  const existing = await prisma.customer.findUnique({
    where: { merchantId_email: { merchantId, email: input.email } },
  });

  if (existing) {
    throw new ConflictError(
      'A customer with this email already exists for your merchant account',
      'CUSTOMER_EXISTS'
    );
  }

  const customer = await prisma.customer.create({
    data: {
      merchantId,
      name: input.name,
      email: input.email,
      phone: input.phone ?? null,
      company: input.company ?? null,
      metadata: (input.metadata ?? undefined) as Prisma.InputJsonValue | undefined,
    },
  });

  await recordAuditLog({
    merchantId,
    userId,
    action: 'CUSTOMER_CREATED',
    resourceType: 'Customer',
    resourceId: customer.id,
    details: { email: customer.email, name: customer.name },
  });

  return customer;
}

export async function updateCustomer(
  merchantId: string,
  userId: string,
  customerId: string,
  input: {
    name?: string;
    email?: string;
    phone?: string | null;
    company?: string | null;
    metadata?: Record<string, unknown>;
  }
) {
  const existing = await prisma.customer.findFirst({
    where: { id: customerId, merchantId },
  });

  if (!existing) {
    throw new NotFoundError('Customer not found', 'CUSTOMER_NOT_FOUND');
  }

  if (input.email && input.email !== existing.email) {
    const emailConflict = await prisma.customer.findUnique({
      where: { merchantId_email: { merchantId, email: input.email } },
    });
    if (emailConflict) {
      throw new ConflictError(
        'Another customer with this email already exists',
        'CUSTOMER_EMAIL_EXISTS'
      );
    }
  }

  const updated = await prisma.customer.update({
    where: { id: existing.id },
    data: {
      ...(input.name !== undefined ? { name: input.name } : {}),
      ...(input.email !== undefined ? { email: input.email } : {}),
      ...(input.phone !== undefined ? { phone: input.phone } : {}),
      ...(input.company !== undefined ? { company: input.company } : {}),
      ...(input.metadata !== undefined
        ? { metadata: input.metadata as Prisma.InputJsonValue }
        : {}),
    },
  });

  await recordAuditLog({
    merchantId,
    userId,
    action: 'CUSTOMER_UPDATED',
    resourceType: 'Customer',
    resourceId: updated.id,
    details: input,
  });

  return updated;
}
