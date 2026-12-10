import type { ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { cn } from '../../lib/utils';

export interface PageHeaderProps {
  title: string;
  description?: ReactNode;
  eyebrow?: string;
  /** Tombol aksi utama halaman (mis. "Ajukan Jadwal"). */
  actions?: ReactNode;
  /** Tautan kembali ke halaman asal. */
  back?: { to: string; label: string };
  className?: string;
}

export function PageHeader({ title, description, eyebrow, actions, back, className }: PageHeaderProps) {
  return (
    <header className={cn('flex flex-col gap-4 md:flex-row md:items-end md:justify-between', className)}>
      <div className="min-w-0">
        {back && (
          <Link
            to={back.to}
            className="-ml-2 mb-2 inline-flex min-h-10 items-center gap-1.5 rounded-lg px-2 text-sm font-semibold text-slate-500 transition-colors hover:text-primary"
          >
            <ArrowLeft size={16} aria-hidden="true" /> {back.label}
          </Link>
        )}
        {eyebrow && (
          <div className="mb-1.5 flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
            <span className="text-xs font-bold uppercase tracking-wider text-primary">{eyebrow}</span>
          </div>
        )}
        <h1 className="text-2xl font-extrabold tracking-tight text-slate-900 sm:text-3xl wrap-break-word">{title}</h1>
        {description && <div className="mt-1.5 max-w-2xl text-sm text-slate-500">{description}</div>}
      </div>

      {actions && <div className="flex flex-wrap items-center gap-2 [&>*]:flex-1 sm:[&>*]:flex-none">{actions}</div>}
    </header>
  );
}
