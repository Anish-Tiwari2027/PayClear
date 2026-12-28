import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { Activity, ArrowLeft } from 'lucide-react';
import { authApi } from '../services/payclearApi';
import {
  FormField,
  inputClassName,
  primaryButtonClassName,
} from '../components/ui/FormField';
import { extractErrorMessage } from '../utils/format';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset' | 'done'>('request');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await authApi.forgotPassword(email);
      setMessage(res.message);
      if (res.devResetToken) {
        setToken(res.devResetToken);
      }
      setStep('reset');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      const res = await authApi.resetPassword(token, newPassword);
      setMessage(res.message);
      setStep('done');
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen flex items-center justify-center bg-canvas px-4 py-12">
      <div className="w-full max-w-md surface-panel p-8">
        <div className="flex items-center gap-2.5 mb-6">
          <div className="w-9 h-9 rounded-lg bg-accent-600 flex items-center justify-center text-white">
            <Activity className="w-5 h-5" />
          </div>
          <div>
            <h1 className="text-lg font-semibold text-slate-900">Reset Password</h1>
            <p className="text-xs text-slate-500">PayClear Account Recovery</p>
          </div>
        </div>

        {message && (
          <div className="mb-4 p-3 rounded-lg bg-accent-50 border border-accent-200 text-xs text-accent-800">
            {message}
          </div>
        )}
        {error && (
          <div
            role="alert"
            className="mb-4 p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-700"
          >
            {error}
          </div>
        )}

        {step === 'request' && (
          <form onSubmit={handleRequest} className="space-y-4">
            <p className="text-sm text-slate-600">
              Enter your registered email address to receive a password reset token.
            </p>
            <FormField label="Email Address" htmlFor="fp-email">
              <input
                id="fp-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <button
              type="submit"
              disabled={busy}
              className={`${primaryButtonClassName} w-full py-2.5`}
            >
              {busy ? 'Requesting...' : 'Send reset instructions'}
            </button>
          </form>
        )}

        {step === 'reset' && (
          <form onSubmit={handleReset} className="space-y-4">
            <FormField label="Reset Token" htmlFor="fp-token">
              <input
                id="fp-token"
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className={`${inputClassName} font-mono text-xs`}
              />
            </FormField>
            <FormField label="New Password" htmlFor="fp-pass">
              <input
                id="fp-pass"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className={inputClassName}
              />
            </FormField>
            <button
              type="submit"
              disabled={busy}
              className={`${primaryButtonClassName} w-full py-2.5`}
            >
              {busy ? 'Updating...' : 'Reset password'}
            </button>
          </form>
        )}

        {step === 'done' && (
          <Link to="/login" className={`${primaryButtonClassName} w-full py-2.5`}>
            Return to sign in
          </Link>
        )}

        <Link
          to="/login"
          className="mt-6 inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to login
        </Link>
      </div>
    </div>
  );
}
