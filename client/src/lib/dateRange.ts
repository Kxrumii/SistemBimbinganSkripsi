// Rentang tanggal dibaca dalam WIB, sama dengan zona waktu tampilan riwayat.
const WIB_OFFSET = '+07:00';

export interface DateRangeValue {
  from: string;
  to: string;
}

export const EMPTY_DATE_RANGE: DateRangeValue = { from: '', to: '' };

export function isDateRangeInvalid(range: DateRangeValue): boolean {
  return Boolean(range.from && range.to && range.from > range.to);
}

/** Tanggal `YYYY-MM-DD` dari input menjadi parameter `from`/`to` ISO-8601 satu hari penuh WIB. */
export function dateRangeParams(range: DateRangeValue): { from?: string; to?: string } {
  return {
    from: range.from ? `${range.from}T00:00:00${WIB_OFFSET}` : undefined,
    to: range.to ? `${range.to}T23:59:59.999${WIB_OFFSET}` : undefined,
  };
}
