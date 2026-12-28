import React, { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft, Edit2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { customersApi } from '../services/payclearApi';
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

export function CustomerDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { role } = useAuth();
  const { notify } = useToast();
  const canWrite = role !== 'VIEWER';

  const { data: customer, loading, error, reload } = useAsync(
    () => customersApi.get(id!),
    [id]
  );

  const [editOpen, setEditOpen] = useState(false);
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="h-8 w-48 bg-stone-200 rounded animate-pulse" />
        <div className="h-44 surface-panel animate-pulse" />
      </div>
    );
  }

  if (error || !customer) {
    return (
      <div className="space-y-4">
        <Link
          to="/customers"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" /> Back to Customers
        </Link>
        <ErrorBanner message={error || 'Customer not found'} onRetry={reload} />
      </div>
    );
  }

  const openEdit = () => {
    setForm({
      name: customer.name,
      email: customer.email,
      phone: customer.phone || '',
      company: customer.company || '',
    });
    setFormError(null);
    setEditOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      await customersApi.update(customer.id, {
        name: form.name,
        email: form.email,
        phone: form.phone || undefined,
        company: form.company || undefined,
      });
      setEditOpen(false);
      notify('Customer updated.', 'success');
      reload();
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            to="/customers"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-500 hover:text-slate-900 mb-2"
          >
            <ArrowLeft className="w-3.5 h-3.5" /> Back to Customers
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">{customer.name}</h1>
          <p className="text-sm text-slate-500">
            {customer.email} {customer.company ? `· ${customer.company}` : ''}
          </p>
        </div>

        {canWrite && (
          <button type="button" onClick={openEdit} className={secondaryButtonClassName}>
            <Edit2 className="w-3.5 h-3.5" /> Edit Profile
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="surface-panel p-5 text-sm">
          <p className="text-slate-500 font-medium text-sm">
            Phone
          </p>
          <p className="mt-1.5 text-sm font-medium text-slate-900">
            {customer.phone || '—'}
          </p>
        </div>
        <div className="surface-panel p-5 text-sm">
          <p className="text-slate-500 font-medium text-sm">
            Payments Recorded
          </p>
          <p className="mt-1.5 text-lg font-semibold text-slate-900 tabular-nums">
            {customer.payments?.length ?? 0}
          </p>
        </div>
        <div className="surface-panel p-5 text-sm">
          <p className="text-slate-500 font-medium text-sm">
            Subscriptions
          </p>
          <p className="mt-1.5 text-lg font-semibold text-slate-900 tabular-nums">
            {customer.subscriptions?.length ?? 0}
          </p>
        </div>
      </div>

      <DataTable
        headerSlot={
          <div className="px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Payment History</h2>
          </div>
        }
        headers={[
          { label: 'Payment ID' },
          { label: 'Amount' },
          { label: 'Status' },
          { label: 'Method' },
          { label: 'Date' },
        ]}
        isEmpty={!customer.payments || customer.payments.length === 0}
        emptyState={<EmptyState title="No payments for this customer yet" />}
      >
        {customer.payments?.map((p) => (
          <tr key={p.id} className="hover:bg-canvas-subtle">
            <td className="py-3 px-5 font-mono text-accent-700 whitespace-nowrap">
              <Link to={`/payments/${p.id}`} className="hover:underline">
                {p.id.slice(0, 8)}…
              </Link>
            </td>
            <td className="py-3 px-5 font-medium tabular-nums whitespace-nowrap">
              {formatCurrency(p.amount, p.currency)}
            </td>
            <td className="py-3 px-5 whitespace-nowrap">
              <StatusBadge status={p.status} />
            </td>
            <td className="py-3 px-5 text-slate-600 whitespace-nowrap">
              {p.method || '—'}
            </td>
            <td className="py-3 px-5 text-slate-500 whitespace-nowrap">
              {formatDateTime(p.createdAt)}
            </td>
          </tr>
        ))}
      </DataTable>

      <Modal open={editOpen} onClose={() => setEditOpen(false)} title="Edit Customer">
        {formError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {formError}
          </div>
        )}
        <form onSubmit={handleSave} className="space-y-4">
          <FormField label="Full Name" htmlFor="edit-cust-name">
            <input
              id="edit-cust-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClassName}
            />
          </FormField>
          <FormField label="Email" htmlFor="edit-cust-email">
            <input
              id="edit-cust-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={inputClassName}
            />
          </FormField>
          <div className="grid grid-cols-2 gap-3">
            <FormField label="Phone" htmlFor="edit-cust-phone">
              <input
                id="edit-cust-phone"
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Company" htmlFor="edit-cust-company">
              <input
                id="edit-cust-company"
                type="text"
                value={form.company}
                onChange={(e) => setForm({ ...form, company: e.target.value })}
                className={inputClassName}
              />
            </FormField>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className={primaryButtonClassName}>
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
