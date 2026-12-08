import { useState, type FormEvent } from 'react';
import { Lock, UploadCloud } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Textarea } from '../../components/ui/FormField';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { useApiData } from '../../hooks/useApiData';
import { ApiClientError } from '../../lib/apiClient';
import { formatFileSize } from '../../lib/format';
import { fetchDashboardSummary } from '../../lib/monitoringApi';
import {
  checkRevisionFile,
  REVISION_ACCEPT,
  REVISION_SUMMARY_MAX,
  uploadRevision,
} from '../../lib/revisionApi';
import { cn } from '../../lib/utils';
import { RevisionHistory } from './RevisionHistory';
import { useLatestRevisionVersion } from './useLatestRevisionVersion';

function uploadErrorMessage(err: unknown): string {
  if (err instanceof ApiClientError) {
    // 413 dari reverse proxy bisa tanpa body JSON, jadi pesannya ditetapkan di sini.
    if (err.status === 413) return 'Ukuran berkas melebihi batas 10 MB.';
    return err.message;
  }
  return err instanceof Error ? err.message : 'Berkas revisi gagal diunggah.';
}

export function MahasiswaRevisiView() {
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [summary, setSummary] = useState('');
  const [uploading, setUploading] = useState(false);
  const [fileError, setFileError] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [fileInputKey, setFileInputKey] = useState(0);
  const [reloadKey, setReloadKey] = useState(0);

  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const thesis = summaryHook.data?.role === 'MAHASISWA' ? summaryHook.data.thesis : null;
  const thesisId = thesis?.id ?? null;
  const latestVersion = useLatestRevisionVersion(thesisId, reloadKey);

  if (summaryHook.loading) return <LoadingState label="Memuat berkas revisi..." />;
  if (summaryHook.error) return <ErrorState message={summaryHook.error} onRetry={summaryHook.reload} />;

  const writable = thesis?.status === 'ACTIVE';
  const hasSupervisor = Boolean(thesis?.supervisorName);
  const canUpload = writable && hasSupervisor;
  const nextVersion = latestVersion === null ? null : latestVersion + 1;

  const selectFile = (file: File | null) => {
    setFormNotice(null);
    setFormError(null);
    setFileError(file ? checkRevisionFile(file) : null);
    setSelectedFile(file);
  };

  const handleUpload = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!thesisId || !selectedFile || uploading) return;

    const fileProblem = checkRevisionFile(selectedFile);
    if (fileProblem) {
      setFileError(fileProblem);
      return;
    }

    setFormError(null);
    setFormNotice(null);
    setUploading(true);
    try {
      const created = await uploadRevision(thesisId, selectedFile, summary);
      setSelectedFile(null);
      setSummary('');
      setFileInputKey((key) => key + 1);
      setReloadKey((key) => key + 1);
      setFormNotice(`Versi ${created.versionNumber} berhasil diunggah.`);
    } catch (err) {
      setFormError(uploadErrorMessage(err));
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Penyimpanan Privat Berversi"
        title="Berkas Revisi Skripsi"
        description="Setiap unggahan menjadi versi baru. Berkas lama tetap tersimpan sebagai jejak bimbingan."
        actions={
          <span className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 text-slate-700 px-4 py-2 rounded-full text-xs font-semibold">
            <Lock size={14} className="text-primary" aria-hidden="true" />
            PDF / DOCX · Maks. 10 MB
          </span>
        }
      />

      {!thesis ? (
        <EmptyState
          title="Belum ada skripsi aktif"
          description="Berkas revisi dapat diunggah setelah judul disetujui dan pembimbing ditetapkan."
        />
      ) : (
        <>
          <Card title="Unggah Versi Baru" description={`Skripsi: ${thesis.title}`}>
            {canUpload ? (
              <form className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6" onSubmit={(event) => void handleUpload(event)}>
                <div className="lg:col-span-7">
                  <label
                    className={cn(
                      'relative flex flex-col sm:flex-row items-center sm:items-start gap-4 rounded-2xl border-2 border-dashed p-5 sm:p-6 transition-colors cursor-pointer',
                      'border-slate-300 hover:border-primary hover:bg-primary/5 focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/20',
                      uploading && 'opacity-60 cursor-not-allowed',
                    )}
                  >
                    <span className="w-12 h-12 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <UploadCloud size={22} aria-hidden="true" />
                    </span>
                    <span className="text-center sm:text-left min-w-0">
                      <span className="block text-base font-bold text-slate-900">
                        Pilih berkas revisi
                        {nextVersion !== null && <span className="text-primary"> (Versi {nextVersion})</span>}
                      </span>
                      <span className="block text-sm text-slate-500 mt-1">
                        PDF atau DOCX dari perangkat Anda, maksimal 10 MB.
                      </span>
                      {selectedFile && (
                        <span className="block text-sm font-semibold text-primary mt-3 wrap-anywhere">
                          {selectedFile.name} · {formatFileSize(selectedFile.size)}
                        </span>
                      )}
                    </span>
                    <input
                      key={fileInputKey}
                      type="file"
                      name="file"
                      accept={REVISION_ACCEPT}
                      className="sr-only"
                      disabled={uploading}
                      onChange={(event) => selectFile(event.target.files?.[0] ?? null)}
                    />
                  </label>
                </div>

                <div className="lg:col-span-5 flex flex-col gap-4">
                  <Textarea
                    label="Ringkasan Perubahan"
                    hint="Opsional"
                    rows={3}
                    maxLength={REVISION_SUMMARY_MAX}
                    placeholder="Contoh: Perbaikan rumusan masalah di Bab 1."
                    value={summary}
                    onChange={(event) => setSummary(event.target.value)}
                    disabled={uploading}
                  />

                  {(fileError ?? formError) && (
                    <p role="alert" className="text-xs font-medium text-rose-600 wrap-anywhere">
                      {fileError ?? formError}
                    </p>
                  )}
                  {formNotice && (
                    <p role="status" className="text-xs font-medium text-emerald-700">
                      {formNotice}
                    </p>
                  )}

                  <Button type="submit" className="w-full" disabled={!selectedFile || Boolean(fileError) || uploading}>
                    <UploadCloud size={18} aria-hidden="true" />
                    {uploading ? 'Mengunggah...' : 'Unggah Berkas'}
                  </Button>
                </div>
              </form>
            ) : (
              <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
                {writable
                  ? 'Pembimbing belum ditetapkan. Berkas revisi dapat diunggah setelah admin menetapkan pembimbing.'
                  : `Skripsi sudah ${thesis.status === 'COMPLETED' ? 'selesai' : 'dihentikan'}, jadi riwayat revisi hanya dapat dilihat.`}
              </p>
            )}
          </Card>

          <RevisionHistory
            key={`${thesis.id}:${reloadKey}`}
            thesisId={thesis.id}
            latestVersion={latestVersion}
            emptyDescription="Versi yang Anda unggah akan tampil di sini."
          />
        </>
      )}
    </div>
  );
}
