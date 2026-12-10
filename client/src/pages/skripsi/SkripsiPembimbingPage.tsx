import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { History, UserCheck } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { ErrorState } from '../../components/ui/ErrorState';
import { FilterSelect, type FilterOption } from '../../components/ui/FilterSelect';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Tabs } from '../../components/ui/Tabs';
import { Toolbar } from '../../components/ui/Toolbar';
import { useActionCounts } from '../../hooks/useActionCounts';
import { useApiData } from '../../hooks/useApiData';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { useToast } from '../../hooks/useToast';
import { stageLabel, THESIS_STATUS_LABEL } from '../../lib/labels';
import { fetchThesis, fetchTheses, type ThesisStatus, type ThesisView } from '../../lib/monitoringApi';
import { AssignSupervisorSheet } from './AssignSupervisorSheet';
import { SupervisorHistorySheet } from './SupervisorHistorySheet';

const PAGE_SIZE = 10;
const STATUS_FILTER: FilterOption[] = [
  { value: 'all', label: 'Semua status' },
  { value: 'ACTIVE', label: 'Aktif' },
  { value: 'COMPLETED', label: 'Selesai' },
  { value: 'CANCELLED', label: 'Dihentikan' },
];

type View = 'unassigned' | 'all';

export function SkripsiPembimbingPage() {
  const toast = useToast();
  const { counts, refresh: refreshCounts } = useActionCounts();
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('all');
  const [page, setPage] = useState(1);
  const [assigning, setAssigning] = useState<ThesisView | null>(null);
  const [historyOf, setHistoryOf] = useState<ThesisView | null>(null);
  const query = useDebouncedValue(search.trim(), 300);

  const unassignedCount = counts.skripsi ?? 0;
  // Tampilan bawaan dipilih sekali (lihat ScheduleBoard): setelah pembimbing terakhir
  // ditetapkan, daftar tidak berpindah sendiri ke "Semua skripsi".
  const [defaultView, setDefaultView] = useState<View | null>(null);
  if (defaultView === null && counts.skripsi !== undefined) setDefaultView(counts.skripsi > 0 ? 'unassigned' : 'all');
  const viewParam = params.get('view');
  const view: View = viewParam === 'unassigned' || viewParam === 'all' ? viewParam : (defaultView ?? 'all');
  const setView = (next: View) => {
    setParams(
      (current) => {
        current.set('view', next);
        return current;
      },
      { replace: true },
    );
    setPage(1);
  };

  // Deep link `?assign=<thesisId>` dari toast persetujuan judul dan dashboard.
  const assignId = params.get('assign');
  useEffect(() => {
    if (!assignId) return;
    let cancelled = false;
    fetchThesis(assignId)
      .then((thesis) => {
        if (!cancelled && thesis.status === 'ACTIVE') setAssigning(thesis);
      })
      .catch(() => undefined)
      .finally(() => {
        if (cancelled) return;
        setParams(
          (current) => {
            current.delete('assign');
            return current;
          },
          { replace: true },
        );
      });
    return () => {
      cancelled = true;
    };
  }, [assignId, setParams]);

  const list = useApiData(
    () =>
      fetchTheses({
        q: query || undefined,
        ...(view === 'unassigned'
          ? { stage: 'TITLE_APPROVED', status: 'ACTIVE' as ThesisStatus }
          : { status: status === 'all' ? undefined : (status as ThesisStatus) }),
        page,
        pageSize: PAGE_SIZE,
      }),
    [query, status, page, view],
  );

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
          <StatusBadge label={stageLabel(row.currentStage)} tone={row.currentStage === 'TITLE_APPROVED' ? 'warning' : 'info'} />
          {row.status !== 'ACTIVE' && (
            <StatusBadge label={THESIS_STATUS_LABEL[row.status]} tone={row.status === 'CANCELLED' ? 'danger' : 'success'} />
          )}
        </div>
      ),
    },
    {
      key: 'supervisor',
      header: 'Pembimbing aktif',
      render: (row) =>
        row.supervisorName ? (
          <span className="font-medium text-slate-900">{row.supervisorName}</span>
        ) : (
          <span className="font-medium text-amber-700">Belum ditetapkan</span>
        ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      mobile: 'actions',
      align: 'right',
      render: (row) => (
        <div className="flex flex-wrap justify-end gap-2">
          <Button size="sm" variant="ghost" onClick={() => setHistoryOf(row)}>
            <History size={14} aria-hidden="true" /> Riwayat
          </Button>
          {row.status === 'ACTIVE' && (
            <Button size="sm" variant={row.supervisorId ? 'outline' : 'primary'} onClick={() => setAssigning(row)}>
              <UserCheck size={14} aria-hidden="true" /> {row.supervisorId ? 'Ganti' : 'Tetapkan'}
            </Button>
          )}
        </div>
      ),
    },
  ];

  const data = list.data;
  const filtered = Boolean(query) || (view === 'all' && status !== 'all');

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Administrasi"
        title="Skripsi & Pembimbing"
        description="Tetapkan atau ganti satu dosen pembimbing utama per skripsi. Riwayat penugasan selalu tersimpan."
      />

      <Card>
        <Tabs
          label="Tampilan daftar skripsi"
          value={view}
          onChange={(id) => setView(id as View)}
          items={[
            { id: 'unassigned', label: 'Tanpa pembimbing', count: unassignedCount, attention: unassignedCount > 0 },
            { id: 'all', label: 'Semua' },
          ]}
        >
          <Toolbar className="mb-5">
            <SearchInput
              label="Cari skripsi"
              placeholder="Cari nama atau judul..."
              value={search}
              onChange={(value) => {
                setSearch(value);
                setPage(1);
              }}
            />
            {view === 'all' && (
              <FilterSelect
                label="Filter status skripsi"
                value={status}
                onChange={(value) => {
                  setStatus(value);
                  setPage(1);
                }}
                options={STATUS_FILTER}
              />
            )}
          </Toolbar>
          {list.error ? (
            <ErrorState message={list.error} onRetry={list.reload} />
          ) : (
            <>
              <DataTable
                caption="Daftar skripsi"
                columns={columns}
                rows={data?.items ?? []}
                loading={list.loading}
                getRowKey={(row) => row.id}
                emptyMessage={
                  filtered
                    ? 'Tidak ada skripsi yang cocok'
                    : view === 'unassigned'
                      ? 'Semua skripsi sudah punya pembimbing'
                      : 'Belum ada skripsi'
                }
                emptyDescription={
                  filtered
                    ? 'Ubah kata kunci atau filter.'
                    : view === 'unassigned'
                      ? 'Skripsi baru muncul di sini setelah judul mahasiswa disetujui.'
                      : 'Skripsi dibuat otomatis saat judul mahasiswa disetujui.'
                }
              />
              {data && (
                <Pagination
                  page={data.meta.page}
                  totalPages={data.meta.totalPages}
                  totalItems={data.meta.totalItems}
                  onChange={setPage}
                />
              )}
            </>
          )}
        </Tabs>
      </Card>

      <AssignSupervisorSheet
        thesis={assigning}
        onClose={() => setAssigning(null)}
        onDone={({ replacing, supervisorName, thesis }) => {
          setAssigning(null);
          list.reload();
          refreshCounts();
          toast.show({
            title: replacing ? 'Pembimbing diganti' : 'Pembimbing ditetapkan',
            description: `${supervisorName} kini membimbing ${thesis.studentName}.`,
          });
        }}
      />
      <SupervisorHistorySheet thesis={historyOf} onClose={() => setHistoryOf(null)} />
    </PageContainer>
  );
}
