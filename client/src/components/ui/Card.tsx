import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export interface CardProps {
  title?: string;
  description?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  /** Tanpa padding isi (mis. daftar yang menempel ke tepi). */
  flush?: boolean;
}

export function Card({ title, description, actions, children, className, flush = false }: CardProps) {
  return (
    <section className={cn('rounded-2xl border border-slate-200 bg-white shadow-card', !flush && 'p-4 sm:p-6', className)}>
      {(title || actions) && (
        <div className={cn('mb-4 flex flex-wrap items-start justify-between gap-3', flush && 'px-4 pt-4 sm:px-6 sm:pt-6')}>
          <div className="min-w-0">
            {title && <h2 className="text-base font-bold text-slate-900">{title}</h2>}
            {description && <div className="mt-1 text-sm text-slate-500">{description}</div>}
          </div>
          {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
        </div>
      )}
      {children}
    </section>
  );
}
