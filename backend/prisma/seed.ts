import {
  BillingInterval,
  MerchantRole,
  PaymentStatus,
  RefundStatus,
  SubscriptionStatus,
  WebhookStatus,
} from '@prisma/client';
import { prisma } from '../src/config/prisma';
import { generateRandomToken, hashPassword } from '../src/utils/crypto';

async function main() {
  const demoEmail = 'founder@novapay.io';
  const existing = await prisma.user.findUnique({ where: { email: demoEmail } });
  if (existing) {
    console.log('[Seed] Demo data already exists, skipping.');
    return;
  }

  const passwordHash = await hashPassword('PayClear@2026');

  const user = await prisma.user.create({
    data: {
      email: demoEmail,
      fullName: 'Aarav Mehta',
      passwordHash,
      lastLoginAt: new Date(),
    },
  });

  const merchant = await prisma.merchant.create({
    data: {
      businessName: 'NovaCommerce Labs',
      slug: 'novacommerce-labs',
      businessEmail: 'billing@novacommerce.io',
      website: 'https://novacommerce.io',
      defaultCurrency: 'INR',
      webhookUrl: 'https://novacommerce.io/webhooks/payclear',
      webhookSecret: `whsec_${generateRandomToken(24)}`,
    },
  });

  await prisma.merchantUser.create({
    data: {
      merchantId: merchant.id,
      userId: user.id,
      role: MerchantRole.OWNER,
    },
  });

  const customers = await Promise.all([
    prisma.customer.create({
      data: {
        merchantId: merchant.id,
        name: 'Riya Sharma',
        email: 'riya.sharma@acmecorp.in',
        phone: '+91 98201 44510',
        company: 'Acme Corp India',
      },
    }),
    prisma.customer.create({
      data: {
        merchantId: merchant.id,
        name: 'Vikram Patel',
        email: 'vikram@zenithcloud.io',
        phone: '+91 98112 77820',
        company: 'Zenith Cloud',
      },
    }),
    prisma.customer.create({
      data: {
        merchantId: merchant.id,
        name: 'Neha Kapoor',
        email: 'neha.kapoor@brightretail.com',
        phone: '+91 99304 11290',
        company: 'Bright Retail',
      },
    }),
    prisma.customer.create({
      data: {
        merchantId: merchant.id,
        name: 'Siddharth Rao',
        email: 'sid@kinetix.dev',
        phone: '+91 97400 88211',
        company: 'Kinetix Labs',
      },
    }),
  ]);

  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  const paymentSeeds = [
    { customerId: customers[0].id, amount: 249900, status: PaymentStatus.CAPTURED, method: 'card', daysAgo: 12, desc: 'Enterprise Annual License' },
    { customerId: customers[1].id, amount: 89900, status: PaymentStatus.CAPTURED, method: 'upi', daysAgo: 10, desc: 'Cloud API Starter Pack' },
    { customerId: customers[2].id, amount: 149900, status: PaymentStatus.CAPTURED, method: 'netbanking', daysAgo: 8, desc: 'POS Terminal Bundle' },
    { customerId: customers[3].id, amount: 49900, status: PaymentStatus.FAILED, method: 'card', daysAgo: 6, desc: 'Developer Pro Seat' },
    { customerId: customers[0].id, amount: 120000, status: PaymentStatus.PARTIALLY_REFUNDED, method: 'upi', daysAgo: 5, desc: 'Add-on Onboarding Credits', refundedAmount: 30000 },
    { customerId: customers[1].id, amount: 349900, status: PaymentStatus.CAPTURED, method: 'card', daysAgo: 3, desc: 'Scale Tier Q4 Renewal' },
    { customerId: customers[2].id, amount: 75000, status: PaymentStatus.CAPTURED, method: 'wallet', daysAgo: 1, desc: 'Merchant Analytics Add-on' },
    { customerId: customers[3].id, amount: 59900, status: PaymentStatus.PENDING, method: 'upi', daysAgo: 0, desc: 'Webhook Relay Package' },
  ];

  const createdPayments = [];
  for (let i = 0; i < paymentSeeds.length; i++) {
    const p = paymentSeeds[i];
    const createdAt = new Date(now - p.daysAgo * dayMs);
    const payment = await prisma.payment.create({
      data: {
        merchantId: merchant.id,
        customerId: p.customerId,
        amount: p.amount,
        refundedAmount: p.refundedAmount ?? 0,
        currency: 'INR',
        status: p.status,
        method: p.method,
        description: p.desc,
        razorpayOrderId: `order_sbx_seed_${i + 1}`,
        razorpayPaymentId:
          p.status !== PaymentStatus.PENDING ? `pay_sbx_seed_${i + 1}` : null,
        failureCode: p.status === PaymentStatus.FAILED ? 'CARD_DECLINED' : null,
        failureReason:
          p.status === PaymentStatus.FAILED ? 'Insufficient funds on test card' : null,
        capturedAt:
          p.status === PaymentStatus.CAPTURED || p.status === PaymentStatus.PARTIALLY_REFUNDED
            ? createdAt
            : null,
        createdAt,
      },
    });
    createdPayments.push(payment);
  }

  await prisma.refund.create({
    data: {
      merchantId: merchant.id,
      paymentId: createdPayments[4].id,
      amount: 30000,
      currency: 'INR',
      status: RefundStatus.PROCESSED,
      reason: 'Unused onboarding credit adjustment',
      razorpayRefundId: 'rfnd_sbx_seed_1',
      processedAt: new Date(now - 4 * dayMs),
    },
  });

  const proPlan = await prisma.subscriptionPlan.create({
    data: {
      merchantId: merchant.id,
      name: 'Growth Monthly',
      description: 'Up to 10,000 monthly transactions with priority webhook delivery',
      amount: 499900,
      currency: 'INR',
      interval: BillingInterval.MONTHLY,
      intervalCount: 1,
      razorpayPlanId: 'plan_sbx_growth_monthly',
    },
  });

  await prisma.subscriptionPlan.create({
    data: {
      merchantId: merchant.id,
      name: 'Starter Weekly',
      description: 'Flexible weekly billing for growing teams',
      amount: 149900,
      currency: 'INR',
      interval: BillingInterval.WEEKLY,
      intervalCount: 1,
      razorpayPlanId: 'plan_sbx_starter_weekly',
    },
  });

  await prisma.subscription.create({
    data: {
      merchantId: merchant.id,
      customerId: customers[0].id,
      planId: proPlan.id,
      status: SubscriptionStatus.ACTIVE,
      razorpaySubscriptionId: 'sub_sbx_seed_1',
      currentPeriodStart: new Date(now - 10 * dayMs),
      currentPeriodEnd: new Date(now + 20 * dayMs),
      nextBillingAt: new Date(now + 20 * dayMs),
      totalCycles: 12,
      paidCycles: 2,
    },
  });

  await prisma.webhookEvent.create({
    data: {
      merchantId: merchant.id,
      eventId: 'evt_sbx_seed_1',
      eventType: 'payment.captured',
      payload: {
        event: 'payment.captured',
        payload: { payment: { entity: { id: 'pay_sbx_seed_1', order_id: 'order_sbx_seed_1' } } },
      },
      signature: 'verified_seed_signature',
      signatureValid: true,
      status: WebhookStatus.PROCESSED,
      attempts: 1,
      processedAt: new Date(now - 12 * dayMs),
    },
  });

  await prisma.auditLog.create({
    data: {
      merchantId: merchant.id,
      userId: user.id,
      action: 'MERCHANT_SEEDED',
      resourceType: 'Merchant',
      resourceId: merchant.id,
      details: { message: 'Initialized NovaCommerce Labs demo workspace' },
    },
  });

  console.log('[Seed] Demo workspace created: founder@novapay.io / PayClear@2026');
}

main()
  .catch((e) => {
    console.error('[Seed] Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
