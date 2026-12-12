import { cn } from '../../lib/utils';

/** Placeholder bentuk konten selama memuat. */
export function Skeleton({ className }: { className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        'block rounded-lg bg-[linear-gradient(90deg,#f1f5f9_0%,#e2e8f0_40%,#f1f5f9_80%)] bg-[length:200%_100%] animate-shimmer',
        className,
      )}
    />
  );
}

/** Kerangka daftar/tabel: `rows` baris dengan beberapa garis. */
export function ListSkeleton({ rows = 4, label = 'Memuat data...' }: { rows?: number; label?: string }) {
  return (
    <div role="status" aria-live="polite" className="space-y-3">
      <span className="sr-only">{label}</span>
      {Array.from({ length: rows }, (_, index) => (
        <div key={index} className="flex items-center gap-4 rounded-2xl border border-slate-100 p-4">
          <Skeleton className="h-10 w-10 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-3.5 w-2/5" />
            <Skeleton className="h-3 w-3/4" />
          </div>
          <Skeleton className="hidden h-6 w-20 rounded-full sm:block" />
        </div>
      ))}
    </div>
  );
}
