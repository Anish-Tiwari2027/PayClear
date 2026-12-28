import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { paymentsApi, refundsApi } from '../services/payclearApi';
import { StatusBadge } from '../components/StatusBadge';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { DataTable } from '../components/ui/DataTable';
import {
  FormField,
  inputClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
  selectClassName,
} from '../components/ui/FormField';
import { EmptyState, ErrorBanner } from '../components/ui/StateViews';
import { extractErrorMessage, formatCurrency, formatDateTime } from '../utils/format';

export function RefundsPage() {
  const { role } = useAuth();
  const { notify } = useToast();
  const canWrite = role !== 'VIEWER';

  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState('');
  const { data, loading, error, reload } = useAsync(
    () => refundsApi.list({ page, limit: 15, status: statusFilter || undefined }),
    [page, statusFilter]
  );

  const refundablePaymentsQuery = useAsync(async () => {
    const [captured, partial] = await Promise.all([
      paymentsApi.list({ status: 'CAPTURED', limit: 50 }),
      paymentsApi.list({ status: 'PARTIALLY_REFUNDED', limit: 50 }),
    ]);
    return [...captured.items, ...partial.items];
  }, []);

  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState({ paymentId: '', amountMajor: '', reason: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const selectedPayment = refundablePaymentsQuery.data?.find(
    (p) => p.id === form.paymentId
  );
  const selectedBalanceMinor = selectedPayment
    ? selectedPayment.amount - selectedPayment.refundedAmount
    : 0;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSubmitting(true);
    try {
      const amountMinor = form.amountMajor.trim()
        ? Math.round(Number(form.amountMajor) * 100)
        : undefined;

      await refundsApi.create({
        paymentId: form.paymentId,
        amount: amountMinor,
        reason: form.reason || undefined,
      });
      setModalOpen(false);
      setForm({ paymentId: '', amountMajor: '', reason: '' });
      notify('Refund confirmed by provider.', 'success');
      reload();
      refundablePaymentsQuery.reload();
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Disputes & Returns"
        title="Refunds"
        description="Issue full or partial refunds and track provider confirmation status."
        actions={
          <>
            <select
              aria-label="Filter refunds by status"
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
              className={selectClassName}
            >
              <option value="">All Statuses</option>
              <option value="PROCESSED">Processed</option>
              <option value="PROCESSING">Processing</option>
              <option value="PENDING">Pending</option>
              <option value="FAILED">Failed</option>
            </select>
            {canWrite && (
              <button
                type="button"
                onClick={() => {
                  setFormError(null);
                  const first = refundablePaymentsQuery.data?.[0];
                  if (!form.paymentId && first) {
                    setForm({
                      paymentId: first.id,
                      amountMajor: ((first.amount - first.refundedAmount) / 100).toFixed(2),
                      reason: '',
                    });
                  }
                  setModalOpen(true);
                }}
                className={primaryButtonClassName}
              >
                <Plus className="w-4 h-4" />
                Initiate Refund
              </button>
            )}
          </>
        }
      />

      {error && <ErrorBanner message={error} onRetry={reload} />}

      <DataTable
        headers={[
          { label: 'Refund ID' },
          { label: 'Payment' },
          { label: 'Customer' },
          { label: 'Amount' },
          { label: 'Status' },
          { label: 'Reason' },
          { label: 'Date' },
        ]}
        loading={loading}
        isEmpty={!data || data.items.length === 0}
        pagination={data?.pagination}
        onPageChange={setPage}
        emptyState={
          <EmptyState
            title="No refunds recorded yet"
            description="Refunds issued against captured payments appear here."
          />
        }
      >
        {data?.items.map((r) => (
          <tr key={r.id} className="hover:bg-canvas-subtle">
            <td className="py-3.5 px-4 sm:px-5 font-mono text-xs text-slate-700 whitespace-nowrap">
              {r.razorpayRefundId || r.id.slice(0, 8)}
            </td>
            <td className="py-3.5 px-4 sm:px-5 font-mono text-xs whitespace-nowrap">
              <Link
                to={`/payments/${r.paymentId}`}
                className="text-accent-700 hover:underline"
              >
                {r.paymentId.slice(0, 8)}…
              </Link>
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-slate-900">
              {r.payment?.customer?.name || '—'}
            </td>
            <td className="py-3.5 px-4 sm:px-5 font-semibold tabular-nums text-slate-900 whitespace-nowrap">
              {formatCurrency(r.amount, r.currency)}
            </td>
            <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
              <StatusBadge status={r.status} />
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-slate-600 max-w-xs truncate">
              {r.reason || '—'}
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-slate-500 whitespace-nowrap">
              {formatDateTime(r.createdAt)}
            </td>
          </tr>
        ))}
      </DataTable>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Initiate Refund"
        subtitle="Leave amount blank for full remaining refundable balance"
      >
        {formError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {formError}
          </div>
        )}
        <form onSubmit={handleSubmit} className="space-y-4">
          <FormField label="Captured Payment" htmlFor="ref-payment">
            <select
              id="ref-payment"
              required
              value={form.paymentId}
              onChange={(e) => {
                const selected = refundablePaymentsQuery.data?.find(
                  (p) => p.id === e.target.value
                );
                setForm({
                  ...form,
                  paymentId: e.target.value,
                  amountMajor: selected
                    ? ((selected.amount - selected.refundedAmount) / 100).toFixed(2)
                    : '',
                });
              }}
              className={`${selectClassName} w-full`}
            >
              <option value="">Select payment to refund</option>
              {refundablePaymentsQuery.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.customer?.name} — {formatCurrency(p.amount - p.refundedAmount, p.currency)} refundable
                </option>
              ))}
            </select>
          </FormField>

          {selectedPayment && (
            <div className="rounded-lg bg-canvas-subtle border border-canvas-border px-3.5 py-2.5 text-xs flex items-center justify-between">
              <span className="text-slate-600">Available balance</span>
              <span className="font-semibold text-slate-900 tabular-nums">
                {formatCurrency(selectedBalanceMinor, selectedPayment.currency)}
              </span>
            </div>
          )}

          <FormField
            label="Refund Amount (Major units)"
            htmlFor="ref-amount"
            hint="Enter less than available balance for a partial refund."
          >
            <input
              id="ref-amount"
              type="number"
              step="0.01"
              min="0.01"
              value={form.amountMajor}
              onChange={(e) => setForm({ ...form, amountMajor: e.target.value })}
              className={inputClassName}
            />
          </FormField>

          <FormField label="Reason" htmlFor="ref-reason">
            <input
              id="ref-reason"
              type="text"
              value={form.reason}
              onChange={(e) => setForm({ ...form, reason: e.target.value })}
              placeholder="Order cancelled or duplicate charge"
              className={inputClassName}
            />
          </FormField>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={primaryButtonClassName}
            >
              {submitting ? 'Refunding...' : 'Submit Refund'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
