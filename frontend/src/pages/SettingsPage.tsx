import React, { useEffect, useState } from 'react';
import { Copy, KeyRound, Plus, Trash2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useAsync } from '../hooks/useAsync';
import { merchantApi } from '../services/payclearApi';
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
import { ErrorBanner } from '../components/ui/StateViews';
import { extractErrorMessage, formatDateTime } from '../utils/format';

export function SettingsPage() {
  const { role, refreshProfile } = useAuth();
  const { notify } = useToast();
  const isAdmin = role === 'OWNER' || role === 'ADMIN';

  const [auditPage, setAuditPage] = useState(1);
  const merchantQuery = useAsync(() => merchantApi.get(), []);
  const membersQuery = useAsync(() => merchantApi.listMembers(), []);
  const auditQuery = useAsync(
    () => merchantApi.listAuditLogs({ page: auditPage, limit: 15 }),
    [auditPage]
  );

  const [bizForm, setBizForm] = useState({
    businessName: '',
    businessEmail: '',
    website: '',
    defaultCurrency: 'INR',
    webhookUrl: '',
  });
  const [bizError, setBizError] = useState<string | null>(null);
  const [savingBiz, setSavingBiz] = useState(false);

  const [memberModal, setMemberModal] = useState(false);
  const [memberForm, setMemberForm] = useState({
    fullName: '',
    email: '',
    password: '',
    role: 'DEVELOPER' as 'ADMIN' | 'DEVELOPER' | 'VIEWER',
  });
  const [memberError, setMemberError] = useState<string | null>(null);
  const [addingMember, setAddingMember] = useState(false);

  useEffect(() => {
    if (merchantQuery.data) {
      setBizForm({
        businessName: merchantQuery.data.businessName,
        businessEmail: merchantQuery.data.businessEmail,
        website: merchantQuery.data.website || '',
        defaultCurrency: merchantQuery.data.defaultCurrency,
        webhookUrl: merchantQuery.data.webhookUrl || '',
      });
    }
  }, [merchantQuery.data]);

  const handleSaveBusiness = async (e: React.FormEvent) => {
    e.preventDefault();
    setBizError(null);
    setSavingBiz(true);
    try {
      await merchantApi.update({
        businessName: bizForm.businessName,
        businessEmail: bizForm.businessEmail,
        website: bizForm.website || null,
        defaultCurrency: bizForm.defaultCurrency,
        webhookUrl: bizForm.webhookUrl || null,
      });
      notify('Merchant profile updated.', 'success');
      merchantQuery.reload();
      refreshProfile();
    } catch (err) {
      setBizError(extractErrorMessage(err));
    } finally {
      setSavingBiz(false);
    }
  };

  const handleRotateSecret = async () => {
    try {
      await merchantApi.rotateWebhookSecret();
      notify('Webhook signing secret rotated.', 'success');
      merchantQuery.reload();
      auditQuery.reload();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  const handleCopySecret = async () => {
    const secret = merchantQuery.data?.webhookSecret;
    if (!secret) return;
    try {
      await navigator.clipboard.writeText(secret);
      notify('Signing secret copied to clipboard.', 'info');
    } catch {
      notify('Unable to copy signing secret.', 'error');
    }
  };

  const handleAddMember = async (e: React.FormEvent) => {
    e.preventDefault();
    setMemberError(null);
    setAddingMember(true);
    try {
      await merchantApi.addMember({
        fullName: memberForm.fullName,
        email: memberForm.email,
        password: memberForm.password || undefined,
        role: memberForm.role,
      });
      setMemberModal(false);
      setMemberForm({ fullName: '', email: '', password: '', role: 'DEVELOPER' });
      notify('Team member added.', 'success');
      membersQuery.reload();
      auditQuery.reload();
    } catch (err) {
      setMemberError(extractErrorMessage(err));
    } finally {
      setAddingMember(false);
    }
  };

  const handleRoleChange = async (
    memberId: string,
    newRole: 'ADMIN' | 'DEVELOPER' | 'VIEWER'
  ) => {
    try {
      await merchantApi.updateMemberRole(memberId, newRole);
      notify('Member role updated.', 'success');
      membersQuery.reload();
      auditQuery.reload();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  const handleRemoveMember = async (memberId: string) => {
    try {
      await merchantApi.removeMember(memberId);
      notify('Team member removed.', 'info');
      membersQuery.reload();
      auditQuery.reload();
    } catch (err) {
      notify(extractErrorMessage(err), 'error');
    }
  };

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Administration"
        title="Settings"
        description="Configure merchant profile, webhook signing secrets, team RBAC permissions, and review audit logs."
      />

      {merchantQuery.error && (
        <ErrorBanner message={merchantQuery.error} onRetry={merchantQuery.reload} />
      )}

      {/* Business Settings */}
      <section className="surface-panel p-6">
        <h2 className="text-sm font-semibold text-slate-900 mb-4">
          Merchant Profile & Webhook Config
        </h2>

        {bizError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {bizError}
          </div>
        )}

        <form onSubmit={handleSaveBusiness} className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <FormField label="Business Name" htmlFor="set-biz-name">
            <input
              id="set-biz-name"
              type="text"
              disabled={!isAdmin}
              value={bizForm.businessName}
              onChange={(e) => setBizForm({ ...bizForm, businessName: e.target.value })}
              className={inputClassName}
            />
          </FormField>

          <FormField label="Business Email" htmlFor="set-biz-email">
            <input
              id="set-biz-email"
              type="email"
              disabled={!isAdmin}
              value={bizForm.businessEmail}
              onChange={(e) => setBizForm({ ...bizForm, businessEmail: e.target.value })}
              className={inputClassName}
            />
          </FormField>

          <FormField label="Website URL" htmlFor="set-biz-web">
            <input
              id="set-biz-web"
              type="url"
              disabled={!isAdmin}
              value={bizForm.website}
              onChange={(e) => setBizForm({ ...bizForm, website: e.target.value })}
              placeholder="https://example.com"
              className={inputClassName}
            />
          </FormField>

          <FormField label="Default Currency" htmlFor="set-biz-cur">
            <select
              id="set-biz-cur"
              disabled={!isAdmin}
              value={bizForm.defaultCurrency}
              onChange={(e) =>
                setBizForm({ ...bizForm, defaultCurrency: e.target.value })
              }
              className={`${selectClassName} w-full`}
            >
              <option value="INR">INR</option>
              <option value="USD">USD</option>
              <option value="EUR">EUR</option>
              <option value="GBP">GBP</option>
            </select>
          </FormField>

          <div className="sm:col-span-2">
            <FormField label="Merchant Webhook Callback URL" htmlFor="set-biz-wh">
              <input
                id="set-biz-wh"
                type="url"
                disabled={!isAdmin}
                value={bizForm.webhookUrl}
                onChange={(e) => setBizForm({ ...bizForm, webhookUrl: e.target.value })}
                placeholder="https://api.yourapp.com/webhooks/payclear"
                className={inputClassName}
              />
            </FormField>
          </div>

          <div className="sm:col-span-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t border-canvas-border">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
              <span>Signing Secret:</span>
              <code className="px-2 py-1 rounded-md bg-canvas-subtle border border-canvas-border font-mono text-slate-800">
                {merchantQuery.data?.webhookSecret || '••••••••'}
              </code>
              {merchantQuery.data?.webhookSecret && (
                <button
                  type="button"
                  onClick={handleCopySecret}
                  className="inline-flex items-center gap-1 text-slate-600 hover:text-slate-900 font-medium"
                >
                  <Copy className="w-3 h-3" /> Copy
                </button>
              )}
              {isAdmin && (
                <button
                  type="button"
                  onClick={handleRotateSecret}
                  className="inline-flex items-center gap-1 text-accent-700 hover:underline font-medium"
                >
                  <KeyRound className="w-3 h-3" /> Rotate
                </button>
              )}
            </div>

            {isAdmin && (
              <button type="submit" disabled={savingBiz} className={primaryButtonClassName}>
                {savingBiz ? 'Saving...' : 'Save Settings'}
              </button>
            )}
          </div>
        </form>
      </section>

      {/* Team Members */}
      <DataTable
        headerSlot={
          <div className="px-5 py-4 flex items-center justify-between gap-4">
            <div>
              <h2 className="text-sm font-semibold text-slate-900">Team & Role Access</h2>
              <p className="text-xs text-slate-500">
                Roles: OWNER, ADMIN, DEVELOPER, VIEWER
              </p>
            </div>
            {isAdmin && (
              <button
                type="button"
                onClick={() => {
                  setMemberError(null);
                  setMemberModal(true);
                }}
                className={primaryButtonClassName}
              >
                <Plus className="w-3.5 h-3.5" /> Add Member
              </button>
            )}
          </div>
        }
        headers={[
          { label: 'Member' },
          { label: 'Role' },
          { label: 'Last Login' },
          { label: 'Action', align: 'right' },
        ]}
        loading={membersQuery.loading}
        isEmpty={!membersQuery.data || membersQuery.data.length === 0}
      >
        {membersQuery.data?.map((m) => (
          <tr key={m.id} className="hover:bg-canvas-subtle">
            <td className="py-3.5 px-4 sm:px-5">
              <div className="font-medium text-slate-900">{m.user.fullName}</div>
              <div className="text-[11px] text-slate-500">{m.user.email}</div>
            </td>
            <td className="py-3.5 px-4 sm:px-5 whitespace-nowrap">
              {m.role === 'OWNER' || !isAdmin ? (
                <span className="text-xs font-medium text-slate-600">
                  {m.role}
                </span>
              ) : (
                <select
                  aria-label={`Role for ${m.user.fullName}`}
                  value={m.role}
                  onChange={(e) => handleRoleChange(m.id, e.target.value as any)}
                  className={selectClassName}
                >
                  {role === 'OWNER' && <option value="ADMIN">ADMIN</option>}
                  <option value="DEVELOPER">DEVELOPER</option>
                  <option value="VIEWER">VIEWER</option>
                </select>
              )}
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-slate-500 whitespace-nowrap">
              {formatDateTime(m.user.lastLoginAt)}
            </td>
            <td className="py-3.5 px-4 sm:px-5 text-right whitespace-nowrap">
              {isAdmin && m.role !== 'OWNER' && (
                <button
                  type="button"
                  onClick={() => handleRemoveMember(m.id)}
                  className="text-rose-600 hover:text-rose-700 inline-flex items-center gap-1 text-xs font-medium"
                >
                  <Trash2 className="w-3.5 h-3.5" /> Remove
                </button>
              )}
            </td>
          </tr>
        ))}
      </DataTable>

      {/* Audit Logs */}
      <DataTable
        headerSlot={
          <div className="px-5 py-4">
            <h2 className="text-sm font-semibold text-slate-900">Security Audit Log</h2>
          </div>
        }
        headers={[
          { label: 'Action' },
          { label: 'Resource' },
          { label: 'Actor' },
          { label: 'Timestamp' },
        ]}
        loading={auditQuery.loading}
        isEmpty={!auditQuery.data || auditQuery.data.items.length === 0}
        pagination={auditQuery.data?.pagination}
        onPageChange={setAuditPage}
      >
        {auditQuery.data?.items.map((log) => (
          <tr key={log.id} className="hover:bg-canvas-subtle">
            <td className="py-3 px-4 sm:px-5 font-mono text-xs font-medium text-slate-800 whitespace-nowrap">
              {log.action}
            </td>
            <td className="py-3 px-4 sm:px-5 text-slate-600 whitespace-nowrap">
              {log.resourceType}{' '}
              {log.resourceId ? `(${log.resourceId.slice(0, 8)})` : ''}
            </td>
            <td className="py-3 px-4 sm:px-5 text-slate-600">
              {log.user?.email || 'System'}
            </td>
            <td className="py-3 px-4 sm:px-5 text-slate-500 whitespace-nowrap">
              {formatDateTime(log.createdAt)}
            </td>
          </tr>
        ))}
      </DataTable>

      <Modal
        open={memberModal}
        onClose={() => setMemberModal(false)}
        title="Add Team Member"
      >
        {memberError && (
          <div className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700">
            {memberError}
          </div>
        )}
        <form onSubmit={handleAddMember} className="space-y-4">
          <FormField label="Full Name" htmlFor="mem-name">
            <input
              id="mem-name"
              type="text"
              required
              value={memberForm.fullName}
              onChange={(e) => setMemberForm({ ...memberForm, fullName: e.target.value })}
              className={inputClassName}
            />
          </FormField>
          <FormField label="Email" htmlFor="mem-email">
            <input
              id="mem-email"
              type="email"
              required
              value={memberForm.email}
              onChange={(e) => setMemberForm({ ...memberForm, email: e.target.value })}
              className={inputClassName}
            />
          </FormField>
          <FormField
            label="Initial Password (for new user)"
            htmlFor="mem-pass"
            hint="Minimum 8 characters if creating a new user."
          >
            <input
              id="mem-pass"
              type="password"
              minLength={8}
              value={memberForm.password}
              onChange={(e) => setMemberForm({ ...memberForm, password: e.target.value })}
              placeholder="Min 8 characters"
              className={inputClassName}
            />
          </FormField>
          <FormField label="Role" htmlFor="mem-role">
            <select
              id="mem-role"
              value={memberForm.role}
              onChange={(e) =>
                setMemberForm({ ...memberForm, role: e.target.value as any })
              }
              className={`${selectClassName} w-full`}
            >
              {role === 'OWNER' && <option value="ADMIN">ADMIN</option>}
              <option value="DEVELOPER">DEVELOPER</option>
              <option value="VIEWER">VIEWER</option>
            </select>
          </FormField>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMemberModal(false)}
              className={secondaryButtonClassName}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={addingMember}
              className={primaryButtonClassName}
            >
              {addingMember ? 'Adding...' : 'Add Member'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
