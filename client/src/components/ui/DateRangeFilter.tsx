import { useId } from 'react';
import { X } from 'lucide-react';
import { isDateRangeInvalid, type DateRangeValue } from '../../lib/dateRange';
import { cn } from '../../lib/utils';

export interface DateRangeFilterProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
  className?: string;
}

const dateClass =
  'h-10 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-700 transition-[border-color,box-shadow] duration-150 focus:border-primary focus:outline-none focus:ring-4 focus:ring-primary/15';

/** Filter `from`/`to` berlabel untuk daftar riwayat, dengan tombol hapus dan pesan rentang terbalik. */
export function DateRangeFilter({ value, onChange, className }: DateRangeFilterProps) {
  const fromId = useId();
  const toId = useId();
  const invalid = isDateRangeInvalid(value);
  const active = Boolean(value.from || value.to);

  return (
    <div className={cn('col-span-2 flex flex-col gap-1 md:col-span-1', className)}>
      <div className="flex items-end gap-2">
        <div className="min-w-0 flex-1 md:w-40 md:flex-none">
          <label htmlFor={fromId} className="mb-1 block text-xs font-semibold text-slate-500">
            Dari tanggal
          </label>
          <input
            id={fromId}
            type="date"
            value={value.from}
            max={value.to || undefined}
            aria-invalid={invalid}
            onChange={(event) => onChange({ ...value, from: event.target.value })}
            className={dateClass}
          />
        </div>
        <div className="min-w-0 flex-1 md:w-40 md:flex-none">
          <label htmlFor={toId} className="mb-1 block text-xs font-semibold text-slate-500">
            Sampai tanggal
          </label>
          <input
            id={toId}
            type="date"
            value={value.to}
            min={value.from || undefined}
            aria-invalid={invalid}
            onChange={(event) => onChange({ ...value, to: event.target.value })}
            className={dateClass}
          />
        </div>
        {active && (
          <button
            type="button"
            onClick={() => onChange({ from: '', to: '' })}
            aria-label="Hapus filter tanggal"
            className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-500 transition-colors hover:bg-slate-50 hover:text-slate-900"
          >
            <X size={16} />
          </button>
        )}
      </div>
      {invalid && (
        <p role="alert" className="text-xs font-medium text-rose-600">
          Tanggal awal tidak boleh setelah tanggal akhir.
        </p>
      )}
    </div>
  );
}
