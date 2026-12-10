import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { FolderOpen, UploadCloud } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { useApiData } from '../../hooks/useApiData';
import { useToast } from '../../hooks/useToast';
import { buttonClassName } from '../../lib/buttonStyles';
import { fetchDashboardSummary } from '../../lib/monitoringApi';
import { RevisionHistory } from './RevisionHistory';
import { RevisionUploadSheet } from './RevisionUploadSheet';
import { useLatestRevisionVersion } from './useLatestRevisionVersion';

export function MahasiswaRevisiView() {
  const toast = useToast();
  const [searchParams, setSearchParams] = useSearchParams();
  const [uploadOpen, setUploadOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const thesis = summaryHook.data?.role === 'MAHASISWA' ? summaryHook.data.thesis : null;
  const latestVersion = useLatestRevisionVersion(thesis?.id ?? null, reloadKey);

  const writable = thesis?.status === 'ACTIVE';
  const hasSupervisor = Boolean(thesis?.supervisorName);
  const canUpload = writable && hasSupervisor;
  const nextVersion = latestVersion === null ? null : latestVersion + 1;

  useEffect(() => {
    if (searchParams.get('open') === 'upload' && canUpload) {
      setUploadOpen(true);
      setSearchParams(
        (params) => {
          params.delete('open');
          return params;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams, canUpload]);

  const uploadButton = canUpload && (
    <Button onClick={() => setUploadOpen(true)}>
      <UploadCloud size={16} aria-hidden="true" /> Unggah Revisi
    </Button>
  );

  const header = (
    <PageHeader
      eyebrow="Dokumen"
      title="Berkas Revisi"
      description="Unggah naskah revisi untuk diperiksa pembimbing. Setiap unggahan menjadi versi baru."
      actions={uploadButton}
    />
  );

  if (summaryHook.error) {
    return (
      <PageContainer>
        {header}
        <ErrorState message={summaryHook.error} onRetry={summaryHook.reload} />
      </PageContainer>
    );
  }
  if (summaryHook.loading) {
    return (
      <PageContainer>
        {header}
        <ListSkeleton rows={3} label="Memuat berkas revisi..." />
      </PageContainer>
    );
  }
  if (!thesis) {
    return (
      <PageContainer>
        {header}
        <EmptyState
          icon={FolderOpen}
          title="Belum ada skripsi"
          description="Berkas revisi dapat diunggah setelah judul disetujui dan pembimbing ditetapkan admin prodi."
          action={
            <Link to="/app/judul" className={buttonClassName('primary')}>
              Ke Pengajuan Judul
            </Link>
          }
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {header}

      {!writable && (
        <Alert tone="info">
          Skripsi sudah {thesis.status === 'COMPLETED' ? 'selesai' : 'dihentikan'}, jadi riwayat revisi hanya dapat dilihat.
        </Alert>
      )}
      {writable && !hasSupervisor && (
        <Alert tone="info" title="Menunggu penetapan pembimbing">
          Berkas revisi dapat diunggah setelah admin prodi menetapkan dosen pembimbing.
        </Alert>
      )}

      <RevisionHistory
        key={`${thesis.id}:${reloadKey}`}
        thesisId={thesis.id}
        latestVersion={latestVersion}
        emptyDescription={
          canUpload ? 'Unggah naskah pertama Anda agar pembimbing dapat memeriksanya.' : 'Versi yang diunggah akan tampil di sini.'
        }
        emptyAction={uploadButton}
      />

      {canUpload && (
        <RevisionUploadSheet
          open={uploadOpen}
          thesisId={thesis.id}
          nextVersion={nextVersion}
          onClose={() => setUploadOpen(false)}
          onUploaded={(revision) => {
            setUploadOpen(false);
            setReloadKey((key) => key + 1);
            toast.show({
              title: `Versi ${revision.versionNumber} berhasil diunggah`,
              description: 'Pembimbing dapat mengunduh dan memeriksanya sekarang.',
            });
          }}
        />
      )}
    </PageContainer>
  );
}
