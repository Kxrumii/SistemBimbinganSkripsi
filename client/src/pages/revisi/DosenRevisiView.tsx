import { useState } from 'react';
import { Lock } from 'lucide-react';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Select } from '../../components/ui/FormField';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useApiData } from '../../hooks/useApiData';
import { fetchTheses } from '../../lib/monitoringApi';
import { RevisionHistory } from './RevisionHistory';
import { useLatestRevisionVersion } from './useLatestRevisionVersion';

export function DosenRevisiView() {
  // Daftar skripsi sudah ter-scope ke bimbingan aktif dosen (RBAC-07).
  const thesisList = useApiData(() => fetchTheses({ pageSize: 100 }), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const theses = thesisList.data?.items ?? [];
  const thesis = theses.find((item) => item.id === selectedId) ?? theses[0] ?? null;
  const latestVersion = useLatestRevisionVersion(thesis?.id ?? null);

  const header = (
    <PageHeader
      eyebrow="Riwayat Revisi Mahasiswa Bimbingan"
      title="Berkas Revisi Skripsi"
      description="Lihat riwayat versi berkas revisi mahasiswa bimbingan dan unduh dokumen untuk diperiksa."
      actions={
        <span className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 text-slate-700 px-4 py-2 rounded-full text-xs font-semibold">
          <Lock size={14} className="text-primary" aria-hidden="true" />
          Akses privat · PDF / DOCX
        </span>
      }
    />
  );

  if (thesisList.loading) {
    return (
      <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
        {header}
        <LoadingState label="Memuat mahasiswa bimbingan..." />
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      {header}

      {thesisList.error ? (
        <ErrorState message={thesisList.error} onRetry={thesisList.reload} />
      ) : !thesis ? (
        <EmptyState
          title="Belum ada mahasiswa bimbingan"
          description="Riwayat revisi tampil setelah admin menetapkan Anda sebagai pembimbing."
        />
      ) : (
        <>
          <div className="max-w-2xl">
            <Select
              label="Mahasiswa bimbingan"
              value={thesis.id}
              onChange={(event) => setSelectedId(event.target.value)}
            >
              {theses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.studentName} — {item.title}
                </option>
              ))}
            </Select>
            {thesis.status !== 'ACTIVE' && (
              <p className="text-xs text-slate-500 mt-2">
                Skripsi sudah {thesis.status === 'COMPLETED' ? 'selesai' : 'dihentikan'}. Riwayat tetap dapat dilihat dan diunduh.
              </p>
            )}
          </div>

          <RevisionHistory
            key={thesis.id}
            thesisId={thesis.id}
            latestVersion={latestVersion}
            emptyDescription="Mahasiswa ini belum mengunggah berkas revisi."
          />
        </>
      )}
    </div>
  );
}
