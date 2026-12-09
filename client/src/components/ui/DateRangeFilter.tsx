import { isDateRangeInvalid, type DateRangeValue } from '../../lib/dateRange';
import { Button } from './Button';
import { Input } from './FormField';

export interface DateRangeFilterProps {
  value: DateRangeValue;
  onChange: (value: DateRangeValue) => void;
}

/** Filter `from`/`to` untuk daftar riwayat, dengan tombol hapus dan pesan rentang terbalik. */
export function DateRangeFilter({ value, onChange }: DateRangeFilterProps) {
  return (
    <div className="mb-4">
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <Input
          label="Dari tanggal"
          type="date"
          value={value.from}
          max={value.to || undefined}
          onChange={(event) => onChange({ ...value, from: event.target.value })}
          className="sm:w-44"
        />
        <Input
          label="Sampai tanggal"
          type="date"
          value={value.to}
          min={value.from || undefined}
          onChange={(event) => onChange({ ...value, to: event.target.value })}
          className="sm:w-44"
        />
        {(value.from || value.to) && (
          <Button variant="secondary" size="sm" onClick={() => onChange({ from: '', to: '' })} className="sm:mb-1.5">
            Hapus filter
          </Button>
        )}
      </div>
      {isDateRangeInvalid(value) && (
        <p role="alert" className="text-sm font-medium text-rose-600 mt-3">
          Tanggal awal tidak boleh setelah tanggal akhir.
        </p>
      )}
    </div>
  );
}
