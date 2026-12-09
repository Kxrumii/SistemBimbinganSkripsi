import type { ReactNode } from 'react';
import { cn } from '../../lib/utils';

export interface ToolbarProps {
  children: ReactNode;
  /** Konten di ujung kanan (mis. jumlah hasil atau tombol reset). */
  end?: ReactNode;
  className?: string;
  /** Label grup untuk pembaca layar. */
  label?: string;
}

/**
 * Baris pencarian dan filter di bawah header halaman.
 * Mobile: cari selebar layar, filter dua kolom. Desktop: satu baris.
 */
export function Toolbar({ children, end, className, label = 'Filter daftar' }: ToolbarProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className={cn(
        'grid grid-cols-2 gap-2 sm:gap-3 md:flex md:flex-wrap md:items-end',
        '[&>*:first-child]:col-span-2 md:[&>*:first-child]:col-span-1',
        className,
      )}
    >
      {children}
      {end && <div className="col-span-2 flex items-center gap-2 md:ml-auto">{end}</div>}
    </div>
  );
}
