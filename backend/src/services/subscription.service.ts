import { BillingInterval, Prisma, SubscriptionStatus } from '@prisma/client';
import { prisma } from '../config/prisma';
import { ConflictError, NotFoundError } from '../utils/errors';
import { paginatedResponse, parsePagination } from '../utils/pagination';
import { recordAuditLog } from './audit.service';
import { razorpayService } from './razorpay.service';
import { enqueueJob, QUEUE_NAMES } from '../queues/queueManager';

function addBillingPeriod(start: Date, interval: BillingInterval, count: number): Date {
  const next = new Date(start);
  switch (interval) {
    case BillingInterval.DAILY:
      next.setDate(next.getDate() + count);
      break;
    case BillingInterval.WEEKLY:
      next.setDate(next.getDate() + 7 * count);
      break;
    case BillingInterval.MONTHLY:
      next.setMonth(next.getMonth() + count);
      break;
    case BillingInterval.YEARLY:
      next.setFullYear(next.getFullYear() + count);
      break;
  }
  return next;
}

export async function createSubscriptionPlan(
  merchantId: string,
  userId: string,
  input: {
    name: string;
    description?: string;
    amount: number;
    currency: string;
    interval: BillingInterval;
    intervalCount: number;
  }
) {
  const rzpPlan = await razorpayService.createPlan({
    name: input.name,
    amount: input.amount,
    currency: input.currency,
    interval: input.interval.toLowerCase() as 'daily' | 'weekly' | 'monthly' | 'yearly',
    intervalCount: input.intervalCount,
    description: input.description,
  });

  const plan = await prisma.subscriptionPlan.create({
    data: {
      merchantId,
      name: input.name,
      description: input.description ?? null,
      amount: input.amount,
      currency: input.currency,
      interval: input.interval,
      intervalCount: input.intervalCount,
      razorpayPlanId: rzpPlan.id,
    },
  });

  await recordAuditLog({
    merchantId,
    userId,
    action: 'SUBSCRIPTION_PLAN_CREATED',
    resourceType: 'SubscriptionPlan',
    resourceId: plan.id,
    details: { name: plan.name, amount: plan.amount, interval: plan.interval },
  });

  return plan;
}

export async function listSubscriptionPlans(merchantId: string) {
  return prisma.subscriptionPlan.findMany({
    where: { merchantId },
    include: {
      _count: { select: { subscriptions: true } },
    },
    orderBy: { createdAt: 'desc' },
  });
}

export async function createSubscription(
  merchantId: string,
  userId: string,
  input: {
    customerId: string;
    planId: string;
    totalCycles?: number;
  }
) {
  const [customer, plan] = await Promise.all([
    prisma.customer.findFirst({ where: { id: input.customerId, merchantId } }),
    prisma.subscriptionPlan.findFirst({ where: { id: input.planId, merchantId, isActive: true } }),
  ]);

  if (!customer) {
    throw new NotFoundError('Customer not found for this merchant', 'CUSTOMER_NOT_FOUND');
  }
  if (!plan) {
    throw new NotFoundError('Subscription plan not found', 'PLAN_NOT_FOUND');
  }

  const rzpSub = await razorpayService.createSubscription({
    razorpayPlanId: plan.razorpayPlanId || `plan_local_${plan.id.slice(0, 8)}`,
    totalCount: input.totalCycles ?? 12,
    notes: {
      merchantId,
      customerId: customer.id,
      planId: plan.id,
    },
  });

  const now = new Date();
  const periodEnd = addBillingPeriod(now, plan.interval, plan.intervalCount);

  const subscription = await prisma.subscription.create({
    data: {
      merchantId,
      customerId: customer.id,
      planId: plan.id,
      status:
        rzpSub.status === 'active'
          ? SubscriptionStatus.ACTIVE
          : SubscriptionStatus.CREATED,
      razorpaySubscriptionId: rzpSub.id,
      currentPeriodStart: now,
      currentPeriodEnd: periodEnd,
      nextBillingAt: periodEnd,
      totalCycles: input.totalCycles ?? 12,
      paidCycles: 1,
    },
    include: {
      customer: { select: { id: true, name: true, email: true } },
      plan: true,
    },
  });

  await recordAuditLog({
    merchantId,
    userId,
    action: 'SUBSCRIPTION_CREATED',
    resourceType: 'Subscription',
    resourceId: subscription.id,
    details: { planName: plan.name, customerEmail: customer.email },
  });

  await enqueueJob(
    QUEUE_NAMES.SUBSCRIPTION_TASKS,
    'subscription.created',
    {
      merchantId,
      subscriptionId: subscription.id,
    },
    { jobId: `sub-created-${subscription.id}` }
  );

  return subscription;
}

export async function listSubscriptions(
  merchantId: string,
  query: {
    page?: unknown;
    limit?: unknown;
    status?: SubscriptionStatus;
    customerId?: string;
  }
) {
  const pagination = parsePagination(query);
  const where: Prisma.SubscriptionWhereInput = {
    merchantId,
    ...(query.status ? { status: query.status } : {}),
    ...(query.customerId ? { customerId: query.customerId } : {}),
  };

  const [items, total] = await Promise.all([
    prisma.subscription.findMany({
      where,
      include: {
        customer: { select: { id: true, name: true, email: true } },
        plan: true,
      },
      orderBy: { createdAt: 'desc' },
      skip: pagination.skip,
      take: pagination.limit,
    }),
    prisma.subscription.count({ where }),
  ]);

  return paginatedResponse(items, total, pagination);
}

export async function getSubscriptionById(merchantId: string, subscriptionId: string) {
  const sub = await prisma.subscription.findFirst({
    where: { id: subscriptionId, merchantId },
    include: {
      customer: true,
      plan: true,
      payments: { orderBy: { createdAt: 'desc' } },
    },
  });

  if (!sub) {
    throw new NotFoundError('Subscription not found', 'SUBSCRIPTION_NOT_FOUND');
  }

  return sub;
}

export async function cancelSubscription(
  merchantId: string,
  userId: string,
  subscriptionId: string,
  cancelAtPeriodEnd: boolean
) {
  const sub = await prisma.subscription.findFirst({
    where: { id: subscriptionId, merchantId },
  });

  if (!sub) {
    throw new NotFoundError('Subscription not found', 'SUBSCRIPTION_NOT_FOUND');
  }

  if (
    sub.status === SubscriptionStatus.CANCELLED ||
    sub.status === SubscriptionStatus.EXPIRED
  ) {
    throw new ConflictError('Subscription is already cancelled or expired');
  }

  if (sub.razorpaySubscriptionId) {
    await razorpayService.cancelSubscription(sub.razorpaySubscriptionId, cancelAtPeriodEnd);
  }

  const updated = await prisma.subscription.update({
    where: { id: sub.id },
    data: {
      cancelAtPeriodEnd,
      ...(cancelAtPeriodEnd
        ? {}
        : {
            status: SubscriptionStatus.CANCELLED,
            cancelledAt: new Date(),
            nextBillingAt: null,
          }),
    },
    include: {
      customer: { select: { id: true, name: true, email: true } },
      plan: true,
    },
  });

  await recordAuditLog({
    merchantId,
    userId,
    action: 'SUBSCRIPTION_CANCELLED',
    resourceType: 'Subscription',
    resourceId: updated.id,
    details: { cancelAtPeriodEnd },
  });

  return updated;
}

export async function processSubscriptionCycle(subscriptionId: string) {
  const sub = await prisma.subscription.findUnique({
    where: { id: subscriptionId },
    include: { plan: true },
  });
  if (!sub || sub.status !== SubscriptionStatus.ACTIVE) return;

  if (sub.cancelAtPeriodEnd) {
    await prisma.subscription.update({
      where: { id: sub.id },
      data: {
        status: SubscriptionStatus.CANCELLED,
        cancelledAt: new Date(),
        nextBillingAt: null,
      },
    });
    return;
  }

  const nextStart = sub.currentPeriodEnd;
  const nextEnd = addBillingPeriod(nextStart, sub.plan.interval, sub.plan.intervalCount);
  const newPaidCycles = sub.paidCycles + 1;
  const completed = sub.totalCycles !== null && newPaidCycles >= sub.totalCycles;

  await prisma.subscription.update({
    where: { id: sub.id },
    data: {
      paidCycles: newPaidCycles,
      currentPeriodStart: nextStart,
      currentPeriodEnd: nextEnd,
      nextBillingAt: completed ? null : nextEnd,
      status: completed ? SubscriptionStatus.COMPLETED : SubscriptionStatus.ACTIVE,
    },
  });
}
