import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  FormField,
  inputClassName,
  primaryButtonClassName,
  selectClassName,
} from '../components/ui/FormField';
import { extractErrorMessage } from '../utils/format';

export function RegisterPage() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [form, setForm] = useState({
    fullName: '',
    email: '',
    password: '',
    businessName: '',
    defaultCurrency: 'INR',
  });
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await register(form);
      navigate('/');
    } catch (err) {
      setError(extractErrorMessage(err, 'Registration failed'));
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex bg-canvas">
      <div className="hidden lg:flex lg:w-5/12 bg-ink-900 text-white p-12 flex-col justify-between border-r border-ink-700">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-lg bg-accent-600 flex items-center justify-center text-white">
            <Activity className="w-5 h-5" />
          </div>
          <span className="text-lg font-semibold">PayClear</span>
        </div>

        <div className="space-y-4 max-w-md">
          <p className="text-sm font-medium text-accent-300">
            Merchant Onboarding
          </p>
          <h1 className="text-3xl font-semibold leading-tight">
            Launch your isolated merchant workspace in seconds.
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Every workspace comes with a dedicated webhook signing secret, customer
            directory, Razorpay test checkout, and role-based team controls.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-accent-400" />
          <span>Strict merchant-scoped data isolation</span>
        </div>
      </div>

      <div className="flex-1 flex items-center justify-center px-4 py-12">
        <div className="w-full max-w-md surface-panel p-8">
          <div className="flex items-center gap-2.5 mb-6 lg:hidden">
            <div className="w-8 h-8 rounded-lg bg-accent-600 flex items-center justify-center text-white">
              <Activity className="w-4 h-4" />
            </div>
            <span className="text-base font-semibold text-slate-900">PayClear</span>
          </div>

          <h2 className="text-xl font-semibold text-slate-900">Create merchant account</h2>
          <p className="text-sm text-slate-500 mt-1">
            Set up your business profile and owner credentials.
          </p>

          {error && (
            <div
              role="alert"
              className="mt-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"
            >
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <FormField label="Full Name" htmlFor="reg-name">
              <input
                id="reg-name"
                type="text"
                required
                value={form.fullName}
                onChange={(e) => setForm({ ...form, fullName: e.target.value })}
                placeholder="Aarav Mehta"
                className={inputClassName}
              />
            </FormField>

            <FormField label="Business Name" htmlFor="reg-biz">
              <input
                id="reg-biz"
                type="text"
                required
                value={form.businessName}
                onChange={(e) => setForm({ ...form, businessName: e.target.value })}
                placeholder="Acme Technologies Pvt Ltd"
                className={inputClassName}
              />
            </FormField>

            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <FormField label="Work Email" htmlFor="reg-email">
                  <input
                    id="reg-email"
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="you@business.com"
                    className={inputClassName}
                  />
                </FormField>
              </div>
              <FormField label="Currency" htmlFor="reg-cur">
                <select
                  id="reg-cur"
                  value={form.defaultCurrency}
                  onChange={(e) => setForm({ ...form, defaultCurrency: e.target.value })}
                  className={`${selectClassName} w-full`}
                >
                  <option value="INR">INR</option>
                  <option value="USD">USD</option>
                  <option value="EUR">EUR</option>
                  <option value="GBP">GBP</option>
                </select>
              </FormField>
            </div>

            <FormField label="Password (min 8 chars)" htmlFor="reg-pass">
              <input
                id="reg-pass"
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="••••••••"
                className={inputClassName}
              />
            </FormField>

            <button
              type="submit"
              disabled={submitting}
              className={`${primaryButtonClassName} w-full py-2.5`}
            >
              {submitting ? 'Creating workspace...' : 'Create account'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            Already have an account?{' '}
            <Link
              to="/login"
              className="font-medium text-accent-700 hover:text-accent-800"
            >
              Sign in
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
