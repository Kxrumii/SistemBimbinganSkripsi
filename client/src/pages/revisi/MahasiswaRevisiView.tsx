import { useEffect, useMemo, useState } from 'react';
import {
  Download,
  FileArchive,
  FileText,
  Lock,
  Search,
  UploadCloud,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input } from '../../components/ui/FormField';
import { API_BASE_PATH, apiFetch } from '../../lib/apiClient';
import { formatFileSize } from '../../lib/format';
import { cn } from '../../lib/utils';

interface ThesisSummary {
  id: string;
  title: string;
  status: string;
}

interface RevisionItem {
  id: string;
  thesisId: string;
  uploadedById: string;
  versionNumber: number;
  originalFileName: string;
  mimeType: string;
  fileSizeBytes: number;
  summaryOfChanges: string | null;
  uploadedAt: string;
}

function getErrorMessage(error: unknown): string {
  return error instanceof Error ? error.message : 'Terjadi kesalahan yang tidak diketahui.';
}

export function MahasiswaRevisiView() {
  const [thesis, setThesis] = useState<ThesisSummary | null>(null);
  const [revisions, setRevisions] = useState<RevisionItem[]>([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [summary, setSummary] = useState('');
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');
  const [successMessage, setSuccessMessage] = useState('');
  const [fileInputKey, setFileInputKey] = useState(0);

  async function loadRevisions(thesisId: string) {
    const response = await apiFetch<RevisionItem[]>(
      `/theses/${encodeURIComponent(thesisId)}/revisions`,
    );
    setRevisions(response.data);
  }

  useEffect(() => {
    let active = true;

    async function initialize() {
      setLoading(true);
      setErrorMessage('');

      try {
        const response = await apiFetch<ThesisSummary[]>('/theses/mine');
        if (!active) return;

        const studentThesis = response.data[0] ?? null;
        setThesis(studentThesis);

        if (studentThesis) {
          const revisionResponse = await apiFetch<RevisionItem[]>(
            `/theses/${encodeURIComponent(studentThesis.id)}/revisions`,
          );
          if (!active) return;
          setRevisions(revisionResponse.data);
        } else {
          setRevisions([]);
        }
      } catch (error) {
        if (active) setErrorMessage(getErrorMessage(error));
      } finally {
        if (active) setLoading(false);
      }
    }

    void initialize();

    return () => {
      active = false;
    };
  }, []);

  const isThesisReadOnly =
    thesis?.status === 'COMPLETED' || thesis?.status === 'CANCELLED';

  const latestVersion = useMemo(
    () => revisions.reduce((latest, item) => Math.max(latest, item.versionNumber), 0),
    [revisions],
  );

  const filteredFiles = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    return [...revisions]
      .sort(
        (a, b) =>
          new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime(),
      )
      .filter(
        (file) =>
          file.originalFileName.toLowerCase().includes(keyword) ||
          (file.summaryOfChanges ?? '').toLowerCase().includes(keyword),
      );
  }, [revisions, searchTerm]);

  async function handleUpload() {
    if (!thesis || !selectedFile || uploading) return;

    setErrorMessage('');
    setSuccessMessage('');
    setUploading(true);

    try {
      const formData = new FormData();
      formData.append('file', selectedFile);
      formData.append('summaryOfChanges', summary);

      await apiFetch<RevisionItem>(
        `/theses/${encodeURIComponent(thesis.id)}/revisions`,
        {
          method: 'POST',
          body: formData,
        },
      );

      await loadRevisions(thesis.id);
      setSelectedFile(null);
      setSummary('');
      setFileInputKey((key) => key + 1);
      setSuccessMessage('Berkas revisi berhasil diunggah.');
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setUploading(false);
    }
  }

  async function handleDownload(revision: RevisionItem) {
    if (downloadingId) return;

    setErrorMessage('');
    setSuccessMessage('');
    setDownloadingId(revision.id);

    try {
      const response = await fetch(
        `${API_BASE_PATH}/revisions/${encodeURIComponent(revision.id)}/download`,
        {
          method: 'GET',
          credentials: 'include',
          headers: { Accept: '*/*' },
        },
      );

      if (!response.ok) {
        const payload = await response.json().catch(() => null);
        throw new Error(
          payload?.error?.message ??
            `Unduhan gagal dengan status ${response.status}.`,
        );
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      const disposition = response.headers.get('Content-Disposition') ?? '';
      const encodedName = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
      const regularName = /filename="([^"]+)"/i.exec(disposition);
      const fileName = encodedName
        ? decodeURIComponent(encodedName[1])
        : regularName?.[1] ?? revision.originalFileName;

      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      setErrorMessage(getErrorMessage(error));
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row items-start md:items-end justify-between gap-4 sm:gap-6 pb-5 sm:pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">
              Penyimpanan Privat Berversi
            </span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Berkas Revisi Skripsi
          </h1>
          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Setiap unggahan menciptakan versi baru secara permanen. Berkas lama
            tetap tersimpan aman untuk jejak audit bimbingan.
          </p>
          {thesis && (
            <p className="text-sm font-medium text-slate-700 mt-3">
              Skripsi: {thesis.title}
            </p>
          )}
        </div>

        <div className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 text-slate-700 px-4 py-2.5 rounded-full shadow-sm shrink-0">
          <Lock size={16} className="text-primary" />
          <span className="text-xs font-semibold">PDF / DOCX • Maks. 10 MB</span>
        </div>
      </header>

      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700"
        >
          {errorMessage}
        </div>
      )}

      {successMessage && (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-700"
        >
          {successMessage}
        </div>
      )}

      <Card>
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-center">
          <div className="lg:col-span-7">
            <div
              className={cn(
                'group relative border-2 border-dashed border-slate-300 hover:border-primary hover:bg-primary/5 transition-all duration-300 rounded-2xl p-5 sm:p-8 flex flex-col sm:flex-row items-center sm:items-start gap-5',
                thesis ? 'cursor-pointer' : 'opacity-60',
              )}
            >
              <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center shrink-0 group-hover:scale-110 transition-transform">
                <UploadCloud size={24} />
              </div>
              <div className="text-center sm:text-left">
                <h3 className="text-base font-bold text-slate-900">
                  Unggah Versi Revisi Terbaru
                  <span className="text-primary ml-1">
                    (Versi {latestVersion + 1})
                  </span>
                </h3>
                <p className="text-sm text-slate-500 mt-1">
                  Pilih berkas PDF atau DOCX dari perangkat. Ukuran maksimal 10
                  MB.
                </p>
                {selectedFile && (
                  <p className="text-sm font-semibold text-primary mt-3">
                    File dipilih: {selectedFile.name}
                  </p>
                )}
              </div>
              <input
                key={fileInputKey}
                type="file"
                className="absolute inset-0 w-full h-full opacity-0 cursor-pointer disabled:cursor-not-allowed"
                accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                aria-label="Pilih berkas revisi"
                disabled={!thesis || isThesisReadOnly || loading || uploading}
                onChange={(event) => {
                  const file = event.target.files?.[0] ?? null;
                  setSelectedFile(file);
                  setErrorMessage('');
                  setSuccessMessage('');
                }}
              />
            </div>
          </div>

          <div className="lg:col-span-5 flex flex-col gap-4">
            <Input
              label="Ringkasan Perubahan"
              hint="Opsional"
              placeholder="Contoh: Perbaikan rumusan masalah..."
              value={summary}
              onChange={(event) => setSummary(event.target.value)}
              disabled={!thesis || isThesisReadOnly || loading || uploading}
            />
            <Button
              className="w-full"
              onClick={handleUpload}
              disabled={!thesis || isThesisReadOnly || !selectedFile || loading || uploading}
            >
              <UploadCloud size={18} />
              {uploading ? 'Mengunggah...' : 'Unggah Berkas'}
            </Button>
            {isThesisReadOnly && (
              <p className="text-xs text-amber-700">Skripsi sudah selesai atau dihentikan. Unggah revisi tidak tersedia.</p>
            )}
            {!thesis && !loading && (
              <p className="text-xs text-amber-700">
                Belum ada data skripsi yang terhubung dengan akun mahasiswa ini.
              </p>
            )}
          </div>
        </div>
      </Card>

      <Card
        title="Riwayat Versi Berkas"
        description="Daftar file yang tersimpan secara append-only."
        actions={
          <div className="relative w-full sm:w-64">
            <Search
              className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
              size={16}
            />
            <input
              type="text"
              placeholder="Cari nama berkas..."
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>
        }
        className="overflow-hidden"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-slate-50 text-slate-500 text-xs uppercase tracking-wider border-b border-slate-200">
                <th className="py-4 px-4 sm:px-6 font-semibold whitespace-nowrap">Versi</th>
                <th className="py-4 px-4 sm:px-6 font-semibold min-w-[250px]">
                  Nama Berkas & Ukuran
                </th>
                <th className="py-4 px-4 sm:px-6 font-semibold min-w-[200px]">
                  Ringkasan
                </th>
                <th className="py-4 px-4 sm:px-6 font-semibold">Waktu</th>
                <th className="py-4 px-4 sm:px-6 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {loading ? (
                <tr>
                  <td colSpan={5} className="py-8 text-center text-slate-500">
                    Memuat riwayat revisi...
                  </td>
                </tr>
              ) : (
                <>
                  {filteredFiles.map((file) => {
                    const isLatest = file.versionNumber === latestVersion;
                    const isPdf = file.mimeType === 'application/pdf';

                    return (
                      <tr key={file.id} className="hover:bg-slate-50 transition-colors">
                        <td className="py-4 px-4 sm:px-6 align-top whitespace-nowrap">
                          <span
                            className={cn(
                              'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold',
                              isLatest
                                ? 'bg-primary text-white shadow-sm'
                                : 'bg-slate-100 text-slate-600',
                            )}
                          >
                            Versi {file.versionNumber} {isLatest && '(Terbaru)'}
                          </span>
                        </td>
                        <td className="py-4 px-4 sm:px-6 align-top">
                          <div className="flex items-center gap-3">
                            <div
                              className={cn(
                                'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                                isPdf
                                  ? 'bg-red-50 text-red-600'
                                  : 'bg-blue-50 text-blue-600',
                              )}
                            >
                              {isPdf ? <FileText size={16} /> : <FileArchive size={16} />}
                            </div>
                            <div>
                              <p className="font-semibold text-slate-800">
                                {file.originalFileName}
                              </p>
                              <p className="text-xs text-slate-500 mt-0.5">
                                {formatFileSize(file.fileSizeBytes)}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="py-4 px-4 sm:px-6 align-top text-slate-600">
                          {file.summaryOfChanges ?? 'Tidak ada ringkasan.'}
                        </td>
                        <td className="py-4 px-4 sm:px-6 align-top whitespace-nowrap text-slate-500">
                          {new Date(file.uploadedAt).toLocaleString('id-ID')}
                        </td>
                        <td className="py-4 px-4 sm:px-6 align-top text-right">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={downloadingId !== null}
                            onClick={() => void handleDownload(file)}
                          >
                            <Download size={14} />
                            {downloadingId === file.id ? 'Mengunduh...' : 'Unduh'}
                          </Button>
                        </td>
                      </tr>
                    );
                  })}
                  {filteredFiles.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500 text-sm">
                        {revisions.length === 0
                          ? 'Belum ada berkas revisi yang diunggah.'
                          : 'Tidak ada berkas yang cocok dengan pencarian Anda.'}
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex items-center justify-center sm:justify-start gap-2 text-slate-500">
          <Lock size={14} className="shrink-0" />
          <p className="text-xs">
            Semua file disimpan di volume privat terisolasi dan hanya dapat diunduh
            melalui endpoint terotorisasi.
          </p>
        </div>
      </Card>
    </div>
  );
}
