import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, ChevronRight, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Skeleton } from './Skeleton';

export interface ActionItem {
  id: string;
  icon: LucideIcon;
  title: string;
  description?: ReactNode;
  /** Jumlah yang menunggu; butir dengan `count` 0 disembunyikan. */
  count?: number;
  to: string;
  tone?: 'warning' | 'info' | 'danger' | 'primary';
}

const TONE: Record<NonNullable<ActionItem['tone']>, string> = {
  warning: 'bg-amber-50 text-amber-600',
  info: 'bg-sky-50 text-sky-600',
  danger: 'bg-rose-50 text-rose-600',
  primary: 'bg-primary/10 text-primary',
};

export interface ActionPanelProps {
  title: string;
  description?: string;
  items: ActionItem[];
  loading?: boolean;
  /** Pesan bila tidak ada yang perlu dikerjakan. */
  emptyTitle?: string;
  emptyDescription?: string;
}

/**
 * Panel "Perlu tindakan" / "Langkah berikutnya" di dashboard: setiap butir
 * adalah tautan langsung ke tempat aksinya.
 */
export function ActionPanel({
  title,
  description,
  items,
  loading = false,
  emptyTitle = 'Tidak ada yang perlu ditindaklanjuti',
  emptyDescription = 'Semua permintaan sudah ditangani.',
}: ActionPanelProps) {
  const visible = items.filter((item) => item.count === undefined || item.count > 0);

  return (
    <section aria-labelledby="action-panel-title" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card sm:p-6">
      <div className="mb-4">
        <h2 id="action-panel-title" className="text-base font-bold text-slate-900">
          {title}
        </h2>
        {description && <p className="mt-1 text-sm text-slate-500">{description}</p>}
      </div>

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-16 w-full rounded-xl" />
          <Skeleton className="h-16 w-full rounded-xl" />
        </div>
      ) : visible.length === 0 ? (
        <div className="flex items-start gap-3 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-900">
          <CheckCircle2 size={18} className="mt-0.5 shrink-0 text-emerald-600" aria-hidden="true" />
          <div>
            <p className="font-semibold">{emptyTitle}</p>
            <p className="mt-0.5 text-emerald-800">{emptyDescription}</p>
          </div>
        </div>
      ) : (
        <ul className="divide-y divide-slate-100 overflow-hidden rounded-xl border border-slate-100">
          {visible.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.id}>
                <Link
                  to={item.to}
                  className="group flex items-center gap-3 bg-white p-3 transition-colors duration-150 hover:bg-slate-50 focus-visible:bg-slate-50 sm:gap-4 sm:p-4"
                >
                  <span className={cn('flex h-10 w-10 shrink-0 items-center justify-center rounded-xl', TONE[item.tone ?? 'warning'])}>
                    <Icon size={18} aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-sm font-semibold text-slate-900">{item.title}</span>
                    {item.description && <span className="mt-0.5 block text-xs text-slate-500 sm:text-sm">{item.description}</span>}
                  </span>
                  {item.count !== undefined && (
                    <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-sm font-bold text-amber-800">{item.count}</span>
                  )}
                  <ChevronRight
                    size={18}
                    className="shrink-0 text-slate-400 transition-transform duration-150 group-hover:translate-x-0.5"
                    aria-hidden="true"
                  />
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
