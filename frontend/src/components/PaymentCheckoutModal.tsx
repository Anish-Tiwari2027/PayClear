import { useState } from 'react';
import { CheckCircle2, CreditCard, ShieldCheck, XCircle } from 'lucide-react';
import { Modal } from './Modal';
import { paymentsApi } from '../services/payclearApi';
import { Payment } from '../types';
import { extractErrorMessage, formatCurrency } from '../utils/format';

declare global {
  interface Window {
    Razorpay?: any;
  }
}

interface PaymentCheckoutModalProps {
  open: boolean;
  onClose: () => void;
  payment: Payment | null;
  checkoutConfig: {
    keyId: string;
    orderId: string;
    amount: number;
    currency: string;
    mode: 'sandbox' | 'razorpay';
  } | null;
  merchantName: string;
  onCompleted: (updated: Payment) => void;
}

export function PaymentCheckoutModal({
  open,
  onClose,
  payment,
  checkoutConfig,
  merchantName,
  onCompleted,
}: PaymentCheckoutModalProps) {
  const [selectedMethod, setSelectedMethod] = useState<'card' | 'upi' | 'netbanking' | 'wallet'>('card');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!payment || !checkoutConfig) return null;

  const launchRazorpayCheckout = () => {
    if (!window.Razorpay) {
      setError('Razorpay Checkout script failed to load. Please refresh and try again.');
      return;
    }

    const options = {
      key: checkoutConfig.keyId,
      amount: checkoutConfig.amount,
      currency: checkoutConfig.currency,
      name: merchantName,
      description: payment.description || 'PayClear Test Payment',
      order_id: checkoutConfig.orderId,
      prefill: {
        name: payment.customer?.name,
        email: payment.customer?.email,
      },
      theme: { color: '#0d9488' },
      handler: async (response: {
        razorpay_order_id: string;
        razorpay_payment_id: string;
        razorpay_signature: string;
      }) => {
        setBusy(true);
        setError(null);
        try {
          const verified = await paymentsApi.verify(payment.id, {
            razorpayOrderId: response.razorpay_order_id,
            razorpayPaymentId: response.razorpay_payment_id,
            razorpaySignature: response.razorpay_signature,
            method: selectedMethod,
          });
          onCompleted(verified);
        } catch (err) {
          setError(extractErrorMessage(err));
        } finally {
          setBusy(false);
        }
      },
      modal: {
        ondismiss: async () => {
          try {
            const cancelled = await paymentsApi.fail(payment.id, {
              status: 'CANCELLED',
              failureReason: 'Customer dismissed Razorpay checkout',
            });
            onCompleted(cancelled);
          } catch {
            // ignore
          }
        },
      },
    };

    const rzp = new window.Razorpay(options);
    rzp.on('payment.failed', async (resp: any) => {
      try {
        const failed = await paymentsApi.fail(payment.id, {
          status: 'FAILED',
          failureCode: resp?.error?.code || 'RAZORPAY_FAILED',
          failureReason: resp?.error?.description || 'Payment failed in Razorpay Checkout',
        });
        onCompleted(failed);
      } catch (err) {
        setError(extractErrorMessage(err));
      }
    });
    rzp.open();
  };

  const handleSandboxOutcome = async (outcome: 'success' | 'failed' | 'cancelled') => {
    setBusy(true);
    setError(null);
    try {
      const updated = await paymentsApi.sandboxComplete(payment.id, {
        outcome,
        method: selectedMethod,
      });
      onCompleted(updated);
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="PayClear Test Checkout"
      subtitle={`Order ${checkoutConfig.orderId} · ${checkoutConfig.mode === 'razorpay' ? 'Razorpay Test Mode' : 'Sandbox Test Mode'}`}
    >
      <div className="space-y-5">
        <div className="rounded-xl bg-canvas-subtle border border-canvas-border p-4 flex items-center justify-between gap-4">
          <div className="min-w-0">
            <p className="text-xs font-medium text-slate-500">
              Customer
            </p>
            <p className="text-sm font-semibold text-slate-900 truncate mt-0.5">
              {payment.customer?.name || 'Customer'}
            </p>
            <p className="text-xs text-slate-500 truncate">{payment.customer?.email}</p>
          </div>
          <div className="text-right shrink-0">
            <p className="text-xs font-medium text-slate-500">
              Amount Due
            </p>
            <p className="text-xl font-bold text-slate-900 tabular-nums mt-0.5">
              {formatCurrency(checkoutConfig.amount, checkoutConfig.currency)}
            </p>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium text-slate-700 mb-2">
            Payment Method
          </label>
          <div className="grid grid-cols-4 gap-2">
            {(['card', 'upi', 'netbanking', 'wallet'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setSelectedMethod(m)}
                className={`px-3 py-2 rounded-lg text-xs font-medium transition-colors ${
                  selectedMethod === m
                    ? 'border-accent-600 bg-accent-50 text-accent-800'
                    : 'text-slate-600 hover:bg-canvas-subtle'
                }`}
              >
                {m}
              </button>
            ))}
          </div>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {error}
          </div>
        )}

        {checkoutConfig.mode === 'razorpay' ? (
          <button
            type="button"
            disabled={busy}
            onClick={launchRazorpayCheckout}
            className="w-full py-2.5 px-4 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-sm font-medium flex items-center justify-center gap-2 transition-colors disabled:opacity-50"
          >
            <CreditCard className="w-4 h-4" />
            Open Razorpay Test Checkout
          </button>
        ) : (
          <div className="space-y-3">
            <div className="flex items-start gap-2.5 text-xs text-slate-600 bg-accent-50/70 border border-accent-200 rounded-xl p-3">
              <ShieldCheck className="w-4 h-4 text-accent-700 shrink-0 mt-0.5" />
              <span>
                Sandbox mode simulates Razorpay checkout and runs real HMAC-SHA256
                signature verification on the backend.
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSandboxOutcome('success')}
                className="py-2.5 px-3 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <CheckCircle2 className="w-4 h-4" />
                Simulate Success
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSandboxOutcome('failed')}
                className="py-2.5 px-3 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-medium flex items-center justify-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <XCircle className="w-4 h-4" />
                Simulate Failure
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={() => handleSandboxOutcome('cancelled')}
                className="py-2.5 px-3 rounded-lg border border-canvas-border hover:bg-canvas-subtle text-slate-700 text-xs font-medium transition-colors disabled:opacity-50"
              >
                Cancel Checkout
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
