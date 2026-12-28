import React from 'react';
import { Search } from 'lucide-react';

interface FilterBarProps {
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  searchPlaceholder?: string;
  children?: React.ReactNode;
}

export function FilterBar({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Search...',
  children,
}: FilterBarProps) {
  return (
    <div className="surface-panel p-3.5 sm:p-4 flex flex-col md:flex-row md:items-center gap-3">
      {onSearchChange !== undefined && (
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={searchValue ?? ''}
            onChange={(e) => onSearchChange(e.target.value)}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-transparent bg-canvas-subtle text-sm text-slate-900 placeholder:text-slate-400 focus:bg-white focus:border-accent-600 transition-colors"
          />
        </div>
      )}
      {children && (
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">{children}</div>
      )}
    </div>
  );
}
