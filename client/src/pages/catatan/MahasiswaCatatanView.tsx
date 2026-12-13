import { Link } from 'react-router-dom';
import { MessageSquare, UploadCloud } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { useApiData } from '../../hooks/useApiData';
import { buttonClassName } from '../../lib/buttonStyles';
import { fetchDashboardSummary } from '../../lib/monitoringApi';
import { NotesHistory } from './NotesHistory';

/** Akhiri kalimat dengan titik tanpa menggandakan titik gelar, mis. "M.Kom.". */
function withPeriod(text: string): string {
  return text.endsWith('.') ? text : `${text}.`;
}

/** Mahasiswa hanya membaca catatan pada skripsinya sendiri (RBAC-04). */
export function MahasiswaCatatanView() {
  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const thesis = summaryHook.data?.role === 'MAHASISWA' ? summaryHook.data.thesis : null;
  const canUpload = thesis?.status === 'ACTIVE' && Boolean(thesis.supervisorName);

  const header = (
    <PageHeader
      eyebrow="Bimbingan"
      title="Catatan Dosen"
      description={`Instruksi dan umpan balik dari ${withPeriod(thesis?.supervisorName ?? 'dosen pembimbing')} Ralat muncul sebagai koreksi yang merujuk catatan sebelumnya.`}
      actions={
        canUpload && (
          <Link to="/app/revisi?open=upload" className={buttonClassName('outline')}>
            <UploadCloud size={16} aria-hidden="true" /> Unggah Revisi
          </Link>
        )
      }
    />
  );

  let body;
  if (summaryHook.error) body = <ErrorState message={summaryHook.error} onRetry={summaryHook.reload} />;
  else if (summaryHook.loading) body = <ListSkeleton rows={3} label="Memuat catatan..." />;
  else if (!thesis)
    body = (
      <EmptyState
        icon={MessageSquare}
        title="Belum ada skripsi"
        description="Catatan dosen tampil setelah judul disetujui dan pembimbing ditetapkan."
        action={
          <Link to="/app/judul" className={buttonClassName('primary')}>
            Ke Pengajuan Judul
          </Link>
        }
      />
    );
  else
    body = (
      <NotesHistory
        thesisId={thesis.id}
        emptyDescription="Catatan muncul di sini setelah pembimbing menulisnya, biasanya setelah sesi bimbingan atau pemeriksaan berkas."
      />
    );

  return (
    <PageContainer>
      {header}
      {body}
    </PageContainer>
  );
}
