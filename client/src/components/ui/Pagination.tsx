import { ChevronLeft, ChevronRight } from 'lucide-react';
import { cn } from '../../lib/utils';
import { Button } from './Button';

export interface PaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  onChange: (page: number) => void;
  className?: string;
}

/** Navigasi halaman server-side: hanya tampil bila ada lebih dari satu halaman. */
export function Pagination({ page, totalPages, totalItems, onChange, className }: PaginationProps) {
  if (totalPages <= 1) return null;

  return (
    <nav
      aria-label="Navigasi halaman"
      className={cn('flex flex-col-reverse items-center justify-between gap-3 pt-4 sm:flex-row', className)}
    >
      <p className="text-xs text-slate-500" aria-live="polite">
        Halaman <span className="font-semibold text-slate-700">{page}</span> dari {totalPages} · {totalItems} data
      </p>
      <div className="flex w-full items-center gap-2 sm:w-auto">
        <Button variant="outline" disabled={page <= 1} onClick={() => onChange(page - 1)} className="flex-1 sm:flex-none">
          <ChevronLeft size={16} aria-hidden="true" /> Sebelumnya
        </Button>
        <Button variant="outline" disabled={page >= totalPages} onClick={() => onChange(page + 1)} className="flex-1 sm:flex-none">
          Berikutnya <ChevronRight size={16} aria-hidden="true" />
        </Button>
      </div>
    </nav>
  );
}
