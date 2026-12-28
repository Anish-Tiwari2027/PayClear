import React from 'react';
import { PaginationMeta } from '../../types';

interface DataTableProps {
  headers: Array<{ label: string; align?: 'left' | 'right' }>;
  loading?: boolean;
  isEmpty?: boolean;
  emptyState?: React.ReactNode;
  pagination?: PaginationMeta;
  onPageChange?: (page: number) => void;
  children: React.ReactNode;
  headerSlot?: React.ReactNode;
}

export function DataTable({
  headers,
  loading = false,
  isEmpty = false,
  emptyState,
  pagination,
  onPageChange,
  children,
  headerSlot,
}: DataTableProps) {
  return (
    <div className="surface-panel overflow-hidden min-w-0">
      {headerSlot}
      <div className="w-full overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead>
            <tr className="bg-canvas-subtle text-xs font-medium text-slate-600">
              {headers.map((h) => (
                <th
                  key={h.label}
                  className={`py-3 px-4 sm:px-5 whitespace-nowrap ${
                    h.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {h.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="text-xs sm:text-[13px]">
            {loading ? (
              Array.from({ length: 5 }).map((_, idx) => (
                <tr key={idx}>
                  <td colSpan={headers.length} className="py-3.5 px-5">
                    <div className="h-4 bg-stone-100 rounded animate-pulse w-full" />
                  </td>
                </tr>
              ))
            ) : isEmpty ? (
              <tr>
                <td colSpan={headers.length} className="py-12 px-5 text-center">
                  {emptyState || (
                    <span className="text-xs text-slate-400">No records found.</span>
                  )}
                </td>
              </tr>
            ) : (
              children
            )}
          </tbody>
        </table>
      </div>

      {pagination && pagination.totalPages > 1 && onPageChange && (
        <div className="px-4 sm:px-5 py-3 bg-canvas-subtle flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-600">
          <span>
            Page <strong className="text-slate-900">{pagination.page}</strong> of{' '}
            <strong className="text-slate-900">{pagination.totalPages}</strong> (
            {pagination.total} records)
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={pagination.page <= 1}
              onClick={() => onPageChange(pagination.page - 1)}
              className="px-3 py-1.5 rounded-lg border border-canvas-border bg-white text-slate-700 font-medium hover:bg-stone-50 disabled:opacity-40 disabled:pointer-events-none"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={pagination.page >= pagination.totalPages}
              onClick={() => onPageChange(pagination.page + 1)}
              className="px-3 py-1.5 rounded-lg border border-canvas-border bg-white text-slate-700 font-medium hover:bg-stone-50 disabled:opacity-40 disabled:pointer-events-none"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
