import { useState } from 'react';
import { Card } from '../../components/ui/Card';
import { DateRangeFilter } from '../../components/ui/DateRangeFilter';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { LoadingState } from '../../components/ui/LoadingState';
import { Pagination } from '../../components/ui/Pagination';
import { useApiData } from '../../hooks/useApiData';
import { dateRangeParams, EMPTY_DATE_RANGE, isDateRangeInvalid, type DateRangeValue } from '../../lib/dateRange';
import { fetchThesisLecturerNotes, type LecturerNote } from '../../lib/lecturerNotesApi';
import { CatatanTimeline } from './CatatanTimeline';

// Lima catatan per halaman agar riwayat tidak memanjang, terutama di layar sempit.
const NOTE_PAGE_SIZE = 5;

export interface NotesHistoryProps {
  thesisId: string;
  /** Naikkan setelah catatan baru disimpan agar riwayat dimuat ulang. */
  reloadKey?: number;
  emptyDescription: string;
  onCorrect?: (note: LecturerNote) => void;
}

/**
 * Riwayat catatan dosen dengan pagination server dan filter tanggal
 * `from`/`to` (api-contract §7). Dipakai halaman mahasiswa, dosen, dan admin.
 */
export function NotesHistory({ thesisId, reloadKey = 0, emptyDescription, onCorrect }: NotesHistoryProps) {
  const [page, setPage] = useState(1);
  const [range, setRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);

  const rangeInvalid = isDateRangeInvalid(range);
  const filtered = Boolean(range.from || range.to);

  const listHook = useApiData(
    () =>
      rangeInvalid
        ? Promise.resolve(null)
        : fetchThesisLecturerNotes(thesisId, { page, pageSize: NOTE_PAGE_SIZE, ...dateRangeParams(range) }),
    [thesisId, page, range, rangeInvalid, reloadKey],
  );

  const changeRange = (value: DateRangeValue) => {
    setRange(value);
    setPage(1);
  };

  const list = listHook.data;
  // Saat dimuat ulang (catatan baru, pindah halaman, filter), daftar lama tetap tampil.
  const ready = !rangeInvalid && !listHook.error && list;

  return (
    <Card
      title="Riwayat Catatan"
      description="Catatan bersifat permanen. Koreksi tampil sebagai catatan baru yang merujuk catatan sebelumnya."
      actions={
        list && (
          <span className="text-xs font-semibold text-slate-500 bg-slate-100 px-3 py-1 rounded-full whitespace-nowrap">
            {list.meta.totalItems} Catatan
          </span>
        )
      }
    >
      <DateRangeFilter value={range} onChange={changeRange} />

      {!rangeInvalid && listHook.loading && !list && <LoadingState label="Memuat catatan..." />}
      {!rangeInvalid && !listHook.loading && listHook.error && (
        <ErrorState message={listHook.error} onRetry={listHook.reload} />
      )}
      {ready && list.data.length === 0 && (
        <EmptyState
          title={filtered ? 'Tidak ada catatan pada rentang tanggal ini' : 'Belum ada catatan'}
          description={filtered ? 'Ubah atau hapus filter tanggal.' : emptyDescription}
        />
      )}
      {ready && list.data.length > 0 && (
        <div aria-busy={listHook.loading} className={listHook.loading ? 'opacity-60 transition-opacity' : undefined}>
          <CatatanTimeline notes={list.data} onCorrect={onCorrect} />
          <Pagination
            page={list.meta.page}
            totalPages={list.meta.totalPages}
            totalItems={list.meta.totalItems}
            onChange={setPage}
            className="mt-6"
          />
        </div>
      )}
    </Card>
  );
}
