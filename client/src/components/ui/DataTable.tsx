import type { ReactNode } from 'react';
import { EmptyState } from './EmptyState';
import { Skeleton } from './Skeleton';
import { cn } from '../../lib/utils';

export interface DataTableColumn<T> {
  key: string;
  header: string;
  render?: (row: T) => ReactNode;
  /** Kelas sel tabel (desktop), mis. lebar minimum kolom judul. */
  className?: string;
  /**
   * Tampilan kartu di layar kecil:
   * - `title`: baris utama kartu, tanpa label;
   * - `meta` (default): pasangan label–nilai;
   * - `actions`: tombol di bagian bawah kartu, selebar kartu;
   * - `hidden`: tidak ditampilkan di kartu.
   */
  mobile?: 'title' | 'meta' | 'actions' | 'hidden';
  /** Label di kartu bila berbeda dari `header`. */
  mobileLabel?: string;
  align?: 'left' | 'right';
}

export interface DataTableProps<T> {
  columns: DataTableColumn<T>[];
  rows: T[];
  getRowKey?: (row: T, index: number) => string;
  emptyMessage?: string;
  emptyDescription?: string;
  emptyAction?: ReactNode;
  /** Ringkasan tabel untuk pembaca layar. */
  caption?: string;
  loading?: boolean;
  className?: string;
}

function cellValue<T>(column: DataTableColumn<T>, row: T): ReactNode {
  if (column.render) return column.render(row);
  const value = (row as Record<string, unknown>)[column.key];
  return value != null && value !== '' ? String(value) : '—';
}

/**
 * Tabel di ≥768 px; daftar kartu berlabel di layar kecil, sehingga tidak ada
 * scroll menyamping dan tombol aksi selalu terlihat.
 */
export function DataTable<T>({
  columns,
  rows,
  getRowKey,
  emptyMessage = 'Belum ada data.',
  emptyDescription,
  emptyAction,
  caption,
  loading = false,
  className,
}: DataTableProps<T>) {
  if (loading && rows.length === 0) {
    return (
      <div role="status" className={cn('space-y-3', className)}>
        <span className="sr-only">Memuat data...</span>
        {Array.from({ length: 4 }, (_, index) => (
          <div key={index} className="flex items-center gap-4 border-b border-slate-100 py-3">
            <Skeleton className="h-4 w-1/4" />
            <Skeleton className="h-4 flex-1" />
            <Skeleton className="hidden h-6 w-24 rounded-full md:block" />
          </div>
        ))}
      </div>
    );
  }

  if (rows.length === 0) {
    return <EmptyState title={emptyMessage} description={emptyDescription} action={emptyAction} className={className} />;
  }

  const keyOf = (row: T, index: number) => getRowKey?.(row, index) ?? String(index);
  const titleColumns = columns.filter((column) => column.mobile === 'title');
  const metaColumns = columns.filter((column) => (column.mobile ?? 'meta') === 'meta');
  const actionColumns = columns.filter((column) => column.mobile === 'actions');

  return (
    <div className={cn('transition-opacity duration-150', loading && 'opacity-60', className)} aria-busy={loading || undefined}>
      {/* Mobile: kartu */}
      <ul className="flex flex-col gap-3 md:hidden" aria-label={caption}>
        {rows.map((row, index) => (
          <li key={keyOf(row, index)} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card">
            {titleColumns.length > 0 && (
              <div className="mb-3 space-y-1 text-sm text-slate-700 wrap-break-word">
                {titleColumns.map((column) => (
                  <div key={column.key}>{cellValue(column, row)}</div>
                ))}
              </div>
            )}
            {metaColumns.length > 0 && (
              <dl className="grid grid-cols-[minmax(0,7.5rem)_minmax(0,1fr)] gap-x-3 gap-y-2 text-sm">
                {metaColumns.map((column) => (
                  <div key={column.key} className="contents">
                    <dt className="text-xs font-semibold text-slate-500 pt-0.5">{column.mobileLabel ?? column.header}</dt>
                    <dd className="min-w-0 text-slate-700 wrap-break-word">{cellValue(column, row)}</dd>
                  </div>
                ))}
              </dl>
            )}
            {actionColumns.length > 0 && (
              <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-3 [&>*]:flex-1 [&_a]:flex-1 [&_button]:flex-1">
                {actionColumns.map((column) => (
                  <div key={column.key} className="flex flex-1 flex-wrap gap-2">
                    {cellValue(column, row)}
                  </div>
                ))}
              </div>
            )}
          </li>
        ))}
      </ul>

      {/* Desktop: tabel */}
      <div className="hidden overflow-x-auto md:block">
        <table className="w-full text-left">
          {caption && <caption className="sr-only">{caption}</caption>}
          <thead className="border-b border-slate-200 text-xs uppercase tracking-wider text-slate-500">
            <tr>
              {columns.map((column) => (
                <th
                  key={column.key}
                  scope="col"
                  className={cn('px-4 py-3 font-semibold first:pl-1 last:pr-1', column.align === 'right' && 'text-right')}
                >
                  {column.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {rows.map((row, index) => (
              <tr key={keyOf(row, index)} className="align-top transition-colors duration-150 hover:bg-slate-50/70">
                {columns.map((column) => (
                  <td
                    key={column.key}
                    className={cn(
                      'px-4 py-4 text-sm text-slate-600 first:pl-1 last:pr-1',
                      column.align === 'right' && 'text-right',
                      column.className,
                    )}
                  >
                    {cellValue(column, row)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
