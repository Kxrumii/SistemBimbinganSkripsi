import { useEffect, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { ErrorState } from '../../components/ui/ErrorState';
import { FilterSelect } from '../../components/ui/FilterSelect';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { useApiData } from '../../hooks/useApiData';
import { PROGRESS_STEPS, THESIS_STAGE_FILTER_OPTIONS } from '../../lib/labels';
import { fetchDashboardSummary, fetchTheses, type ThesisView } from '../../lib/monitoringApi';
import type { ThesisStage } from '../../types';

function stageLabel(stage: ThesisStage): string {
  return PROGRESS_STEPS.find((step) => step.key === stage)?.label ?? stage;
}

function stageTone(stage: ThesisStage): StatusTone {
  if (stage === 'COMPLETED') return 'success';
  if (stage === 'TITLE_APPROVED') return 'warning';
  return 'info';
}

const PAGE_SIZE = 10;

const COLUMNS: DataTableColumn<ThesisView>[] = [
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
    render: (row) => <StatusBadge label={stageLabel(row.currentStage)} tone={stageTone(row.currentStage)} />,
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

const STAGE_OPTIONS = [
  { value: 'all', label: 'Semua Tahap' },
  ...THESIS_STAGE_FILTER_OPTIONS.map((option) => ({ value: option.key, label: option.label })),
];

export function AdminProgresView() {
  const [query, setQuery] = useState('');
  const [stageFilter, setStageFilter] = useState<'all' | ThesisStage>('all');
  const [page, setPage] = useState(1);
  const [debouncedQuery, setDebouncedQuery] = useState('');

  // Pencarian ke server diberi jeda agar tidak mengirim permintaan tiap ketikan
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, stageFilter]);

  const listHook = useApiData(
    () =>
      fetchTheses({
        q: debouncedQuery || undefined,
        stage: stageFilter === 'all' ? undefined : stageFilter,
        page,
        pageSize: PAGE_SIZE,
      }),
    [debouncedQuery, stageFilter, page],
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

  const total = Object.values(summary.theses).reduce((acc, count) => acc + count, 0);
  const inProgress = summary.thesisStatuses.ACTIVE;
  const completed = summary.thesisStatuses.COMPLETED;

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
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
            <FilterSelect
              value={stageFilter}
              onChange={(value) => setStageFilter(value as 'all' | ThesisStage)}
              options={STAGE_OPTIONS}
            />
          </>
        }
      />

      <section className="grid grid-cols-1 sm:grid-cols-3 gap-6">
        <Card>
          <p className="text-sm font-semibold text-slate-500">Total Skripsi</p>
          <h2 className="text-3xl font-bold text-slate-900 mt-2">{total}</h2>
        </Card>
        <Card>
          <p className="text-sm font-semibold text-slate-500">Sedang Berjalan</p>
          <h2 className="text-3xl font-bold text-primary mt-2">{inProgress}</h2>
        </Card>
        <Card>
          <p className="text-sm font-semibold text-slate-500">Selesai</p>
          <h2 className="text-3xl font-bold text-emerald-600 mt-2">{completed}</h2>
        </Card>
      </section>

      <Card title="Daftar Skripsi" className="overflow-hidden">
        <DataTable
          columns={COLUMNS}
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
