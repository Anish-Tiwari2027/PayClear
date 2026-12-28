import { canonicalJsonHash, generateRazorpayPaymentSignature, generateWebhookSignature, verifyRazorpayPaymentSignature, verifyWebhookSignature } from '../src/utils/crypto';

describe('payment and webhook cryptography', () => {
  it('verifies a Razorpay payment signature and rejects altered values', () => {
    const signature = generateRazorpayPaymentSignature('order_1', 'pay_1', 'test_secret');
    expect(verifyRazorpayPaymentSignature('order_1', 'pay_1', signature, 'test_secret')).toBe(true);
    expect(verifyRazorpayPaymentSignature('order_1', 'pay_2', signature, 'test_secret')).toBe(false);
    expect(verifyRazorpayPaymentSignature('order_1', 'pay_1', 'bad', 'test_secret')).toBe(false);
  });

  it('checks the exact raw webhook body', () => {
    const rawBody = Buffer.from('{"event":"payment.captured"}');
    const signature = generateWebhookSignature(rawBody, 'webhook_secret');
    expect(verifyWebhookSignature(rawBody, signature, 'webhook_secret')).toBe(true);
    expect(verifyWebhookSignature(Buffer.from('{"event":"payment.failed"}'), signature, 'webhook_secret')).toBe(false);
    expect(verifyWebhookSignature(rawBody, '', 'webhook_secret')).toBe(false);
  });

  it('canonicalizes object key order for idempotency payload hashes', () => {
    expect(canonicalJsonHash({ amount: 100, customer: { name: 'A', id: '1' } })).toBe(
      canonicalJsonHash({ customer: { id: '1', name: 'A' }, amount: 100 })
    );
    expect(canonicalJsonHash({ amount: 100 })).not.toBe(canonicalJsonHash({ amount: 101 }));
  });
});
