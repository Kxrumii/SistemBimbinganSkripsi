import type { ReactNode } from 'react';
import { AlertTriangle, CheckCircle2, Info, XCircle, type LucideIcon } from 'lucide-react';
import { cn } from '../../lib/utils';

export type AlertTone = 'info' | 'success' | 'warning' | 'danger';

const TONE: Record<AlertTone, { box: string; icon: LucideIcon; iconClass: string }> = {
  info: { box: 'bg-sky-50 border-sky-100 text-sky-900', icon: Info, iconClass: 'text-sky-600' },
  success: { box: 'bg-emerald-50 border-emerald-100 text-emerald-900', icon: CheckCircle2, iconClass: 'text-emerald-600' },
  warning: { box: 'bg-amber-50 border-amber-100 text-amber-900', icon: AlertTriangle, iconClass: 'text-amber-600' },
  danger: { box: 'bg-rose-50 border-rose-100 text-rose-900', icon: XCircle, iconClass: 'text-rose-600' },
};

export interface AlertProps {
  tone?: AlertTone;
  title?: ReactNode;
  children?: ReactNode;
  /** Ganti ikon bawaan tone. */
  icon?: LucideIcon;
  /** Tombol/tautan di kanan (desktop) atau bawah (mobile). */
  action?: ReactNode;
  /** `alert` untuk error yang perlu segera dibaca; `status` untuk informasi. */
  role?: 'alert' | 'status';
  className?: string;
}

/** Pesan di dalam halaman/panel: info, sukses menetap, peringatan, atau error. Sukses sesaat memakai toast. */
export function Alert({ tone = 'info', title, children, icon, action, role, className }: AlertProps) {
  const config = TONE[tone];
  const Icon = icon ?? config.icon;
  return (
    <div
      role={role ?? (tone === 'danger' ? 'alert' : 'status')}
      className={cn('flex flex-col gap-3 rounded-2xl border p-4 text-sm sm:flex-row sm:items-start', config.box, className)}
    >
      <div className="flex flex-1 items-start gap-3 min-w-0">
        <Icon size={18} className={cn('mt-0.5 shrink-0', config.iconClass)} aria-hidden="true" />
        <div className="min-w-0 flex-1 wrap-break-word">
          {title && <p className="font-semibold">{title}</p>}
          {children && <div className={cn('leading-relaxed', title && 'mt-1')}>{children}</div>}
        </div>
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2 pl-7 sm:pl-0">{action}</div>}
    </div>
  );
}
