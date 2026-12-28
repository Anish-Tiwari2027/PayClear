import request from 'supertest';
import app from '../src/app';
import { prisma } from '../src/config/prisma';
import { env } from '../src/config/env';
import {
  generateRazorpayPaymentSignature,
  generateWebhookSignature,
} from '../src/utils/crypto';
import { startWorkers } from '../src/workers';
import { closeQueues } from '../src/queues/queueManager';
import { processWebhookEvent } from '../src/services/webhook.service';

const runId = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

const ownedMerchantIds: string[] = [];
const ownedUserIds: string[] = [];
const ownedWebhookEventIds: string[] = [];

async function cleanupOwnedFixtures() {
  if (ownedWebhookEventIds.length > 0) {
    await prisma.webhookEvent.deleteMany({
      where: { eventId: { in: ownedWebhookEventIds } },
    });
  }

  if (ownedMerchantIds.length > 0) {
    await prisma.auditLog.deleteMany({ where: { merchantId: { in: ownedMerchantIds } } });
    await prisma.webhookEvent.deleteMany({ where: { merchantId: { in: ownedMerchantIds } } });
    await prisma.idempotencyKey.deleteMany({ where: { merchantId: { in: ownedMerchantIds } } });
    await prisma.refund.deleteMany({ where: { merchantId: { in: ownedMerchantIds } } });
    await prisma.payment.deleteMany({ where: { merchantId: { in: ownedMerchantIds } } });
    await prisma.subscription.deleteMany({ where: { merchantId: { in: ownedMerchantIds } } });
    await prisma.subscriptionPlan.deleteMany({ where: { merchantId: { in: ownedMerchantIds } } });
    await prisma.customer.deleteMany({ where: { merchantId: { in: ownedMerchantIds } } });
    await prisma.merchantUser.deleteMany({ where: { merchantId: { in: ownedMerchantIds } } });
    await prisma.merchant.deleteMany({ where: { id: { in: ownedMerchantIds } } });
  }

  if (ownedUserIds.length > 0) {
    await prisma.refreshToken.deleteMany({ where: { userId: { in: ownedUserIds } } });
    await prisma.user.deleteMany({ where: { id: { in: ownedUserIds } } });
  }
}

beforeAll(async () => {
  await prisma.$connect();
  await prisma.$queryRaw`SELECT 1`;
  await startWorkers();
});

afterAll(async () => {
  await cleanupOwnedFixtures();
  await closeQueues();
  await prisma.$disconnect();
});

describe('PayClear Full-Stack API Integration Tests', () => {
  let merchantAToken = '';
  let merchantARefresh = '';
  let merchantAId = '';
  let merchantBToken = '';
  let customerAId = '';
  let paymentA1Id = '';
  let paymentA1OrderId = '';
  let paymentA2Id = '';
  let paymentA2OrderId = '';

  it('registers Merchant A and rejects unauthorized/invalid auth attempts', async () => {
    const unauth = await request(app).get('/api/v1/customers');
    expect(unauth.status).toBe(401);

    const regA = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Alice Owner',
      email: `alice-${runId}@merchanta.test`,
      password: 'StrongPassword123!',
      businessName: `Merchant A ${runId}`,
      defaultCurrency: 'INR',
    });

    expect(regA.status).toBe(201);
    expect(regA.body.success).toBe(true);
    expect(regA.body.data.role).toBe('OWNER');
    expect(regA.body.data.accessToken).toBeTruthy();
    expect(regA.body.data.refreshToken).toBeUndefined();

    const setCookies = regA.headers['set-cookie'] as unknown as string[] | undefined;
    expect(setCookies).toBeDefined();
    const refreshCookie = setCookies!.find((c) => c.startsWith('payclear_refresh_token='));
    expect(refreshCookie).toBeTruthy();
    expect(refreshCookie).toContain('HttpOnly');

    merchantAToken = regA.body.data.accessToken;
    merchantARefresh = refreshCookie!.split(';')[0];
    merchantAId = regA.body.data.merchant.id;
    ownedMerchantIds.push(merchantAId);
    ownedUserIds.push(regA.body.data.user.id);

    const badLogin = await request(app).post('/api/v1/auth/login').send({
      email: `alice-${runId}@merchanta.test`,
      password: 'WrongPassword!',
    });
    expect(badLogin.status).toBe(401);
    expect(badLogin.body.error.code).toBe('INVALID_CREDENTIALS');

    const refreshed = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', merchantARefresh);
    expect(refreshed.status).toBe(200);
    expect(refreshed.body.data.accessToken).toBeTruthy();
    expect(refreshed.body.data.refreshToken).toBeUndefined();
    const rotatedCookies = refreshed.headers['set-cookie'] as unknown as string[] | undefined;
    const rotatedRefresh = rotatedCookies!
      .find((c) => c.startsWith('payclear_refresh_token='))!
      .split(';')[0];
    expect(rotatedRefresh).not.toBe(merchantARefresh);

    const reuseOld = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', merchantARefresh);
    expect(reuseOld.status).toBe(401);

    const logoutRes = await request(app)
      .post('/api/v1/auth/logout')
      .set('Cookie', rotatedRefresh);
    expect(logoutRes.status).toBe(200);

    const afterLogout = await request(app)
      .post('/api/v1/auth/refresh')
      .set('Cookie', rotatedRefresh);
    expect(afterLogout.status).toBe(401);
  });

  it('enforces RBAC role restrictions for VIEWER and DEVELOPER', async () => {
    const addViewer = await request(app)
      .post('/api/v1/merchants/members')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({
        fullName: 'Victor Viewer',
        email: `viewer-${runId}@merchanta.test`,
        password: 'ViewerPassword123!',
        role: 'VIEWER',
      });
    expect(addViewer.status).toBe(201);
    ownedUserIds.push(addViewer.body.data.user.id);

    const addDev = await request(app)
      .post('/api/v1/merchants/members')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({
        fullName: 'Dev Patel',
        email: `dev-${runId}@merchanta.test`,
        password: 'DevPassword123!',
        role: 'DEVELOPER',
      });
    expect(addDev.status).toBe(201);
    ownedUserIds.push(addDev.body.data.user.id);

    const viewerLogin = await request(app).post('/api/v1/auth/login').send({
      email: `viewer-${runId}@merchanta.test`,
      password: 'ViewerPassword123!',
    });
    const viewerToken = viewerLogin.body.data.accessToken;

    const viewerRead = await request(app)
      .get('/api/v1/customers')
      .set('Authorization', `Bearer ${viewerToken}`);
    expect(viewerRead.status).toBe(200);

    const viewerCreateCustomer = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${viewerToken}`)
      .send({ name: 'Blocked', email: `blocked-${runId}@test.com` });
    expect(viewerCreateCustomer.status).toBe(403);
    expect(viewerCreateCustomer.body.error.code).toBe('INSUFFICIENT_ROLE');

    const devLogin = await request(app).post('/api/v1/auth/login').send({
      email: `dev-${runId}@merchanta.test`,
      password: 'DevPassword123!',
    });
    const devToken = devLogin.body.data.accessToken;

    const devUpdateMerchant = await request(app)
      .patch('/api/v1/merchants')
      .set('Authorization', `Bearer ${devToken}`)
      .send({ businessName: 'Unauthorized Rename' });
    expect(devUpdateMerchant.status).toBe(403);
  });

  it('creates customers and enforces strict multi-tenant isolation between Merchant A and Merchant B', async () => {
    const custRes = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({
        name: 'Riya Customer',
        email: `riya-${runId}@customer.test`,
        phone: '+91 99999 00001',
        company: 'Riya Enterprises',
      });
    expect(custRes.status).toBe(201);
    customerAId = custRes.body.data.id;

    const regB = await request(app).post('/api/v1/auth/register').send({
      fullName: 'Bob Owner',
      email: `bob-${runId}@merchantb.test`,
      password: 'StrongPassword123!',
      businessName: `Merchant B ${runId}`,
      defaultCurrency: 'INR',
    });
    expect(regB.status).toBe(201);
    merchantBToken = regB.body.data.accessToken;
    ownedMerchantIds.push(regB.body.data.merchant.id);
    ownedUserIds.push(regB.body.data.user.id);

    const listB = await request(app)
      .get('/api/v1/customers')
      .set('Authorization', `Bearer ${merchantBToken}`);
    expect(listB.status).toBe(200);
    expect(listB.body.data.items).toHaveLength(0);

    const getAFromB = await request(app)
      .get(`/api/v1/customers/${customerAId}`)
      .set('Authorization', `Bearer ${merchantBToken}`);
    expect(getAFromB.status).toBe(404);

    const crossPay = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${merchantBToken}`)
      .send({
        customerId: customerAId,
        amount: 50000,
        currency: 'INR',
      });
    expect(crossPay.status).toBe(404);

    const headerSpoof = await request(app)
      .get('/api/v1/customers')
      .set('Authorization', `Bearer ${merchantBToken}`)
      .set('X-Merchant-Id', merchantAId);
    expect(headerSpoof.status).toBe(403);
    expect(headerSpoof.body.error.code).toBe('MERCHANT_ACCESS_DENIED');
  });

  it('validates payment amounts, handles sequential & concurrent idempotency, and verifies signatures', async () => {
    const badAmount = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({ customerId: customerAId, amount: 50, currency: 'INR' });
    expect(badAmount.status).toBe(400);

    const floatAmount = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({ customerId: customerAId, amount: 150.5, currency: 'INR' });
    expect(floatAmount.status).toBe(400);

    const idemKey = `idem-seq-${runId}`;
    const first = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        customerId: customerAId,
        amount: 100000,
        currency: 'INR',
        method: 'card',
        description: 'Idempotent order',
      });
    expect(first.status).toBe(201);
    expect(first.body.data.checkout.keyId).toBeTruthy();
    expect(JSON.stringify(first.body)).not.toContain(env.RAZORPAY_KEY_SECRET);

    paymentA1Id = first.body.data.payment.id;
    paymentA1OrderId = first.body.data.payment.razorpayOrderId;

    const replay = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        customerId: customerAId,
        amount: 100000,
        currency: 'INR',
        method: 'card',
        description: 'Idempotent order',
      });
    expect(replay.status).toBe(200);
    expect(replay.headers['x-idempotent-replay']).toBe('true');
    expect(replay.body.data.payment.id).toBe(paymentA1Id);

    const mismatch = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .set('Idempotency-Key', idemKey)
      .send({
        customerId: customerAId,
        amount: 200000,
        currency: 'INR',
        method: 'card',
        description: 'Tampered amount',
      });
    expect(mismatch.status).toBe(422);
    expect(mismatch.body.error.code).toBe('IDEMPOTENCY_PAYLOAD_MISMATCH');

    const concurrentKey = `idem-race-${runId}`;
    const racePayload = {
      customerId: customerAId,
      amount: 75000,
      currency: 'INR',
      method: 'upi',
      description: 'Concurrent test',
    };
    const raceResults = await Promise.all(
      Array.from({ length: 4 }).map(() =>
        request(app)
          .post('/api/v1/payments')
          .set('Authorization', `Bearer ${merchantAToken}`)
          .set('Idempotency-Key', concurrentKey)
          .send(racePayload)
      )
    );

    const racePaymentIds = new Set(
      raceResults
        .filter((r) => r.status === 200 || r.status === 201)
        .map((r) => r.body.data.payment.id)
    );
    expect(racePaymentIds.size).toBe(1);
    paymentA2Id = Array.from(racePaymentIds)[0];
    paymentA2OrderId = raceResults.find((r) => r.body?.data?.payment?.razorpayOrderId)!.body
      .data.payment.razorpayOrderId;

    const badVerify = await request(app)
      .post(`/api/v1/payments/${paymentA1Id}/verify`)
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({
        razorpayOrderId: paymentA1OrderId,
        razorpayPaymentId: `pay_bad_${runId}`,
        razorpaySignature: '0000000000000000',
      });
    expect(badVerify.status).toBe(400);
    expect(badVerify.body.error.code).toBe('INVALID_PAYMENT_SIGNATURE');

    const rzpPayId = `pay_valid_${runId}`;
    const validSig = generateRazorpayPaymentSignature(
      paymentA1OrderId,
      rzpPayId,
      env.RAZORPAY_KEY_SECRET
    );
    const goodVerify = await request(app)
      .post(`/api/v1/payments/${paymentA1Id}/verify`)
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({
        razorpayOrderId: paymentA1OrderId,
        razorpayPaymentId: rzpPayId,
        razorpaySignature: validSig,
        method: 'card',
      });
    expect(goodVerify.status).toBe(200);
    expect(goodVerify.body.data.status).toBe('CAPTURED');

    const crossReadPay = await request(app)
      .get(`/api/v1/payments/${paymentA1Id}`)
      .set('Authorization', `Bearer ${merchantBToken}`);
    expect(crossReadPay.status).toBe(404);
  });

  it('processes webhooks with raw signature verification, deduplication, and failure retries', async () => {
    const webhookBody = JSON.stringify({
      event: 'payment.captured',
      payload: {
        payment: {
          entity: {
            id: `pay_wh_${runId}`,
            order_id: paymentA2OrderId,
            method: 'upi',
            notes: { merchantId: merchantAId },
          },
        },
      },
    });

    const badEventId = `evt_bad_${runId}`;
    ownedWebhookEventIds.push(badEventId);

    const invalidWh = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', 'bad_sig')
      .set('x-razorpay-event-id', badEventId)
      .send(webhookBody);
    expect(invalidWh.status).toBe(401);

    const validSig = generateWebhookSignature(
      Buffer.from(webhookBody, 'utf8'),
      env.RAZORPAY_WEBHOOK_SECRET
    );
    const eventId = `evt_cap_${runId}`;
    ownedWebhookEventIds.push(eventId);

    const validWh = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSig)
      .set('x-razorpay-event-id', eventId)
      .send(webhookBody);
    expect(validWh.status).toBe(200);
    expect(validWh.body.data.duplicate).toBe(false);

    await processWebhookEvent(validWh.body.data.webhookEventId);

    const updatedPayment = await prisma.payment.findUnique({
      where: { id: paymentA2Id },
    });
    expect(updatedPayment?.status).toBe('CAPTURED');

    const dupWh = await request(app)
      .post('/api/v1/webhooks/razorpay')
      .set('Content-Type', 'application/json')
      .set('x-razorpay-signature', validSig)
      .set('x-razorpay-event-id', eventId)
      .send(webhookBody);
    expect(dupWh.status).toBe(200);
    expect(dupWh.body.data.duplicate).toBe(true);

    const retryEventId = `evt_retry_${runId}`;
    ownedWebhookEventIds.push(retryEventId);
    const failedEvent = await prisma.webhookEvent.create({
      data: {
        merchantId: merchantAId,
        eventId: retryEventId,
        eventType: 'payment.captured',
        payload: JSON.parse(webhookBody),
        signature: validSig,
        signatureValid: true,
        status: 'FAILED',
        attempts: 1,
        lastError: 'Simulated transient DB timeout',
      },
    });

    const retryRes = await request(app)
      .post(`/api/v1/webhooks/events/${failedEvent.id}/retry`)
      .set('Authorization', `Bearer ${merchantAToken}`);
    expect(retryRes.status).toBe(200);
    expect(retryRes.body.data.status).toBe('PROCESSED');
    expect(retryRes.body.data.attempts).toBe(2);
  });

  it('handles failed payments, partial refunds, full refunds, over-refunds, duplicate refunds, and cross-tenant refund denial', async () => {
    const failOrder = await request(app)
      .post('/api/v1/payments')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({ customerId: customerAId, amount: 25000, currency: 'INR' });
    expect(failOrder.status).toBe(201);

    const markFailed = await request(app)
      .post(`/api/v1/payments/${failOrder.body.data.payment.id}/fail`)
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({ status: 'FAILED', failureReason: 'Card declined' });
    expect(markFailed.status).toBe(200);
    expect(markFailed.body.data.status).toBe('FAILED');

    const crossRefund = await request(app)
      .post('/api/v1/refunds')
      .set('Authorization', `Bearer ${merchantBToken}`)
      .send({ paymentId: paymentA1Id, amount: 10000 });
    expect(crossRefund.status).toBe(404);

    const partial = await request(app)
      .post('/api/v1/refunds')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({ paymentId: paymentA1Id, amount: 40000, reason: 'Partial adjustment' });
    expect(partial.status).toBe(201);
    expect(partial.body.data.status).toBe('PROCESSED');
    expect(partial.body.data.payment.status).toBe('PARTIALLY_REFUNDED');

    const overRefund = await request(app)
      .post('/api/v1/refunds')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({ paymentId: paymentA1Id, amount: 70000 });
    expect(overRefund.status).toBe(400);
    expect(overRefund.body.error.code).toBe('REFUND_EXCEEDS_BALANCE');

    const fullRemaining = await request(app)
      .post('/api/v1/refunds')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({ paymentId: paymentA1Id, reason: 'Final remainder' });
    expect(fullRemaining.status).toBe(201);
    expect(fullRemaining.body.data.payment.status).toBe('REFUNDED');

    const dupRefund = await request(app)
      .post('/api/v1/refunds')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({ paymentId: paymentA1Id, amount: 1000 });
    expect(dupRefund.status).toBe(409);
    expect(dupRefund.body.error.code).toBe('PAYMENT_ALREADY_REFUNDED');
  });

  it('creates subscription plans, subscriptions, cancels them, and returns live analytics', async () => {
    const planRes = await request(app)
      .post('/api/v1/subscriptions/plans')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({
        name: 'Scale Plan',
        amount: 99900,
        currency: 'INR',
        interval: 'MONTHLY',
        intervalCount: 1,
      });
    expect(planRes.status).toBe(201);

    const subRes = await request(app)
      .post('/api/v1/subscriptions')
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({
        customerId: customerAId,
        planId: planRes.body.data.id,
        totalCycles: 6,
      });
    expect(subRes.status).toBe(201);
    expect(subRes.body.data.status).toBe('ACTIVE');

    const cancelRes = await request(app)
      .post(`/api/v1/subscriptions/${subRes.body.data.id}/cancel`)
      .set('Authorization', `Bearer ${merchantAToken}`)
      .send({ cancelAtPeriodEnd: false });
    expect(cancelRes.status).toBe(200);
    expect(cancelRes.body.data.status).toBe('CANCELLED');

    const overviewRes = await request(app)
      .get('/api/v1/analytics/overview?days=30')
      .set('Authorization', `Bearer ${merchantAToken}`);
    expect(overviewRes.status).toBe(200);
    expect(overviewRes.body.data.metrics.totalRevenue).toBe(175000);
    expect(overviewRes.body.data.metrics.refundAmount).toBe(100000);
    expect(overviewRes.body.data.metrics.netRevenue).toBe(75000);
    expect(overviewRes.body.data.metrics.successfulPayments).toBe(2);
    expect(overviewRes.body.data.metrics.failedPayments).toBe(1);
  });
});
