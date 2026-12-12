import { useState, type ReactNode } from 'react';
import { MessageSquare } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { DateRangeFilter } from '../../components/ui/DateRangeFilter';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Pagination } from '../../components/ui/Pagination';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { Toolbar } from '../../components/ui/Toolbar';
import { useApiData } from '../../hooks/useApiData';
import { dateRangeParams, EMPTY_DATE_RANGE, isDateRangeInvalid, type DateRangeValue } from '../../lib/dateRange';
import { fetchThesisLecturerNotes, type NoteCorrectionTarget } from '../../lib/lecturerNotesApi';
import { CatatanTimeline } from './CatatanTimeline';

// Lima catatan per halaman agar riwayat tidak memanjang, terutama di layar sempit.
const NOTE_PAGE_SIZE = 5;

export interface NotesHistoryProps {
  thesisId: string;
  /** Naikkan setelah catatan baru disimpan agar riwayat dimuat ulang. */
  reloadKey?: number;
  emptyDescription: string;
  emptyAction?: ReactNode;
  onCorrect?: (target: NoteCorrectionTarget) => void;
}

/**
 * Riwayat catatan dosen dengan pagination server dan filter tanggal
 * `from`/`to` (api-contract §7). Dipakai halaman mahasiswa, dosen, dan admin.
 */
export function NotesHistory({ thesisId, reloadKey = 0, emptyDescription, emptyAction, onCorrect }: NotesHistoryProps) {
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

  const list = rangeInvalid ? null : listHook.data;

  let body: ReactNode;
  if (rangeInvalid) {
    body = (
      <EmptyState
        title="Rentang tanggal tidak valid"
        description="Tanggal awal harus sebelum atau sama dengan tanggal akhir."
      />
    );
  } else if (listHook.error) {
    body = <ErrorState message={listHook.error} onRetry={listHook.reload} />;
  } else if (!list) {
    body = <ListSkeleton rows={3} label="Memuat catatan..." />;
  } else if (list.data.length === 0) {
    body = (
      <EmptyState
        icon={MessageSquare}
        title={filtered ? 'Tidak ada catatan pada rentang tanggal ini' : 'Belum ada catatan'}
        description={filtered ? 'Ubah atau hapus filter tanggal.' : emptyDescription}
        action={filtered ? undefined : emptyAction}
      />
    );
  } else {
    // Saat dimuat ulang (catatan baru, pindah halaman, filter), daftar lama tetap tampil.
    body = (
      <div aria-busy={listHook.loading || undefined} className={listHook.loading ? 'opacity-60 transition-opacity duration-150' : undefined}>
        <CatatanTimeline notes={list.data} onCorrect={onCorrect} />
        <Pagination
          page={list.meta.page}
          totalPages={list.meta.totalPages}
          totalItems={list.meta.totalItems}
          onChange={setPage}
        />
      </div>
    );
  }

  return (
    <Card
      title="Riwayat Catatan"
      description={
        list ? `${list.meta.totalItems} catatan · terbaru di atas` : 'Catatan tidak diubah; ralat muncul sebagai koreksi baru.'
      }
    >
      <Toolbar className="mb-5" label="Filter riwayat catatan">
        <DateRangeFilter value={range} onChange={changeRange} />
      </Toolbar>
      {body}
    </Card>
  );
}
