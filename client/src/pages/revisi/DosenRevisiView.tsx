import { Link } from 'react-router-dom';
import { MessageSquarePlus, Users } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { buttonClassName } from '../../lib/buttonStyles';
import { ThesisPicker } from '../bimbingan/ThesisPicker';
import { useSupervisedThesis } from '../bimbingan/useSupervisedThesis';
import { RevisionHistory } from './RevisionHistory';
import { useLatestRevisionVersion } from './useLatestRevisionVersion';

export function DosenRevisiView() {
  const { list, theses, thesis, select, missingRequested } = useSupervisedThesis();
  const latestVersion = useLatestRevisionVersion(thesis?.id ?? null);

  const header = (
    <PageHeader
      eyebrow="Dokumen"
      title="Berkas Revisi"
      description="Unduh naskah revisi mahasiswa bimbingan, lalu tulis catatan atas versi yang diperiksa."
      actions={
        thesis?.status === 'ACTIVE' && (
          <Link to={`/app/catatan?thesis=${thesis.id}&open=new`} className={buttonClassName('primary')}>
            <MessageSquarePlus size={16} aria-hidden="true" /> Tulis Catatan
          </Link>
        )
      }
    />
  );

  if (list.error) {
    return (
      <PageContainer>
        {header}
        <ErrorState message={list.error} onRetry={list.reload} />
      </PageContainer>
    );
  }
  if (list.loading) {
    return (
      <PageContainer>
        {header}
        <ListSkeleton rows={3} label="Memuat mahasiswa bimbingan..." />
      </PageContainer>
    );
  }
  if (!thesis) {
    return (
      <PageContainer>
        {header}
        <EmptyState
          icon={Users}
          title="Belum ada mahasiswa bimbingan"
          description="Riwayat revisi tampil setelah admin prodi menetapkan Anda sebagai pembimbing."
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {header}
      <ThesisPicker theses={theses} value={thesis} onChange={select} missingRequested={missingRequested} />
      {thesis.status !== 'ACTIVE' && (
        <Alert tone="info">
          Skripsi sudah {thesis.status === 'COMPLETED' ? 'selesai' : 'dihentikan'}. Riwayat tetap dapat dilihat dan diunduh.
        </Alert>
      )}
      <RevisionHistory
        key={thesis.id}
        thesisId={thesis.id}
        latestVersion={latestVersion}
        emptyDescription="Mahasiswa ini belum mengunggah berkas revisi."
      />
    </PageContainer>
  );
}
