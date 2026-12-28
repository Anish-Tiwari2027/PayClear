import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, Clock, RotateCcw, XCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { paymentsApi, refundsApi } from '../services/payclearApi';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { DataTable } from '../components/ui/DataTable';
import {
  FormField,
  inputClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../components/ui/FormField';
import { EmptyState, ErrorBanner } from '../components/ui/StateViews';
import { extractErrorMessage, formatCurrency, formatDateTime } from '../utils/format';

export function PaymentDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { role } = useAuth();
  const { notify } = useToast();
  const canWrite = role !== 'VIEWER';

  const { data: payment, loading, error, reload } = useAsync(
    () => paymentsApi.get(id!),
    [id]
  );

  const [refundOpen, setRefundOpen] = useState(false);
  const [refundAmountMajor, setRefundAmountMajor] = useState('');
  const [refundReason, setRefundReason] = useState('');
  const [refundError, setRefundError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 bg-stone-200 rounded animate-pulse" />
        <div className="h-56 surface-panel animate-pulse" />
      </div>
    );
  }

  if (error || !payment) {
    return (
      <div className="space-y-4">
        <Link
          to="/payments"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Payments
        </Link>
        <ErrorBanner message={error || 'Payment not found'} onRetry={reload} />
      </div>
    );
  }

  const remainingMinor = payment.amount - payment.refundedAmount;
  const canRefund =
    canWrite &&
    remainingMinor > 0 &&
    (payment.status === 'CAPTURED' || payment.status === 'PARTIALLY_REFUNDED');

  const handleRefundSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setRefundError(null);
    const amountMinor = refundAmountMajor.trim()
      ? Math.round(Number(refundAmountMajor) * 100)
      : remainingMinor;

    if (!Number.isFinite(amountMinor) || amountMinor <= 0) {
      setRefundError('Enter a valid refund amount.');
      return;
    }

    setSubmitting(true);
    try {
      await refundsApi.create({
        paymentId: payment.id,
        amount: amountMinor,
        reason: refundReason || undefined,
      });
      setRefundOpen(false);
      setRefundAmountMajor('');
      setRefundReason('');
      notify('Refund processed and confirmed.', 'success');
      reload();
    } catch (err) {
      setRefundError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  const timelineEvents = [
    {
      label: 'Payment order initialized',
      time: payment.createdAt,
      detail: payment.razorpayOrderId ? `Order ${payment.razorpayOrderId}` : 'Order pending',
      icon: Clock,
      tone: 'text-slate-600 bg-stone-100',
    },
    ...(payment.capturedAt
      ? [
          {
            label: 'Payment captured & signature verified',
            time: payment.capturedAt,
            detail: payment.razorpayPaymentId || 'Provider verified',
            icon: CheckCircle2,
            tone: 'text-accent-700 bg-accent-50',
          },
        ]
      : []),
    ...(payment.status === 'FAILED' || payment.status === 'CANCELLED'
      ? [
          {
            label: `Payment ${payment.status.toLowerCase()}`,
            time: payment.updatedAt,
            detail: payment.failureReason || payment.failureCode || 'Did not complete',
            icon: XCircle,
            tone: 'text-rose-700 bg-rose-50',
          },
        ]
      : []),
    ...(payment.refunds?.map((r) => ({
      label: `Refund ${r.status.toLowerCase()} (${formatCurrency(r.amount, r.currency)})`,
      time: r.processedAt || r.createdAt,
      detail: r.reason || r.razorpayRefundId || r.id,
      icon: RotateCcw,
      tone: r.status === 'FAILED' ? 'text-rose-700 bg-rose-50' : 'text-amber-700 bg-amber-50',
    })) ?? []),
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/payments"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Payments
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tabular-nums">
              {formatCurrency(payment.amount, payment.currency)}
            </h1>
            <StatusBadge status={payment.status} />
          </div>
          <p className="text-xs font-mono text-slate-500 mt-1 break-all">{payment.id}</p>
        </div>

        {canRefund && (
          <button
            type="button"
            onClick={() => {
              setRefundAmountMajor((remainingMinor / 100).toFixed(2));
              setRefundError(null);
              setRefundOpen(true);
            }}
            className={secondaryButtonClassName}
          >
            <RotateCcw className="w-4 h-4" />
            Issue Refund
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        <div className="lg:col-span-2 surface-panel p-6 space-y-5">
          <h2 className="text-sm font-semibold text-slate-900">Transaction Details</h2>
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div>
              <dt className="text-slate-500">Razorpay Order ID</dt>
              <dd className="mt-1 font-mono text-slate-900 break-all">
                {payment.razorpayOrderId || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Razorpay Payment ID</dt>
              <dd className="mt-1 font-mono text-slate-900 break-all">
                {payment.razorpayPaymentId || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Payment Method</dt>
              <dd className="mt-1 font-medium text-slate-900">
                {payment.method || '—'}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Refunded / Remaining</dt>
              <dd className="mt-1 font-medium text-slate-900 tabular-nums">
                {formatCurrency(payment.refundedAmount, payment.currency)} /{' '}
                {formatCurrency(remainingMinor, payment.currency)}
              </dd>
            </div>
            <div>
              <dt className="text-slate-500">Created At</dt>
              <dd className="mt-1 text-slate-900">{formatDateTime(payment.createdAt)}</dd>
            </div>
            <div>
              <dt className="text-slate-500">Captured At</dt>
              <dd className="mt-1 text-slate-900">{formatDateTime(payment.capturedAt)}</dd>
            </div>
            <div className="sm:col-span-2">
              <dt className="text-slate-500">Description</dt>
              <dd className="mt-1 text-slate-900">{payment.description || '—'}</dd>
            </div>
            {payment.failureReason && (
              <div className="sm:col-span-2 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-800">
                <span className="font-semibold">{payment.failureCode}: </span>
                {payment.failureReason}
              </div>
            )}
          </dl>
        </div>

        <div className="space-y-5">
          <div className="surface-panel p-6 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">Customer</h2>
            {payment.customer ? (
              <div className="text-xs space-y-1.5">
                <p className="text-sm font-semibold text-slate-900">
                  {payment.customer.name}
                </p>
                <p className="text-slate-600">{payment.customer.email}</p>
                {payment.customer.phone && (
                  <p className="text-slate-500">{payment.customer.phone}</p>
                )}
                <Link
                  to={`/customers/${payment.customer.id}`}
                  className="inline-block pt-2 text-accent-700 hover:underline font-medium"
                >
                  View customer profile →
                </Link>
              </div>
            ) : (
              <p className="text-xs text-slate-400">No customer data</p>
            )}
          </div>

          <div className="surface-panel p-6">
            <h2 className="text-sm font-semibold text-slate-900 mb-4">Timeline</h2>
            <ol className="space-y-4">
              {timelineEvents.map((ev, idx) => {
                const Icon = ev.icon;
                return (
                  <li key={idx} className="flex items-start gap-3">
                    <div className={`p-1.5 rounded-lg shrink-0 ${ev.tone}`}>
                      <Icon className="w-3.5 h-3.5" />
                    </div>
                    <div className="min-w-0 text-xs">
                      <p className="font-medium text-slate-900">{ev.label}</p>
                      <p className="text-slate-500 truncate">{ev.detail}</p>
                      <p className="text-[11px] text-slate-400 mt-0.5">
                        {formatDateTime(ev.time)}
                      </p>
                    </div>
                  </li>
                );
              })}
            </ol>
          </div>
        </div>
      </div>

      <DataTable
        headerSlot={
          <div className="px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Refunds</h2>
          </div>
        }
        headers={[
          { label: 'Refund ID' },
          { label: 'Amount' },
          { label: 'Status' },
          { label: 'Reason' },
          { label: 'Date' },
        ]}
        isEmpty={!payment.refunds || payment.refunds.length === 0}
        emptyState={<EmptyState title="No refunds issued for this payment" />}
      >
        {payment.refunds?.map((r) => (
          <tr key={r.id}>
            <td className="py-3 px-5 font-mono text-xs text-slate-700 whitespace-nowrap">
              {r.razorpayRefundId || r.id.slice(0, 8)}
            </td>
            <td className="py-3 px-5 font-medium tabular-nums whitespace-nowrap">
              {formatCurrency(r.amount, r.currency)}
            </td>
            <td className="py-3 px-5 whitespace-nowrap">
              <StatusBadge status={r.status} />
            </td>
            <td className="py-3 px-5 text-slate-600">{r.reason || '—'}</td>
            <td className="py-3 px-5 text-slate-500 whitespace-nowrap">
              {formatDateTime(r.createdAt)}
            </td>
          </tr>
        ))}
      </DataTable>

      <Modal
        open={refundOpen}
        onClose={() => setRefundOpen(false)}
        title="Issue Refund"
        subtitle={`Max refundable: ${formatCurrency(remainingMinor, payment.currency)}`}
      >
        {refundError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {refundError}
          </div>
        )}
        <form onSubmit={handleRefundSubmit} className="space-y-4">
          <FormField
            label={`Refund Amount (${payment.currency})`}
            htmlFor="detail-refund-amount"
          >
            <input
              id="detail-refund-amount"
              type="number"
              step="0.01"
              min="0.01"
              max={(remainingMinor / 100).toFixed(2)}
              required
              value={refundAmountMajor}
              onChange={(e) => setRefundAmountMajor(e.target.value)}
              className={inputClassName}
            />
          </FormField>
          <FormField label="Reason" htmlFor="detail-refund-reason">
            <input
              id="detail-refund-reason"
              type="text"
              value={refundReason}
              onChange={(e) => setRefundReason(e.target.value)}
              placeholder="Customer requested cancellation"
              className={inputClassName}
            />
          </FormField>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setRefundOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={primaryButtonClassName}
            >
              {submitting ? 'Processing...' : 'Confirm Refund'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
