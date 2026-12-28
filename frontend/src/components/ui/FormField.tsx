import React from 'react';

interface FormFieldProps {
  label: string;
  htmlFor?: string;
  hint?: string;
  error?: string;
  children: React.ReactNode;
}

export function FormField({
  label,
  htmlFor,
  hint,
  error,
  children,
}: FormFieldProps) {
  return (
    <div>
      <label
        htmlFor={htmlFor}
        className="block text-xs font-medium text-slate-700 mb-1.5"
      >
        {label}
      </label>
      {children}
      {hint && !error && <p className="mt-1 text-[11px] text-slate-500">{hint}</p>}
      {error && <p className="mt-1 text-[11px] text-rose-600">{error}</p>}
    </div>
  );
}

export const inputClassName =
  'w-full px-3 py-2 rounded-lg border border-canvas-border bg-white text-sm text-slate-900 placeholder:text-slate-400 focus:border-accent-600 disabled:bg-canvas-subtle disabled:text-slate-500 transition-colors';

export const selectClassName =
  'px-3 py-2 rounded-lg border border-canvas-border bg-white text-xs sm:text-sm text-slate-800 focus:border-accent-600 disabled:bg-canvas-subtle disabled:text-slate-500 transition-colors';

export const primaryButtonClassName =
  'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-accent-600 hover:bg-accent-700 text-white text-xs sm:text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none';

export const secondaryButtonClassName =
  'inline-flex items-center justify-center gap-2 px-4 py-2 rounded-lg border border-canvas-border bg-white hover:bg-canvas-subtle text-slate-700 text-xs sm:text-sm font-medium transition-colors disabled:opacity-50 disabled:pointer-events-none';
