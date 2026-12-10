import { useState, type ReactNode } from 'react';
import { Download, FileArchive, FileText } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { DateRangeFilter } from '../../components/ui/DateRangeFilter';
import { ErrorState } from '../../components/ui/ErrorState';
import { Pagination } from '../../components/ui/Pagination';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Toolbar } from '../../components/ui/Toolbar';
import { useApiData } from '../../hooks/useApiData';
import { dateRangeParams, EMPTY_DATE_RANGE, isDateRangeInvalid, type DateRangeValue } from '../../lib/dateRange';
import { formatDateTime, formatFileSize } from '../../lib/format';
import { downloadRevision, fetchThesisRevisions, type RevisionItem } from '../../lib/revisionApi';
import { cn } from '../../lib/utils';

const REVISION_PAGE_SIZE = 10;

export interface RevisionHistoryProps {
  thesisId: string;
  /** Versi terbaru seluruh riwayat, untuk penanda "Terbaru". */
  latestVersion: number | null;
  emptyDescription: string;
  emptyAction?: ReactNode;
}

/**
 * Riwayat versi berkas revisi dengan pagination server dan filter tanggal
 * `from`/`to` (api-contract §6). Dipakai halaman mahasiswa dan dosen.
 */
export function RevisionHistory({ thesisId, latestVersion, emptyDescription, emptyAction }: RevisionHistoryProps) {
  const [page, setPage] = useState(1);
  const [range, setRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const rangeInvalid = isDateRangeInvalid(range);
  const filtered = Boolean(range.from || range.to);

  const listHook = useApiData(
    () =>
      rangeInvalid
        ? Promise.resolve(null)
        : fetchThesisRevisions(thesisId, { page, pageSize: REVISION_PAGE_SIZE, ...dateRangeParams(range) }),
    [thesisId, page, range, rangeInvalid],
  );

  const changeRange = (value: DateRangeValue) => {
    setRange(value);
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
      key: 'originalFileName',
      header: 'Berkas',
      mobile: 'title',
      className: 'min-w-[16rem]',
      render: (revision) => {
        const isPdf = revision.mimeType === 'application/pdf';
        const isLatest = revision.versionNumber === latestVersion;
        return (
          <div className="flex items-start gap-3">
            <span
              className={cn(
                'mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                isPdf ? 'bg-rose-50 text-rose-600' : 'bg-sky-50 text-sky-600',
              )}
              aria-hidden="true"
            >
              {isPdf ? <FileText size={18} /> : <FileArchive size={18} />}
            </span>
            <span className="min-w-0">
              <span className="flex flex-wrap items-center gap-2">
                <span className="font-semibold text-slate-900">Versi {revision.versionNumber}</span>
                {isLatest && <StatusBadge tone="success" label="Terbaru" />}
              </span>
              <span className="mt-0.5 block break-words text-sm text-slate-600">{revision.originalFileName}</span>
              <span className="block text-xs text-slate-500">
                {isPdf ? 'PDF' : 'DOCX'} · {formatFileSize(revision.fileSizeBytes)}
              </span>
            </span>
          </div>
        );
      },
    },
    {
      key: 'summaryOfChanges',
      header: 'Ringkasan Perubahan',
      mobileLabel: 'Ringkasan',
      className: 'min-w-[14rem]',
      render: (revision) =>
        revision.summaryOfChanges ? (
          <span className="whitespace-pre-line break-words">{revision.summaryOfChanges}</span>
        ) : (
          <span className="text-slate-500">Tanpa ringkasan</span>
        ),
    },
    {
      key: 'uploadedAt',
      header: 'Diunggah',
      className: 'whitespace-nowrap',
      render: (revision) => `${formatDateTime(revision.uploadedAt)} WIB`,
    },
    {
      key: 'actions',
      header: 'Aksi',
      mobile: 'actions',
      align: 'right',
      render: (revision) => (
        <Button
          variant="outline"
          size="sm"
          loading={downloadingId === revision.id}
          disabled={downloadingId !== null}
          onClick={() => void handleDownload(revision)}
          aria-label={`Unduh versi ${revision.versionNumber}`}
        >
          {downloadingId !== revision.id && <Download size={14} aria-hidden="true" />} Unduh
        </Button>
      ),
    },
  ];

  const list = listHook.data;

  return (
    <Card title="Riwayat Versi" description="Setiap unggahan disimpan sebagai versi baru. Versi lama tetap bisa diunduh.">
      <Toolbar className="mb-5" label="Filter riwayat revisi">
        <DateRangeFilter value={range} onChange={changeRange} />
      </Toolbar>
      {downloadError && (
        <Alert tone="danger" className="mb-4">
          {downloadError}
        </Alert>
      )}
      {!rangeInvalid && listHook.error ? (
        <ErrorState message={listHook.error} onRetry={listHook.reload} />
      ) : (
        <>
          <DataTable
            columns={columns}
            rows={rangeInvalid ? [] : (list?.data ?? [])}
            getRowKey={(revision) => revision.id}
            caption="Riwayat versi berkas revisi"
            loading={!rangeInvalid && listHook.loading}
            emptyMessage={
              rangeInvalid
                ? 'Rentang tanggal tidak valid'
                : filtered
                  ? 'Tidak ada revisi pada rentang tanggal ini'
                  : 'Belum ada berkas revisi'
            }
            emptyDescription={
              rangeInvalid
                ? 'Tanggal awal harus sebelum atau sama dengan tanggal akhir.'
                : filtered
                  ? 'Ubah atau hapus filter tanggal.'
                  : emptyDescription
            }
            emptyAction={!filtered && !rangeInvalid ? emptyAction : undefined}
          />
          {list && !rangeInvalid && (
            <Pagination
              page={list.meta.page}
              totalPages={list.meta.totalPages}
              totalItems={list.meta.totalItems}
              onChange={setPage}
            />
          )}
        </>
      )}
    </Card>
  );
}
