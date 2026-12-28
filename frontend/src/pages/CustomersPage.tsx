import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Edit2, Plus } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { customersApi } from '../services/payclearApi';
import { Modal } from '../components/Modal';
import { PageHeader } from '../components/ui/PageHeader';
import { FilterBar } from '../components/ui/FilterBar';
import { DataTable } from '../components/ui/DataTable';
import {
  FormField,
  inputClassName,
  primaryButtonClassName,
  secondaryButtonClassName,
} from '../components/ui/FormField';
import { EmptyState, ErrorBanner } from '../components/ui/StateViews';
import { Customer } from '../types';
import { extractErrorMessage, formatCurrency, formatDateTime } from '../utils/format';

export function CustomersPage() {
  const { merchant, role } = useAuth();
  const { notify } = useToast();
  const canWrite = role !== 'VIEWER';
  const currency = merchant?.defaultCurrency || 'INR';

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const { data, loading, error, reload } = useAsync(
    () => customersApi.list({ page, limit: 15, search: search || undefined }),
    [page, search]
  );

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Customer | null>(null);
  const [form, setForm] = useState({ name: '', email: '', phone: '', company: '' });
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const openCreate = () => {
    setEditing(null);
    setForm({ name: '', email: '', phone: '', company: '' });
    setFormError(null);
    setModalOpen(true);
  };

  const openEdit = (c: Customer) => {
    setEditing(c);
    setForm({
      name: c.name,
      email: c.email,
      phone: c.phone || '',
      company: c.company || '',
    });
    setFormError(null);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setSaving(true);
    try {
      const payload = {
        name: form.name,
        email: form.email,
        phone: form.phone || undefined,
        company: form.company || undefined,
      };
      if (editing) {
        await customersApi.update(editing.id, payload);
        notify('Customer profile updated.', 'success');
      } else {
        await customersApi.create(payload);
        notify('Customer created.', 'success');
      }
      setModalOpen(false);
      reload();
    } catch (err) {
      setFormError(extractErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Directory"
        title="Customers"
        description="Manage merchant customers and review lifetime payment volume."
        actions={
          canWrite ? (
            <button type="button" onClick={openCreate} className={primaryButtonClassName}>
              <Plus className="w-4 h-4" />
              Add Customer
            </button>
          ) : undefined
        }
      />

      <FilterBar
        searchValue={search}
        onSearchChange={(val) => {
          setSearch(val);
          setPage(1);
        }}
        searchPlaceholder="Search by name, email, or company..."
      />

      {error && <ErrorBanner message={error} onRetry={reload} />}

      <DataTable
        headers={[
          { label: 'Customer' },
          { label: 'Company' },
          { label: 'Payments' },
          { label: 'Total Spent' },
          { label: 'Created' },
          { label: 'Action', align: 'right' },
        ]}
        loading={loading}
        isEmpty={!data || data.items.length === 0}
        pagination={data?.pagination}
        onPageChange={setPage}
        emptyState={
          <EmptyState
            title="No customers found"
            description="Add a customer to begin initiating payments and subscriptions."
          />
        }
      >
        {data?.items.map((c) => (
          <tr key={c.id} className="hover:bg-canvas-subtle transition-colors">
            <td className="py-3.5 px-4 sm:px-5 min-w-[180px]">
              <Link
                to={`/customers/${c.id}`}
                className="font-semibold text-slate-900 hover:text-accent-700"
              >
                {c.name}
              </Link>
              <div className="text-[11px] text-slate-500">{c.email}</div>
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-slate-600">{c.company || '—'}</td>
            <td className="py-3.5 px-4 sm:px-5 tabular-nums text-slate-700">
              {c.paymentCount ?? 0}
            </td>
            <td className="py-3.5 px-4 sm:px-5 font-semibold tabular-nums text-slate-900 whitespace-nowrap">
              {formatCurrency(c.totalSpent ?? 0, currency)}
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-slate-500 whitespace-nowrap">
              {formatDateTime(c.createdAt)}
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap space-x-3">
              {canWrite && (
                <button
                  type="button"
                  onClick={() => openEdit(c)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900"
                >
                  <Edit2 className="w-3.5 h-3.5" /> Edit
                </button>
              )}
              <Link
                to={`/customers/${c.id}`}
                className="text-xs font-medium text-accent-700 hover:underline"
              >
                View
              </Link>
            </td>
          </tr>
        ))}
      </DataTable>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit Customer' : 'Add Customer'}
      >
        {formError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {formError}
          </div>
        )}
        <form onSubmit={handleSave} className="space-y-4">
          <FormField label="Full Name" htmlFor="cust-name">
            <input
              id="cust-name"
              type="text"
              required
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              className={inputClassName}
            />
          </FormField>
          <FormField label="Email" htmlFor="cust-email">
            <input
              id="cust-email"
              type="email"
              required
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              className={inputClassName}
            />
          </FormField>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <FormField label="Phone" htmlFor="cust-phone">
              <input
                id="cust-phone"
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className={inputClassName}
              />
            </FormField>
            <FormField label="Company" htmlFor="cust-company">
              <input
                id="cust-company"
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
              onClick={() => setModalOpen(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button type="submit" disabled={saving} className={primaryButtonClassName}>
              {saving ? 'Saving...' : editing ? 'Save Changes' : 'Create Customer'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
