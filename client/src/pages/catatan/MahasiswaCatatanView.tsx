import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useApiData } from '../../hooks/useApiData';
import { fetchDashboardSummary } from '../../lib/monitoringApi';
import { NotesHistory } from './NotesHistory';

/** Mahasiswa hanya membaca catatan pada skripsinya sendiri (RBAC-04). */
export function MahasiswaCatatanView() {
  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const thesis = summaryHook.data?.role === 'MAHASISWA' ? summaryHook.data.thesis : null;

  const header = (
    <PageHeader
      eyebrow="Audit & Catatan Append-Only"
      title="Catatan Dosen Pembimbing"
      description={`Baca instruksi dan umpan balik dari ${thesis?.supervisorName ?? 'dosen pembimbing'}. Catatan tidak dapat diubah; koreksi muncul sebagai entri baru yang merujuk catatan sebelumnya.`}
    />
  );

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-5xl mx-auto">
      {header}

      {summaryHook.loading ? (
        <LoadingState label="Memuat catatan..." />
      ) : summaryHook.error ? (
        <ErrorState message={summaryHook.error} onRetry={summaryHook.reload} />
      ) : !thesis ? (
        <EmptyState
          title="Belum ada skripsi"
          description="Catatan dosen tampil setelah judul disetujui dan pembimbing ditetapkan."
        />
      ) : (
        <NotesHistory
          thesisId={thesis.id}
          emptyDescription="Dosen pembimbing belum menulis catatan untuk skripsi Anda."
        />
      )}
    </div>
  );
}
