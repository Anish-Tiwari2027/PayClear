import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Activity, Lock, Mail, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  FormField,
  inputClassName,
  primaryButtonClassName,
} from '../components/ui/FormField';
import { extractErrorMessage } from '../utils/format';

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(extractErrorMessage(err, 'Invalid email or password'));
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
            Merchant Infrastructure
          </p>
          <h1 className="text-3xl font-semibold leading-tight">
            Collect payments, automate refunds, and track recurring revenue.
          </h1>
          <p className="text-sm text-slate-400 leading-relaxed">
            Built with tenant-isolated PostgreSQL storage, idempotent payment orders,
            HMAC-verified webhooks, and BullMQ background workers.
          </p>
        </div>

        <div className="flex items-center gap-2 text-xs text-slate-400">
          <ShieldCheck className="w-4 h-4 text-accent-400" />
          <span>Role-scoped access & HTTP-only refresh token rotation</span>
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

          <h2 className="text-xl font-semibold text-slate-900">Sign in to your account</h2>
          <p className="text-sm text-slate-500 mt-1">
            Access your merchant dashboard and payment operations.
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
            <FormField label="Work Email" htmlFor="login-email">
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="founder@company.io"
                  className={`${inputClassName} pl-9`}
                />
              </div>
            </FormField>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="login-password"
                  className="block text-xs font-medium text-slate-700"
                >
                  Password
                </label>
                <Link
                  to="/forgot-password"
                  className="text-xs font-medium text-accent-700 hover:text-accent-800"
                >
                  Forgot password?
                </Link>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  id="login-password"
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className={`${inputClassName} pl-9`}
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={submitting}
              className={`${primaryButtonClassName} w-full py-2.5`}
            >
              {submitting ? 'Signing in...' : 'Sign in'}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-slate-500">
            New to PayClear?{' '}
            <Link
              to="/register"
              className="font-medium text-accent-700 hover:text-accent-800"
            >
              Create merchant account
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
