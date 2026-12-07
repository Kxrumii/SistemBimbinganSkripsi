import { useMemo, useState } from 'react';
import { Download, FileArchive, FileText, Lock, Search } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { useApiData } from '../../hooks/useApiData';
import { API_BASE_PATH, apiFetch } from '../../lib/apiClient';
import { fetchTheses, type ThesisView } from '../../lib/monitoringApi';
import { formatFileSize } from '../../lib/format';
import { cn } from '../../lib/utils';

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

export function DosenRevisiView() {
  const thesisList = useApiData(
    () => fetchTheses({ pageSize: 100 }),
    [],
  );

  const theses = thesisList.data?.items ?? [];
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState('');

  const thesis: ThesisView | null =
    theses.find((item) => item.id === selectedId) ?? theses[0] ?? null;

  const revisionList = useApiData<RevisionItem[]>(
    () =>
      thesis
        ? apiFetch<RevisionItem[]>(
            `/theses/${encodeURIComponent(thesis.id)}/revisions`,
          ).then((response) => response.data)
        : Promise.resolve([]),
    [thesis?.id],
  );

  const revisions = useMemo(
    () => revisionList.data ?? [],
    [revisionList.data],
  );

  const latestVersion = useMemo(
    () => revisions.reduce(
      (latest, item) => Math.max(latest, item.versionNumber),
      0,
    ),
    [revisions],
  );

  const filteredFiles = useMemo(() => {
    const keyword = searchTerm.trim().toLowerCase();

    if (!keyword) return revisions;

    return revisions.filter((file) =>
      file.originalFileName.toLowerCase().includes(keyword),
    );
  }, [revisions, searchTerm]);

  async function handleDownload(file: RevisionItem) {
    setDownloadingId(file.id);
    setErrorMessage('');

    try {
      const response = await fetch(
        `${API_BASE_PATH}/revisions/${encodeURIComponent(file.id)}/download`,
        {
          method: 'GET',
          credentials: 'include',
          headers: { Accept: '*/*' },
        },
      );

      if (!response.ok) {
        let message = `Gagal mengunduh berkas (${response.status})`;

        try {
          const payload = await response.json();
          message = payload?.error?.message ?? message;
        } catch {
          // Gunakan pesan status HTTP jika respons bukan JSON.
        }

        throw new Error(message);
      }

      const blob = await response.blob();
      const objectUrl = URL.createObjectURL(blob);
      const disposition = response.headers.get('Content-Disposition') ?? '';
      const encodedName = /filename\*=UTF-8''([^;]+)/i.exec(disposition);
      const regularName = /filename="([^"]+)"/i.exec(disposition);

      const fileName = encodedName
        ? decodeURIComponent(encodedName[1])
        : regularName?.[1] ?? file.originalFileName;

      const link = document.createElement('a');
      link.href = objectUrl;
      link.download = fileName;
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(objectUrl);
    } catch (error) {
      setErrorMessage(
        error instanceof Error ? error.message : 'Gagal mengunduh berkas.',
      );
    } finally {
      setDownloadingId(null);
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row items-start md:items-end justify-between gap-4 sm:gap-6 pb-5 sm:pb-6 border-b border-slate-200">
        <div className="w-full">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary" />
            <span className="text-xs font-bold tracking-wider uppercase text-primary">
              Riwayat Revisi Mahasiswa Bimbingan
            </span>
          </div>

          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Berkas Revisi Skripsi
          </h1>

          <p className="text-sm text-slate-500 mt-1 max-w-2xl">
            Lihat riwayat versi berkas revisi mahasiswa dan unduh dokumen
            untuk keperluan pemeriksaan bimbingan.
          </p>

          {thesis && (
            <div className="mt-4 max-w-2xl">
              <label
                htmlFor="revision-student"
                className="block text-xs font-semibold text-slate-500 mb-2"
              >
                PILIH MAHASISWA BIMBINGAN
              </label>
              <select
                id="revision-student"
                value={thesis.id}
                onChange={(event) => {
                  setSelectedId(event.target.value);
                  setSearchTerm('');
                  setErrorMessage('');
                }}
                className="w-full rounded-xl border border-slate-200 bg-white px-4 py-3 text-sm font-medium text-slate-800 shadow-sm outline-none transition focus:border-primary focus:ring-2 focus:ring-primary/20"
              >
                {theses.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.studentName} — {item.title}
                  </option>
                ))}
              </select>

              <p className="text-sm font-medium text-slate-700 mt-3">
                Skripsi: {thesis.title}
              </p>
            </div>
          )}
        </div>

        <div className="inline-flex items-center gap-2 bg-slate-50 border border-slate-200 text-slate-700 px-4 py-2.5 rounded-full shadow-sm shrink-0">
          <Lock size={16} className="text-primary" />
          <span className="text-xs font-semibold">
            Akses Privat • PDF / DOCX
          </span>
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

      {thesisList.loading && (
        <Card>
          <p className="py-6 text-center text-sm text-slate-500">
            Memuat daftar mahasiswa bimbingan...
          </p>
        </Card>
      )}

      {!thesisList.loading && thesisList.error && (
        <Card>
          <p className="text-sm text-rose-700">
            Gagal memuat mahasiswa bimbingan: {thesisList.error}
          </p>
          <Button className="mt-3" variant="outline" onClick={thesisList.reload}>
            Coba Lagi
          </Button>
        </Card>
      )}

      {!thesisList.loading && !thesisList.error && !thesis && (
        <Card>
          <p className="py-8 text-center text-sm text-slate-500">
            Belum ada mahasiswa bimbingan yang dapat ditampilkan.
          </p>
        </Card>
      )}

      {thesis && (
        <Card
          title="Riwayat Versi Berkas"
          description="Daftar file revisi yang tersimpan secara append-only."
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
                  <th className="py-4 px-4 sm:px-6 font-semibold whitespace-nowrap">
                    Versi
                  </th>
                  <th className="py-4 px-4 sm:px-6 font-semibold min-w-[250px]">
                    Nama Berkas & Ukuran
                  </th>
                  <th className="py-4 px-4 sm:px-6 font-semibold min-w-[200px]">
                    Ringkasan
                  </th>
                  <th className="py-4 px-4 sm:px-6 font-semibold">Waktu</th>
                  <th className="py-4 px-4 sm:px-6 font-semibold text-right">
                    Aksi
                  </th>
                </tr>
              </thead>

              <tbody className="divide-y divide-slate-100 text-sm">
                {revisionList.loading ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      Memuat riwayat revisi...
                    </td>
                  </tr>
                ) : revisionList.error ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-rose-600">
                      Gagal memuat riwayat: {revisionList.error}
                      <button
                        type="button"
                        onClick={revisionList.reload}
                        className="ml-2 font-semibold underline"
                      >
                        Coba lagi
                      </button>
                    </td>
                  </tr>
                ) : (
                  <>
                    {filteredFiles.map((file) => {
                      const isLatest = file.versionNumber === latestVersion;
                      const isPdf = file.mimeType === 'application/pdf';

                      return (
                        <tr
                          key={file.id}
                          className="hover:bg-slate-50 transition-colors"
                        >
                          <td className="py-4 px-4 sm:px-6 align-top whitespace-nowrap">
                            <span
                              className={cn(
                                'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold',
                                isLatest
                                  ? 'bg-primary text-white shadow-sm'
                                  : 'bg-slate-100 text-slate-600',
                              )}
                            >
                              Versi {file.versionNumber}
                              {isLatest && ' (Terbaru)'}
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
                                {isPdf ? (
                                  <FileText size={16} />
                                ) : (
                                  <FileArchive size={16} />
                                )}
                              </div>

                              <div className="min-w-0">
                                <p className="font-semibold text-slate-800 break-words">
                                  {file.originalFileName}
                                </p>
                                <p className="text-xs text-slate-500 mt-0.5">
                                  {formatFileSize(file.fileSizeBytes)}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="py-4 px-4 sm:px-6 align-top text-slate-600">
                            {file.summaryOfChanges?.trim() ||
                              'Tidak ada ringkasan.'}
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
                              {downloadingId === file.id
                                ? 'Mengunduh...'
                                : 'Unduh'}
                            </Button>
                          </td>
                        </tr>
                      );
                    })}

                    {filteredFiles.length === 0 && (
                      <tr>
                        <td
                          colSpan={5}
                          className="py-8 text-center text-slate-500 text-sm"
                        >
                          {revisions.length === 0
                            ? 'Belum ada berkas revisi yang diunggah mahasiswa.'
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
              Berkas tersimpan di penyimpanan privat dan hanya dapat diunduh
              melalui endpoint terotorisasi.
            </p>
          </div>
        </Card>
      )}
    </div>
  );
}
