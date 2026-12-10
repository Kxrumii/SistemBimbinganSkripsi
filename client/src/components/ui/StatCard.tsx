import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ChevronRight, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';

export type StatTone = 'default' | 'success' | 'warning' | 'danger';

const ICON_TONE: Record<StatTone, string> = {
  default: 'bg-primary/10 text-primary',
  success: 'bg-emerald-50 text-emerald-600',
  warning: 'bg-amber-50 text-amber-600',
  danger: 'bg-rose-50 text-rose-600',
};

export interface StatCardProps {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  icon?: LucideIcon;
  tone?: StatTone;
  /** Kartu menjadi tautan ke halaman terkait. */
  to?: string;
}

/** Kartu angka ringkasan. Ukuran angka seragam di seluruh dashboard. */
export function StatCard({ label, value, hint, icon: Icon, tone = 'default', to }: StatCardProps) {
  const content = (
    <>
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs sm:text-sm font-semibold text-slate-500 leading-snug">{label}</span>
        {Icon && (
          <span className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-xl', ICON_TONE[tone])}>
            <Icon size={16} aria-hidden="true" />
          </span>
        )}
      </div>
      <p className="mt-3 font-heading text-2xl sm:text-3xl font-bold text-slate-900 leading-none wrap-break-word">{value}</p>
      {hint && (
        <p className="mt-2 flex items-end gap-1 text-xs text-slate-500 leading-snug">
          <span className="min-w-0 line-clamp-2 break-words">{hint}</span>
          {to && <ChevronRight size={14} className="ml-auto shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5" aria-hidden="true" />}
        </p>
      )}
    </>
  );

  const className =
    'group flex flex-col rounded-2xl border border-slate-200 bg-white p-4 sm:p-5 shadow-card';

  if (to) {
    return (
      <Link
        to={to}
        className={cn(
          className,
          'transition-[border-color,box-shadow] duration-150 hover:border-primary/30 hover:shadow-md focus-visible:ring-2 focus-visible:ring-primary/40',
        )}
      >
        {content}
      </Link>
    );
  }
  return <div className={className}>{content}</div>;
}

const COLUMNS = {
  2: 'lg:grid-cols-2',
  3: 'lg:grid-cols-3',
  4: 'lg:grid-cols-4',
  5: 'lg:grid-cols-3 xl:grid-cols-5',
} as const;

/** Grid kartu statistik: dua kolom di mobile. */
export function StatGrid({ children, columns = 4 }: { children: ReactNode; columns?: keyof typeof COLUMNS }) {
  // Di mobile, kartu terakhir yang sendirian di barisnya dibuat penuh lebar.
  return (
    <section
      className={cn(
        'grid grid-cols-2 gap-3 sm:gap-4 [&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1',
        COLUMNS[columns],
      )}
    >
      {children}
    </section>
  );
}
