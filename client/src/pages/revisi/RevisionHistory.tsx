import { useState } from 'react';
import { Download, FileArchive, FileText, Lock } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Input } from '../../components/ui/FormField';
import { LoadingState } from '../../components/ui/LoadingState';
import { Pagination } from '../../components/ui/Pagination';
import { useApiData } from '../../hooks/useApiData';
import { formatDateTime, formatFileSize } from '../../lib/format';
import { downloadRevision, fetchThesisRevisions, type RevisionItem } from '../../lib/revisionApi';
import { cn } from '../../lib/utils';

const REVISION_PAGE_SIZE = 20;
// Rentang tanggal dibaca dalam WIB, sama dengan zona waktu tampilan riwayat.
const WIB_OFFSET = '+07:00';

export interface RevisionHistoryProps {
  thesisId: string;
  /** Versi terbaru seluruh riwayat, untuk penanda "Terbaru". */
  latestVersion: number | null;
  emptyDescription: string;
}

/**
 * Riwayat versi berkas revisi dengan pagination server dan filter tanggal
 * `from`/`to` (api-contract §6). Dipakai halaman mahasiswa dan dosen.
 */
export function RevisionHistory({ thesisId, latestVersion, emptyDescription }: RevisionHistoryProps) {
  const [page, setPage] = useState(1);
  const [fromDate, setFromDate] = useState('');
  const [toDate, setToDate] = useState('');
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const rangeInvalid = Boolean(fromDate && toDate && fromDate > toDate);
  const filtered = Boolean(fromDate || toDate);

  const listHook = useApiData(
    () =>
      rangeInvalid
        ? Promise.resolve(null)
        : fetchThesisRevisions(thesisId, {
            page,
            pageSize: REVISION_PAGE_SIZE,
            from: fromDate ? `${fromDate}T00:00:00${WIB_OFFSET}` : undefined,
            to: toDate ? `${toDate}T23:59:59.999${WIB_OFFSET}` : undefined,
          }),
    [thesisId, page, fromDate, toDate, rangeInvalid],
  );

  const changeFrom = (value: string) => {
    setFromDate(value);
    setPage(1);
  };
  const changeTo = (value: string) => {
    setToDate(value);
    setPage(1);
  };
  const resetFilter = () => {
    setFromDate('');
    setToDate('');
    setPage(1);
  };

  const handleDownload = async (revision: RevisionItem) => {
    if (downloadingId) return;
    setDownloadError(null);
    setDownloadingId(revision.id);
    try {
      await downloadRevision(revision);
    } catch (err) {
      setDownloadError(err instanceof Error ? err.message : 'Berkas revisi gagal diunduh.');
    } finally {
      setDownloadingId(null);
    }
  };

  const columns: DataTableColumn<RevisionItem>[] = [
    {
      key: 'versionNumber',
      header: 'Versi',
      className: 'align-top whitespace-nowrap',
      render: (revision) => {
        const isLatest = revision.versionNumber === latestVersion;
        return (
          <span
            className={cn(
              'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold',
              isLatest ? 'bg-primary text-white shadow-sm' : 'bg-slate-100 text-slate-600',
            )}
          >
            Versi {revision.versionNumber}
            {isLatest && ' (Terbaru)'}
          </span>
        );
      },
    },
    {
      key: 'originalFileName',
      header: 'Berkas',
      className: 'align-top',
      render: (revision) => {
        const isPdf = revision.mimeType === 'application/pdf';
        return (
          <div className="flex items-center gap-3 min-w-[220px]">
            <div
              className={cn(
                'w-8 h-8 rounded-lg flex items-center justify-center shrink-0',
                isPdf ? 'bg-red-50 text-red-600' : 'bg-blue-50 text-blue-600',
              )}
              aria-hidden="true"
            >
              {isPdf ? <FileText size={16} /> : <FileArchive size={16} />}
            </div>
            <div className="min-w-0">
              <p className="font-semibold text-slate-800 wrap-anywhere">{revision.originalFileName}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {isPdf ? 'PDF' : 'DOCX'} · {formatFileSize(revision.fileSizeBytes)}
              </p>
            </div>
          </div>
        );
      },
    },
    {
      key: 'summaryOfChanges',
      header: 'Ringkasan Perubahan',
      className: 'align-top min-w-[200px]',
      render: (revision) => (
        <span className="whitespace-pre-line wrap-anywhere">
          {revision.summaryOfChanges ?? <span className="text-slate-400">Tidak ada ringkasan.</span>}
        </span>
      ),
    },
    {
      key: 'uploadedAt',
      header: 'Diunggah (WIB)',
      className: 'align-top whitespace-nowrap',
      render: (revision) => formatDateTime(revision.uploadedAt),
    },
    {
      key: 'actions',
      header: 'Aksi',
      className: 'align-top',
      render: (revision) => (
        <Button
          variant="outline"
          size="sm"
          disabled={downloadingId !== null}
          onClick={() => void handleDownload(revision)}
          aria-label={`Unduh versi ${revision.versionNumber}`}
        >
          <Download size={14} />
          {downloadingId === revision.id ? 'Mengunduh...' : 'Unduh'}
        </Button>
      ),
    },
  ];

  const list = listHook.data;

  return (
    <Card
      title="Riwayat Versi Berkas"
      description="Setiap unggahan menjadi versi baru. Versi lama tidak dapat diubah atau dihapus."
    >
      <div className="flex flex-col sm:flex-row sm:items-end gap-3 mb-4">
        <Input
          label="Dari tanggal"
          type="date"
          value={fromDate}
          max={toDate || undefined}
          onChange={(event) => changeFrom(event.target.value)}
          className="sm:w-44"
        />
        <Input
          label="Sampai tanggal"
          type="date"
          value={toDate}
          min={fromDate || undefined}
          onChange={(event) => changeTo(event.target.value)}
          className="sm:w-44"
        />
        {filtered && (
          <Button variant="secondary" size="sm" onClick={resetFilter} className="sm:mb-1.5">
            Hapus filter
          </Button>
        )}
      </div>

      {rangeInvalid && (
        <p role="alert" className="text-sm font-medium text-rose-600 mb-4">
          Tanggal awal tidak boleh setelah tanggal akhir.
        </p>
      )}

      {downloadError && (
        <p role="alert" className="text-sm font-medium text-rose-600 mb-4 wrap-anywhere">
          {downloadError}
        </p>
      )}

      {!rangeInvalid && listHook.loading && <LoadingState label="Memuat riwayat revisi..." />}
      {!rangeInvalid && !listHook.loading && listHook.error && (
        <ErrorState message={listHook.error} onRetry={listHook.reload} />
      )}
      {!rangeInvalid && !listHook.loading && !listHook.error && list && list.data.length === 0 && (
        <EmptyState
          title={filtered ? 'Tidak ada revisi pada rentang tanggal ini' : 'Belum ada berkas revisi'}
          description={filtered ? 'Ubah atau hapus filter tanggal.' : emptyDescription}
        />
      )}
      {!rangeInvalid && !listHook.loading && !listHook.error && list && list.data.length > 0 && (
        <>
          <DataTable columns={columns} rows={list.data} getRowKey={(revision) => revision.id} />
          <Pagination
            page={list.meta.page}
            totalPages={list.meta.totalPages}
            totalItems={list.meta.totalItems}
            onChange={setPage}
            className="mt-4"
          />
        </>
      )}

      <div className="mt-4 flex items-center gap-2 text-slate-500">
        <Lock size={14} className="shrink-0" aria-hidden="true" />
        <p className="text-xs">
          Berkas disimpan di penyimpanan privat dan hanya dapat diunduh oleh pengguna yang berhak.
        </p>
      </div>
    </Card>
  );
}
