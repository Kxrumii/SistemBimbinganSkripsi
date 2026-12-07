import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export interface PageHeaderProps {
  title: string;
  description?: string;
  eyebrow?: string;
  actions?: ReactNode;
  className?: string;
}

export function PageHeader({ title, description, eyebrow, actions, className }: PageHeaderProps) {
  return (
    <header
      className={cn(
        'flex flex-col md:flex-row items-start md:items-end justify-between gap-4 sm:gap-6 pb-5 sm:pb-6 border-b border-slate-200',
        className,
      )}
    >
      <div>
        {eyebrow && (
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary" aria-hidden="true" />
            <span className="text-xs font-bold tracking-wider uppercase text-primary">{eyebrow}</span>
          </div>
        )}
        <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">{title}</h1>
        {description && <p className="text-sm text-slate-500 mt-1 max-w-2xl">{description}</p>}
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2 sm:gap-3 w-full md:w-auto">{actions}</div>}
    </header>
  );
}
