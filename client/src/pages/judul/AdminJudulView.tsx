import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { CheckCircle2, Clock, Eye, FileSearch, PlayCircle, XCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { DateRangeFilter } from '../../components/ui/DateRangeFilter';
import { ErrorState } from '../../components/ui/ErrorState';
import { FilterSelect } from '../../components/ui/FilterSelect';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { StatCard, StatGrid } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Toolbar } from '../../components/ui/Toolbar';
import { useActionCounts } from '../../hooks/useActionCounts';
import { useApiData } from '../../hooks/useApiData';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useRetained } from '../../hooks/useRetained';
import { useToast } from '../../hooks/useToast';
import { dateRangeParams, EMPTY_DATE_RANGE, isDateRangeInvalid, type DateRangeValue } from '../../lib/dateRange';
import { errorMessage } from '../../lib/errors';
import { formatDate } from '../../lib/format';
import { SUBMISSION_STATUS_LABEL } from '../../lib/labels';
import { fetchDashboardSummary } from '../../lib/monitoringApi';
import {
  fetchSubmissions,
  reviewSubmission,
  startSubmissionReview,
  type Submission,
} from '../../lib/submissionApi';
import type { TitleSubmissionStatus } from '../../types';
import { SubmissionDetailSheet } from './SubmissionDetailSheet';
import {
  REVIEW_NOTE_MAX,
  SUBMISSION_PAGE_SIZE,
  SUBMISSION_STATUS_OPTIONS,
  SUBMISSION_STATUS_TONE,
} from './submissionShared';

type Decision = { submission: Submission; decision: 'APPROVED' | 'REJECTED' };

function isStatus(value: string | null): value is TitleSubmissionStatus {
  return value !== null && value in SUBMISSION_STATUS_LABEL;
}

export function AdminJudulView() {
  const toast = useToast();
  const { refresh: refreshCounts } = useActionCounts();
  const [searchParams, setSearchParams] = useSearchParams();
  const statusParam = searchParams.get('status');
  const status: TitleSubmissionStatus | 'all' = isStatus(statusParam) ? statusParam : 'all';

  const [search, setSearch] = useState('');
  const query = useDebouncedValue(search.trim());
  const [range, setRange] = useState<DateRangeValue>(EMPTY_DATE_RANGE);
  const [page, setPage] = useState(1);
  // Filter status juga bisa berubah lewat URL (kartu statistik, dashboard): kembali ke halaman 1.
  const [lastStatus, setLastStatus] = useState(status);
  if (status !== lastStatus) {
    setLastStatus(status);
    setPage(1);
  }
  const [selected, setSelected] = useState<Submission | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const [startingId, setStartingId] = useState<string | null>(null);
  const shownDecision = useRetained(decision);

  const rangeInvalid = isDateRangeInvalid(range);
  const list = useApiData(
    () =>
      rangeInvalid
        ? Promise.resolve(null)
        : fetchSubmissions({
            q: query || undefined,
            status: status === 'all' ? undefined : status,
            ...dateRangeParams(range),
            page,
            pageSize: SUBMISSION_PAGE_SIZE,
          }),
    [query, status, range.from, range.to, page, rangeInvalid],
  );
  const summary = useApiData(() => fetchDashboardSummary(), []);
  const counts = summary.data?.role === 'ADMIN' ? summary.data.titleSubmissions : null;

  const setStatus = (value: string) => {
    setPage(1);
    setSearchParams(
      (params) => {
        if (value === 'all') params.delete('status');
        else params.set('status', value);
        return params;
      },
      { replace: true },
    );
  };

  const afterChange = (updated?: Submission) => {
    list.reload();
    summary.reload();
    refreshCounts();
    if (updated) setSelected((current) => (current && current.id === updated.id ? { ...current, ...updated } : current));
  };

  const startReview = async (submission: Submission) => {
    setStartingId(submission.id);
    try {
      const updated = await startSubmissionReview(submission.id);
      afterChange(updated);
      // Baris bisa hilang dari daftar yang difilter "Diajukan"; buka detailnya agar keputusan bisa langsung diambil.
      setSelected((current) => current ?? { ...submission, ...updated, student: updated.student ?? submission.student });
      toast.show({ title: 'Peninjauan dimulai', description: 'Setujui atau tolak pengajuan setelah selesai ditinjau.', tone: 'info' });
    } catch (err) {
      toast.show({ title: 'Gagal memulai peninjauan', description: errorMessage(err), tone: 'danger' });
    } finally {
      setStartingId(null);
    }
  };

  const statLink = (value: TitleSubmissionStatus) => `/app/judul?status=${value}`;

  const columns: DataTableColumn<Submission>[] = [
    {
      key: 'student',
      header: 'Mahasiswa',
      mobile: 'title',
      render: (row) => (
        <>
          <p className="font-semibold text-slate-900">{row.student?.name ?? '—'}</p>
          <p className="text-xs text-slate-500 wrap-break-word">{row.student?.email}</p>
        </>
      ),
    },
    {
      key: 'title',
      header: 'Judul',
      mobile: 'title',
      className: 'min-w-[16rem] max-w-md',
      render: (row) => <p className="leading-relaxed text-slate-700 wrap-break-word">{row.title}</p>,
    },
    {
      key: 'submittedAt',
      header: 'Diajukan',
      className: 'whitespace-nowrap',
      render: (row) => (row.submittedAt ? formatDate(row.submittedAt) : 'Belum dikirim'),
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => <StatusBadge label={SUBMISSION_STATUS_LABEL[row.status]} tone={SUBMISSION_STATUS_TONE[row.status]} />,
    },
    {
      key: 'actions',
      header: 'Aksi',
      mobile: 'actions',
      align: 'right',
      render: (row) => (
        <div className="flex flex-wrap justify-end gap-2">
          {row.status === 'SUBMITTED' && (
            <Button size="sm" onClick={() => void startReview(row)} loading={startingId === row.id}>
              <PlayCircle size={14} aria-hidden="true" /> Mulai Tinjau
            </Button>
          )}
          {row.status === 'UNDER_REVIEW' && (
            <>
              <Button size="sm" onClick={() => setDecision({ submission: row, decision: 'APPROVED' })}>
                <CheckCircle2 size={14} aria-hidden="true" /> Setujui
              </Button>
              <Button size="sm" variant="outline" className="text-rose-700" onClick={() => setDecision({ submission: row, decision: 'REJECTED' })}>
                <XCircle size={14} aria-hidden="true" /> Tolak
              </Button>
            </>
          )}
          <Button size="sm" variant="ghost" onClick={() => setSelected(row)} aria-label={`Detail pengajuan ${row.student?.name ?? ''}`}>
            <Eye size={14} aria-hidden="true" /> Detail
          </Button>
        </div>
      ),
    },
  ];

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Manajemen Judul"
        title="Pengajuan Judul"
        description="Tinjau pengajuan judul mahasiswa, lalu setujui atau tolak dengan catatan."
      />

      <StatGrid columns={4}>
        <StatCard label="Diajukan" value={counts?.SUBMITTED ?? '—'} hint="Belum mulai ditinjau" icon={Clock} tone="warning" to={statLink('SUBMITTED')} />
        <StatCard label="Sedang Ditinjau" value={counts?.UNDER_REVIEW ?? '—'} hint="Menunggu keputusan" icon={FileSearch} tone="warning" to={statLink('UNDER_REVIEW')} />
        <StatCard label="Disetujui" value={counts?.APPROVED ?? '—'} hint="Lihat daftar" icon={CheckCircle2} tone="success" to={statLink('APPROVED')} />
        <StatCard label="Ditolak" value={counts?.REJECTED ?? '—'} hint="Lihat daftar" icon={XCircle} tone="danger" to={statLink('REJECTED')} />
      </StatGrid>

      <Card>
        <Toolbar className="mb-5">
          <SearchInput
            label="Cari pengajuan"
            placeholder="Cari nama mahasiswa atau judul..."
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
          <FilterSelect label="Filter status pengajuan" value={status} onChange={setStatus} options={SUBMISSION_STATUS_OPTIONS} />
          <DateRangeFilter
            value={range}
            onChange={(value) => {
              setRange(value);
              setPage(1);
            }}
          />
        </Toolbar>

        {list.error ? (
          <ErrorState message={list.error} onRetry={list.reload} />
        ) : (
          <>
            <DataTable
              caption="Daftar pengajuan judul"
              columns={columns}
              rows={list.data?.items ?? []}
              loading={list.loading}
              getRowKey={(row) => row.id}
              emptyMessage={query || status !== 'all' || range.from || range.to ? 'Tidak ada pengajuan yang cocok.' : 'Belum ada pengajuan judul.'}
              emptyDescription={
                query || status !== 'all' || range.from || range.to
                  ? 'Ubah kata kunci atau filter.'
                  : 'Pengajuan yang dikirim mahasiswa akan muncul di sini.'
              }
            />
            {list.data && (
              <Pagination
                page={list.data.meta.page}
                totalPages={list.data.meta.totalPages}
                totalItems={list.data.meta.totalItems}
                onChange={setPage}
              />
            )}
          </>
        )}
      </Card>

      <SubmissionDetailSheet
        submission={selected}
        onClose={() => setSelected(null)}
        onStartReview={(submission) => void startReview(submission)}
        onDecide={(submission, value) => setDecision({ submission, decision: value })}
        busy={startingId !== null}
      />

      <ConfirmDialog
        open={decision?.decision === 'APPROVED'}
        tone="primary"
        title="Setujui judul ini?"
        message={shownDecision ? <span className="font-medium text-slate-800">{shownDecision.submission.title}</span> : undefined}
        confirmLabel="Setujui Judul"
        reason={{ label: 'Catatan untuk mahasiswa', hint: `Opsional · maks. ${REVIEW_NOTE_MAX}`, maxLength: REVIEW_NOTE_MAX }}
        onClose={() => setDecision(null)}
        onConfirm={async (note) => {
          if (!decision) return;
          const updated = await reviewSubmission(decision.submission.id, 'APPROVED', note);
          afterChange(updated);
          setSelected(null);
          toast.show({
            title: 'Judul disetujui',
            description: `Skripsi ${decision.submission.student?.name ?? 'mahasiswa'} dibuat. Langkah berikutnya: tetapkan pembimbing.`,
            action: {
              label: 'Tetapkan pembimbing',
              to: updated.thesis?.id ? `/app/skripsi?assign=${updated.thesis.id}` : '/app/skripsi',
            },
          });
        }}
      />
      <ConfirmDialog
        open={decision?.decision === 'REJECTED'}
        title="Tolak judul ini?"
        message={shownDecision ? <span className="font-medium text-slate-800">{shownDecision.submission.title}</span> : undefined}
        confirmLabel="Tolak Judul"
        reason={{
          label: 'Alasan penolakan',
          required: true,
          maxLength: REVIEW_NOTE_MAX,
          hint: `Wajib · terlihat oleh mahasiswa`,
          placeholder: 'Jelaskan apa yang perlu diperbaiki.',
        }}
        onClose={() => setDecision(null)}
        onConfirm={async (note) => {
          if (!decision) return;
          const updated = await reviewSubmission(decision.submission.id, 'REJECTED', note);
          afterChange(updated);
          setSelected(null);
          toast.show({ title: 'Judul ditolak', description: 'Mahasiswa dapat mengajukan judul baru.', tone: 'info' });
        }}
      />
    </PageContainer>
  );
}
