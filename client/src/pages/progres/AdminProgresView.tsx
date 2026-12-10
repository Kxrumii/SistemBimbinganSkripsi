import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Ban, CheckCircle2, GraduationCap, Hourglass, XCircle } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { ErrorState } from '../../components/ui/ErrorState';
import { FilterSelect } from '../../components/ui/FilterSelect';
import { GuidanceCardLink } from '../../components/ui/GuidanceCardLink';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { StatCard, StatGrid } from '../../components/ui/StatCard';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { Toolbar } from '../../components/ui/Toolbar';
import { useApiData } from '../../hooks/useApiData';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useToast } from '../../hooks/useToast';
import { formatDate } from '../../lib/format';
import {
  guidanceSessionLabel,
  INACTIVITY_DAYS,
  MIN_GUIDANCE_SESSIONS,
  stageLabel,
  THESIS_STAGE_FILTER_OPTIONS,
  THESIS_STATUS_LABEL,
} from '../../lib/labels';
import { cancelThesis, fetchDashboardSummary, fetchTheses, type ThesisStatus, type ThesisView } from '../../lib/monitoringApi';
import type { ThesisStage } from '../../types';

const PAGE_SIZE = 10;
const REASON_MIN = 10;
const REASON_MAX = 500;

function stageTone(stage: ThesisStage): StatusTone {
  if (stage === 'COMPLETED') return 'success';
  if (stage === 'TITLE_APPROVED') return 'warning';
  return 'info';
}

function thesisStatusTone(status: ThesisStatus): StatusTone {
  if (status === 'COMPLETED') return 'success';
  if (status === 'CANCELLED') return 'danger';
  return 'info';
}

const STATUS_OPTIONS = [
  { value: 'all', label: 'Semua status' },
  ...(Object.keys(THESIS_STATUS_LABEL) as ThesisStatus[]).map((key) => ({ value: key, label: THESIS_STATUS_LABEL[key] })),
];
const STAGE_OPTIONS = [
  { value: 'all', label: 'Semua tahap' },
  ...THESIS_STAGE_FILTER_OPTIONS.map((option) => ({ value: option.key, label: option.label })),
];
const ACTIVITY_OPTIONS = [
  { value: 'all', label: 'Semua aktivitas' },
  { value: 'inactive', label: `Tanpa aktivitas > ${INACTIVITY_DAYS} hari` },
];

export function AdminProgresView() {
  const toast = useToast();
  const [params, setParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const [cancelTarget, setCancelTarget] = useState<ThesisView | null>(null);
  const debouncedQuery = useDebouncedValue(query.trim(), 300);

  // Filter disimpan di URL agar tautan dari dashboard langsung terfilter.
  const stage = params.get('stage') ?? 'all';
  const status = params.get('status') ?? 'all';
  const activity = params.get('activity') ?? 'all';
  // Filter juga bisa berubah lewat URL (kartu statistik, dashboard): kembali ke halaman 1.
  const filterKey = `${stage}|${status}|${activity}`;
  const [lastFilterKey, setLastFilterKey] = useState(filterKey);
  if (filterKey !== lastFilterKey) {
    setLastFilterKey(filterKey);
    setPage(1);
  }
  const setFilter = (key: string, value: string) => {
    setParams(
      (current) => {
        if (value === 'all') current.delete(key);
        else current.set(key, value);
        return current;
      },
      { replace: true },
    );
    setPage(1);
  };

  const listHook = useApiData(
    () =>
      fetchTheses({
        q: debouncedQuery || undefined,
        stage: stage === 'all' ? undefined : (stage as ThesisStage),
        status: status === 'all' ? undefined : (status as ThesisStatus),
        inactive: activity === 'inactive' || undefined,
        page,
        pageSize: PAGE_SIZE,
      }),
    [debouncedQuery, stage, status, activity, page],
  );
  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const summary = summaryHook.data?.role === 'ADMIN' ? summaryHook.data : null;
  const statuses = summary?.thesisStatuses;
  const total = statuses ? Object.values(statuses).reduce((acc, count) => acc + count, 0) : null;
  const filtered = Boolean(debouncedQuery) || stage !== 'all' || status !== 'all' || activity !== 'all';

  const columns: DataTableColumn<ThesisView>[] = [
    {
      key: 'student',
      header: 'Mahasiswa & Judul',
      mobile: 'title',
      className: 'min-w-[18rem]',
      render: (row) => (
        <>
          <p className="font-semibold text-slate-900">{row.studentName}</p>
          <p className="mt-0.5 line-clamp-2 break-words text-sm text-slate-600">{row.title}</p>
        </>
      ),
    },
    {
      key: 'stage',
      header: 'Tahap',
      render: (row) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge label={stageLabel(row.currentStage)} tone={stageTone(row.currentStage)} />
          {row.status !== 'ACTIVE' && (
            <StatusBadge label={THESIS_STATUS_LABEL[row.status]} tone={thesisStatusTone(row.status)} />
          )}
          {row.isInactive && row.status === 'ACTIVE' && (
            <span className="text-xs font-medium text-amber-700">Aktivitas terakhir {formatDate(row.lastActivityAt)}</span>
          )}
        </div>
      ),
    },
    {
      key: 'sessions',
      header: 'Sesi',
      className: 'whitespace-nowrap',
      render: (row) => (
        <span
          className={
            row.completedGuidanceSchedules >= MIN_GUIDANCE_SESSIONS ? 'font-semibold text-emerald-700' : 'text-slate-700'
          }
        >
          {guidanceSessionLabel(row.completedGuidanceSchedules)}
        </span>
      ),
    },
    {
      key: 'supervisor',
      header: 'Pembimbing',
      render: (row) => row.supervisorName ?? <span className="text-slate-500">Belum ditetapkan</span>,
    },
    {
      key: 'actions',
      header: 'Aksi',
      mobile: 'actions',
      align: 'right',
      render: (row) => (
        <div className="flex flex-wrap justify-end gap-2">
          <GuidanceCardLink thesisId={row.id} label="Kartu" />
          {row.status === 'ACTIVE' && (
            <Button variant="ghost" size="sm" className="text-rose-700 hover:bg-rose-50" onClick={() => setCancelTarget(row)}>
              <Ban size={14} aria-hidden="true" /> Hentikan
            </Button>
          )}
        </div>
      ),
    },
  ];

  const list = listHook.data;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Monitoring"
        title="Monitoring Progres"
        description="Pantau tahapan seluruh skripsi, jumlah sesi bimbingan, dan skripsi yang lama tanpa aktivitas."
      />

      <StatGrid columns={4}>
        <StatCard label="Total skripsi" value={total ?? '—'} icon={GraduationCap} to="/app/progres" />
        <StatCard
          label="Berjalan"
          value={statuses?.ACTIVE ?? '—'}
          hint={summary ? `${summary.inactiveTheses} tanpa aktivitas > ${INACTIVITY_DAYS} hari` : undefined}
          icon={Hourglass}
          tone={summary && summary.inactiveTheses > 0 ? 'warning' : 'default'}
          to="/app/progres?status=ACTIVE"
        />
        <StatCard label="Selesai" value={statuses?.COMPLETED ?? '—'} icon={CheckCircle2} tone="success" to="/app/progres?status=COMPLETED" />
        <StatCard label="Dihentikan" value={statuses?.CANCELLED ?? '—'} icon={XCircle} tone="danger" to="/app/progres?status=CANCELLED" />
      </StatGrid>

      <Card>
        <Toolbar className="mb-5">
          <SearchInput
            label="Cari skripsi"
            placeholder="Cari nama atau judul..."
            value={query}
            onChange={(value) => {
              setQuery(value);
              setPage(1);
            }}
          />
          <FilterSelect label="Filter tahap" value={stage} onChange={(value) => setFilter('stage', value)} options={STAGE_OPTIONS} />
          <FilterSelect label="Filter status" value={status} onChange={(value) => setFilter('status', value)} options={STATUS_OPTIONS} />
          <FilterSelect
            label="Filter aktivitas"
            value={activity}
            onChange={(value) => setFilter('activity', value)}
            options={ACTIVITY_OPTIONS}
          />
        </Toolbar>
        {listHook.error ? (
          <ErrorState message={listHook.error} onRetry={listHook.reload} />
        ) : (
          <>
            <DataTable
              caption="Daftar skripsi"
              columns={columns}
              rows={list?.items ?? []}
              loading={listHook.loading}
              getRowKey={(row) => row.id}
              emptyMessage={filtered ? 'Tidak ada skripsi yang cocok' : 'Belum ada skripsi'}
              emptyDescription={
                filtered ? 'Ubah kata kunci atau filter.' : 'Skripsi dibuat otomatis saat judul mahasiswa disetujui.'
              }
            />
            {list && (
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

      <ConfirmDialog
        open={cancelTarget !== null}
        title="Hentikan skripsi?"
        tone="danger"
        confirmLabel="Hentikan Skripsi"
        message={
          cancelTarget && (
            <>
              Skripsi <strong>{cancelTarget.studentName}</strong> menjadi baca-saja dan jadwal yang masih terbuka ikut
              dibatalkan. Mahasiswa dapat mengajukan judul baru.
            </>
          )
        }
        reason={{
          label: 'Alasan penghentian',
          placeholder: 'Contoh: mahasiswa mengganti topik atas keputusan program studi.',
          required: true,
          minLength: REASON_MIN,
          maxLength: REASON_MAX,
        }}
        onConfirm={async (reason) => {
          if (!cancelTarget) return;
          await cancelThesis(cancelTarget.id, reason);
          toast.show({ title: 'Skripsi dihentikan', description: `${cancelTarget.studentName} kini berstatus baca-saja.` });
          listHook.reload();
          summaryHook.reload();
        }}
        onClose={() => setCancelTarget(null)}
      />
    </PageContainer>
  );
}
