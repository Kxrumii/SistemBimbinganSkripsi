import { Ban } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { ErrorState } from '../../components/ui/ErrorState';
import { FilterSelect } from '../../components/ui/FilterSelect';
import { GuidanceCardLink } from '../../components/ui/GuidanceCardLink';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { Textarea } from '../../components/ui/FormField';
import { SearchInput } from '../../components/ui/SearchInput';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { useApiData } from '../../hooks/useApiData';
import { formatDate } from '../../lib/format';
import {
  guidanceSessionLabel,
  INACTIVITY_DAYS,
  MIN_GUIDANCE_SESSIONS,
  PROGRESS_STEPS,
  THESIS_STAGE_FILTER_OPTIONS,
  THESIS_STATUS_LABEL,
} from '../../lib/labels';
import {
  cancelThesis,
  fetchDashboardSummary,
  fetchTheses,
  type ThesisStatus,
  type ThesisView,
} from '../../lib/monitoringApi';
import type { ThesisStage } from '../../types';

function stageLabel(stage: ThesisStage): string {
  return PROGRESS_STEPS.find((step) => step.key === stage)?.label ?? stage;
}

function stageTone(stage: ThesisStage): StatusTone {
  if (stage === 'COMPLETED') return 'success';
  if (stage === 'TITLE_APPROVED') return 'warning';
  return 'info';
}

function statusTone(status: ThesisStatus): StatusTone {
  if (status === 'COMPLETED') return 'success';
  if (status === 'CANCELLED') return 'danger';
  return 'info';
}

const PAGE_SIZE = 10;
const REASON_MIN = 10;
const REASON_MAX = 500;

const BASE_COLUMNS: DataTableColumn<ThesisView>[] = [
  {
    key: 'studentName',
    header: 'Mahasiswa',
    render: (row) => (
      <>
        <p className="text-sm font-semibold text-slate-900">{row.studentName}</p>
        <p className="text-xs text-slate-400 font-mono">{row.id}</p>
      </>
    ),
  },
  {
    key: 'title',
    header: 'Judul',
    className: 'max-w-md',
  },
  {
    key: 'currentStage',
    header: 'Tahap',
    render: (row) => (
      <div className="flex flex-col items-start gap-1.5">
        <StatusBadge label={stageLabel(row.currentStage)} tone={stageTone(row.currentStage)} />
        {row.isInactive && (
          <span className="text-[11px] font-medium text-amber-700" title={`Aktivitas terakhir ${formatDate(row.lastActivityAt)}`}>
            Tanpa aktivitas sejak {formatDate(row.lastActivityAt)}
          </span>
        )}
      </div>
    ),
  },
  {
    key: 'status',
    header: 'Status',
    render: (row) => <StatusBadge label={THESIS_STATUS_LABEL[row.status]} tone={statusTone(row.status)} />,
  },
  {
    key: 'completedGuidanceSchedules',
    header: 'Sesi',
    render: (row) => (
      <StatusBadge
        label={guidanceSessionLabel(row.completedGuidanceSchedules)}
        tone={row.completedGuidanceSchedules >= MIN_GUIDANCE_SESSIONS ? 'success' : 'neutral'}
      />
    ),
  },
  {
    key: 'supervisorName',
    header: 'Pembimbing',
    render: (row) =>
      row.supervisorName ? (
        <span className="text-sm text-slate-600">{row.supervisorName}</span>
      ) : (
        <span className="text-sm text-slate-400">Belum ditetapkan</span>
      ),
  },
];

const STATUS_OPTIONS = [
  { value: 'all', label: 'Semua Status' },
  ...(Object.keys(THESIS_STATUS_LABEL) as ThesisStatus[]).map((key) => ({ value: key, label: THESIS_STATUS_LABEL[key] })),
];

type ActivityFilter = 'all' | 'inactive';

const ACTIVITY_OPTIONS = [
  { value: 'all', label: 'Semua Aktivitas' },
  { value: 'inactive', label: `Tanpa aktivitas > ${INACTIVITY_DAYS} hari` },
];

const STAGE_OPTIONS = [
  { value: 'all', label: 'Semua Tahap' },
  ...THESIS_STAGE_FILTER_OPTIONS.map((option) => ({ value: option.key, label: option.label })),
];

export function AdminProgresView() {
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | ThesisStage>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | ThesisStatus>('all');
  const [activityFilter, setActivityFilter] = useState<ActivityFilter>('all');
  const [cancelTarget, setCancelTarget] = useState<ThesisView | null>(null);
  const [cancelReason, setCancelReason] = useState('');
  const [cancelError, setCancelError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);
  const [page, setPage] = useState(1);
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // Pencarian ke server diberi jeda agar tidak mengirim permintaan tiap ketikan
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, stageFilter, statusFilter, activityFilter]);

  const listHook = useApiData(
    () =>
      fetchTheses({
        q: debouncedQuery || undefined,
        stage: stageFilter === 'all' ? undefined : stageFilter,
        status: statusFilter === 'all' ? undefined : statusFilter,
        inactive: activityFilter === 'inactive' || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
    [debouncedQuery, stageFilter, statusFilter, activityFilter, page],
  );
  const summaryHook = useApiData(() => fetchDashboardSummary(), []);

  const reload = () => {
    listHook.reload();
    summaryHook.reload();
  };

  if (listHook.loading || summaryHook.loading) {
    return <LoadingState label="Memuat daftar skripsi..." />;
  }
  const firstError = listHook.error ?? summaryHook.error;
  if (firstError) return <ErrorState message={firstError} onRetry={reload} />;

  const list = listHook.data;
  const summary = summaryHook.data;
  if (!list || !summary || summary.role !== 'ADMIN') return null;

  const total = Object.values(summary.thesisStatuses).reduce((acc, count) => acc + count, 0);
  const inProgress = summary.thesisStatuses.ACTIVE;
  const completed = summary.thesisStatuses.COMPLETED;
  const cancelledCount = summary.thesisStatuses.CANCELLED ?? 0;

  const openCancel = (row: ThesisView) => {
    setCancelTarget(row);
    setCancelReason('');
    setCancelError(null);
  };

  const closeCancel = () => {
    if (cancelling) return;
    setCancelTarget(null);
    setCancelError(null);
  };

  const trimmedReason = cancelReason.trim();
  const reasonValid = trimmedReason.length >= REASON_MIN && trimmedReason.length <= REASON_MAX;

  const handleCancel = async () => {
    if (!cancelTarget || !reasonValid || cancelling) return;
    const confirmed = window.confirm(
      `Hentikan skripsi ${cancelTarget.studentName}? Skripsi akan menjadi baca-saja dan jadwal yang masih terbuka ikut dibatalkan.`,
    );
    if (!confirmed) return;
    setCancelling(true);
    setCancelError(null);
    try {
      await cancelThesis(cancelTarget.id, trimmedReason);
      setCancelTarget(null);
      reload();
    } catch (err) {
      setCancelError(err instanceof Error ? err.message : 'Gagal menghentikan skripsi');
    } finally {
      setCancelling(false);
    }
  };

  const columns: DataTableColumn<ThesisView>[] = [
    ...BASE_COLUMNS,
    {
      key: 'actions',
      header: 'Aksi',
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <GuidanceCardLink thesisId={row.id} label="Kartu" />
          {row.status === 'ACTIVE' ? (
            <Button variant="outline" size="sm" onClick={() => openCancel(row)}>
              <Ban size={14} /> Hentikan
            </Button>
          ) : (
            <span className="text-xs text-slate-400">Baca-saja</span>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Pemantauan Seluruh Skripsi"
        title="Monitoring Progres"
        description="Daftar seluruh skripsi beserta tahapan terakhir dan pembimbing aktif."
        actions={
          <>
            <SearchInput
              value={query}
              onChange={setQuery}
              placeholder="Cari nama atau judul..."
            />
            {/* lg:contents â†’ di desktop â‰¥1024 filter jadi anak langsung actions (persis layout lama) */}
            <div className="flex items-center gap-2 sm:gap-3 overflow-x-auto sm:overflow-x-visible sm:flex-wrap max-w-full lg:contents">
              <FilterSelect
                value={stageFilter}
                onChange={(value) => setStageFilter(value as 'all' | ThesisStage)}
                options={STAGE_OPTIONS}
                className="shrink-0"
              />
              <FilterSelect
                value={statusFilter}
                onChange={(value) => setStatusFilter(value as 'all' | ThesisStatus)}
                options={STATUS_OPTIONS}
                className="shrink-0"
              />
              <FilterSelect
                value={activityFilter}
                onChange={(value) => setActivityFilter(value as ActivityFilter)}
                options={ACTIVITY_OPTIONS}
                className="shrink-0"
              />
            </div>
          </>
        }
      />

      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        <Card>
          <p className="text-sm font-semibold text-slate-500">Total Skripsi</p>
          <h2 className="text-3xl font-bold text-slate-900 mt-2">{total}</h2>
        </Card>
        <Card>
          <p className="text-sm font-semibold text-slate-500">Sedang Berjalan</p>
          <h2 className="text-3xl font-bold text-primary mt-2">{inProgress}</h2>
          <p className={`text-xs mt-1 ${summary.inactiveTheses > 0 ? 'text-amber-700 font-medium' : 'text-slate-500'}`}>
            {summary.inactiveTheses} tanpa aktivitas &gt; {INACTIVITY_DAYS} hari
          </p>
        </Card>
        <Card>
          <p className="text-sm font-semibold text-slate-500">Selesai</p>
          <h2 className="text-3xl font-bold text-emerald-600 mt-2">{completed}</h2>
        </Card>
        <Card>
          <p className="text-sm font-semibold text-slate-500">Dihentikan</p>
          <h2 className="text-3xl font-bold text-rose-600 mt-2">{cancelledCount}</h2>
        </Card>
      </section>

      {cancelTarget && (
        <Card
          title="Hentikan Skripsi"
          description={`${cancelTarget.studentName} Â· ${cancelTarget.title}`}
        >
          <div className="flex flex-col gap-4">
            <p className="text-sm text-slate-600">
              Penghentian dilakukan atas keputusan program studi, misalnya ganti judul atau mahasiswa mengundurkan
              diri. Skripsi menjadi baca-saja, jadwal yang masih terbuka ikut dibatalkan, dan mahasiswa dapat
              mengajukan judul baru.
            </p>
            <Textarea
              id="cancel-reason"
              label="Alasan penghentian"
              required
              value={cancelReason}
              maxLength={REASON_MAX}
              onChange={(event) => setCancelReason(event.target.value)}
              hint={`${trimmedReason.length}/${REASON_MAX} karakter, minimal ${REASON_MIN}.`}
            />
            {cancelError && (
              <p className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-xl p-3">{cancelError}</p>
            )}
            <div className="flex flex-wrap justify-end gap-3">
              <Button variant="outline" onClick={closeCancel} disabled={cancelling}>
                Batal
              </Button>
              <Button variant="danger" onClick={handleCancel} disabled={!reasonValid || cancelling}>
                <Ban size={16} /> {cancelling ? 'Menghentikan...' : 'Hentikan Skripsi'}
              </Button>
            </div>
          </div>
        </Card>
      )}

      <Card title="Daftar Skripsi" className="overflow-hidden">
        <DataTable
          columns={columns}
          rows={list.items}
          getRowKey={(row) => row.id}
          emptyMessage="Tidak ada skripsi yang cocok dengan filter."
        />
        <Pagination
          page={list.meta.page}
          totalPages={list.meta.totalPages}
          totalItems={list.meta.totalItems}
          onChange={setPage}
        />
      </Card>
    </div>
  );
}

