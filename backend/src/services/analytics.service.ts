import { PaymentStatus, RefundStatus, SubscriptionStatus } from '@prisma/client';
import { prisma } from '../config/prisma';

const CAPTURED_STATUSES: PaymentStatus[] = [
  PaymentStatus.CAPTURED,
  PaymentStatus.PARTIALLY_REFUNDED,
  PaymentStatus.REFUNDED,
];

function formatDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export async function getDashboardOverview(merchantId: string, days = 30) {
  const safeDays = Math.min(365, Math.max(7, days));
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (safeDays - 1));

  const [
    payments,
    refunds,
    totalCustomers,
    activeSubscriptions,
    recentTransactions,
  ] = await Promise.all([
    prisma.payment.findMany({
      where: { merchantId },
      select: {
        id: true,
        amount: true,
        refundedAmount: true,
        currency: true,
        status: true,
        method: true,
        createdAt: true,
        capturedAt: true,
      },
    }),
    prisma.refund.findMany({
      where: { merchantId, status: RefundStatus.PROCESSED },
      select: {
        amount: true,
        createdAt: true,
      },
    }),
    prisma.customer.count({ where: { merchantId } }),
    prisma.subscription.count({
      where: { merchantId, status: SubscriptionStatus.ACTIVE },
    }),
    prisma.payment.findMany({
      where: { merchantId },
      include: {
        customer: { select: { id: true, name: true, email: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 8,
    }),
  ]);

  let grossRevenue = 0;
  let successfulPayments = 0;
  let failedPayments = 0;
  let pendingPayments = 0;

  const statusMap = new Map<string, { count: number; amount: number }>();
  const methodMap = new Map<string, { count: number; amount: number }>();

  for (const p of payments) {
    const sEntry = statusMap.get(p.status) ?? { count: 0, amount: 0 };
    sEntry.count += 1;
    sEntry.amount += p.amount;
    statusMap.set(p.status, sEntry);

    if (CAPTURED_STATUSES.includes(p.status)) {
      grossRevenue += p.amount;
      successfulPayments += 1;

      const methodKey = p.method || 'unknown';
      const mEntry = methodMap.get(methodKey) ?? { count: 0, amount: 0 };
      mEntry.count += 1;
      mEntry.amount += p.amount;
      methodMap.set(methodKey, mEntry);
    } else if (p.status === PaymentStatus.FAILED || p.status === PaymentStatus.CANCELLED) {
      failedPayments += 1;
    } else {
      pendingPayments += 1;
    }
  }

  const refundAmount = refunds.reduce((sum, r) => sum + r.amount, 0);
  const netRevenue = Math.max(0, grossRevenue - refundAmount);
  const resolvedCount = successfulPayments + failedPayments;
  const successRate =
    resolvedCount > 0 ? Number(((successfulPayments / resolvedCount) * 100).toFixed(1)) : 0;

  // Build daily trend map
  const dailyMap = new Map<
    string,
    {
      date: string;
      revenue: number;
      successfulCount: number;
      failedCount: number;
      refundAmount: number;
      volume: number;
    }
  >();

  for (let i = 0; i < safeDays; i++) {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    const key = formatDayKey(d);
    dailyMap.set(key, {
      date: key,
      revenue: 0,
      successfulCount: 0,
      failedCount: 0,
      refundAmount: 0,
      volume: 0,
    });
  }

  for (const p of payments) {
    if (p.createdAt < since) continue;
    const key = formatDayKey(p.createdAt);
    const bucket = dailyMap.get(key);
    if (!bucket) continue;

    bucket.volume += 1;
    if (CAPTURED_STATUSES.includes(p.status)) {
      bucket.revenue += p.amount;
      bucket.successfulCount += 1;
    } else if (p.status === PaymentStatus.FAILED || p.status === PaymentStatus.CANCELLED) {
      bucket.failedCount += 1;
    }
  }

  for (const r of refunds) {
    if (r.createdAt < since) continue;
    const key = formatDayKey(r.createdAt);
    const bucket = dailyMap.get(key);
    if (bucket) {
      bucket.refundAmount += r.amount;
    }
  }

  return {
    metrics: {
      totalRevenue: grossRevenue,
      netRevenue,
      refundAmount,
      successfulPayments,
      failedPayments,
      pendingPayments,
      totalPayments: payments.length,
      successRate,
      totalCustomers,
      activeSubscriptions,
    },
    revenueTrend: Array.from(dailyMap.values()),
    statusDistribution: Array.from(statusMap.entries()).map(([status, stats]) => ({
      status,
      ...stats,
    })),
    paymentMethods: Array.from(methodMap.entries()).map(([method, stats]) => ({
      method,
      ...stats,
    })),
    recentTransactions,
  };
}

export async function getDetailedAnalytics(merchantId: string, days = 30) {
  const safeDays = Math.min(365, Math.max(7, days));
  const since = new Date();
  since.setHours(0, 0, 0, 0);
  since.setDate(since.getDate() - (safeDays - 1));

  const [overview, customersBefore, customersInRange, allRefunds] = await Promise.all([
    getDashboardOverview(merchantId, safeDays),
    prisma.customer.count({
      where: { merchantId, createdAt: { lt: since } },
    }),
    prisma.customer.findMany({
      where: { merchantId, createdAt: { gte: since } },
      select: { createdAt: true },
      orderBy: { createdAt: 'asc' },
    }),
    prisma.refund.findMany({
      where: { merchantId },
      select: { amount: true, status: true, createdAt: true },
    }),
  ]);

  const customerDayCounts = new Map<string, number>();
  for (let i = 0; i < safeDays; i++) {
    const d = new Date(since);
    d.setDate(since.getDate() + i);
    customerDayCounts.set(formatDayKey(d), 0);
  }

  for (const c of customersInRange) {
    const key = formatDayKey(c.createdAt);
    if (customerDayCounts.has(key)) {
      customerDayCounts.set(key, (customerDayCounts.get(key) ?? 0) + 1);
    }
  }

  let runningTotal = customersBefore;
  const customerGrowth = Array.from(customerDayCounts.entries()).map(([date, newCustomers]) => {
    runningTotal += newCustomers;
    return {
      date,
      newCustomers,
      totalCustomers: runningTotal,
    };
  });

  const processedRefunds = allRefunds.filter((r) => r.status === RefundStatus.PROCESSED);
  const totalRefundCount = allRefunds.length;
  const totalRefundedAmount = processedRefunds.reduce((sum, r) => sum + r.amount, 0);
  const averageRefundAmount =
    processedRefunds.length > 0
      ? Math.round(totalRefundedAmount / processedRefunds.length)
      : 0;
  const refundRate =
    overview.metrics.totalRevenue > 0
      ? Number(((totalRefundedAmount / overview.metrics.totalRevenue) * 100).toFixed(2))
      : 0;

  return {
    ...overview,
    customerGrowth,
    refundAnalytics: {
      totalRefunds: totalRefundCount,
      processedRefunds: processedRefunds.length,
      failedRefunds: allRefunds.filter((r) => r.status === RefundStatus.FAILED).length,
      totalRefundedAmount,
      averageRefundAmount,
      refundRate,
    },
  };
}
