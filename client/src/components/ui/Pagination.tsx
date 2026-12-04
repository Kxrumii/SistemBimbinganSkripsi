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
    <div
      className={cn(
        'flex flex-col sm:flex-row items-center justify-between gap-3 pt-4 border-t border-slate-100',
        className,
      )}
    >
      <p className="text-xs text-slate-500">
        {totalItems} data · Halaman {page} dari {totalPages}
      </p>
      <div className="flex items-center gap-2">
        <Button
          variant="outline"
          size="sm"
          disabled={page <= 1}
          onClick={() => onChange(page - 1)}
          className="gap-1"
        >
          <ChevronLeft size={14} /> Sebelumnya
        </Button>
        <Button
          variant="outline"
          size="sm"
          disabled={page >= totalPages}
          onClick={() => onChange(page + 1)}
          className="gap-1"
        >
          Berikutnya <ChevronRight size={14} />
        </Button>
      </div>
    </div>
  );
}
