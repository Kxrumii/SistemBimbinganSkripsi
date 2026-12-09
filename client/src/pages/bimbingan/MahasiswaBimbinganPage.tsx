import { useState } from 'react';
import { Link } from 'react-router-dom';
import { ClipboardList, FolderOpen, MessageSquare, TrendingUp } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { Toolbar } from '../../components/ui/Toolbar';
import { useApiData } from '../../hooks/useApiData';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { buttonClassName } from '../../lib/buttonStyles';
import { formatDate } from '../../lib/format';
import { guidanceSessionLabel, MIN_GUIDANCE_SESSIONS, stageLabel, THESIS_STATUS_LABEL } from '../../lib/labels';
import { fetchTheses, type ThesisView } from '../../lib/monitoringApi';

const PAGE_SIZE = 10;

export function MahasiswaBimbinganPage() {
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const query = useDebouncedValue(search.trim(), 300);

  // GET /theses sudah ter-scope ke bimbingan aktif dosen (RBAC-07).
  const list = useApiData(() => fetchTheses({ q: query || undefined, page, pageSize: PAGE_SIZE }), [query, page]);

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
          <StatusBadge label={stageLabel(row.currentStage)} tone="info" />
          {row.status !== 'ACTIVE' && (
            <StatusBadge label={THESIS_STATUS_LABEL[row.status]} tone={row.status === 'CANCELLED' ? 'danger' : 'success'} />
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
      key: 'actions',
      header: 'Buka',
      mobile: 'actions',
      align: 'right',
      render: (row) => {
        const context = `?thesis=${row.id}`;
        return (
          <div className="flex flex-wrap justify-end gap-1.5">
            <Link to={`/app/progres${context}`} className={buttonClassName('ghost', 'sm')} aria-label={`Progres ${row.studentName}`}>
              <TrendingUp size={14} aria-hidden="true" /> Progres
            </Link>
            <Link to={`/app/revisi${context}`} className={buttonClassName('ghost', 'sm')} aria-label={`Revisi ${row.studentName}`}>
              <FolderOpen size={14} aria-hidden="true" /> Revisi
            </Link>
            <Link to={`/app/catatan${context}`} className={buttonClassName('ghost', 'sm')} aria-label={`Catatan ${row.studentName}`}>
              <MessageSquare size={14} aria-hidden="true" /> Catatan
            </Link>
            <Link
              to={`/app/progres/${row.id}/kartu`}
              className={buttonClassName('outline', 'sm')}
              aria-label={`Kartu bimbingan ${row.studentName}`}
            >
              <ClipboardList size={14} aria-hidden="true" /> Kartu
            </Link>
          </div>
        );
      },
    },
  ];

  const data = list.data;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Bimbingan"
        title="Mahasiswa Bimbingan"
        description="Mahasiswa yang Anda bimbing. Buka progres, berkas revisi, catatan, atau kartu bimbingan per mahasiswa."
      />
      <Card>
        <Toolbar className="mb-5">
          <SearchInput
            label="Cari mahasiswa bimbingan"
            placeholder="Cari nama atau judul..."
            value={search}
            onChange={(value) => {
              setSearch(value);
              setPage(1);
            }}
          />
        </Toolbar>
        {list.error ? (
          <ErrorState message={list.error} onRetry={list.reload} />
        ) : (
          <>
            <DataTable
              caption="Daftar mahasiswa bimbingan"
              columns={columns}
              rows={data?.items ?? []}
              loading={list.loading}
              getRowKey={(row) => row.id}
              emptyMessage={query ? 'Tidak ada mahasiswa yang cocok' : 'Belum ada mahasiswa bimbingan'}
              emptyDescription={
                query ? 'Ubah kata kunci pencarian.' : 'Daftar terisi setelah admin prodi menetapkan Anda sebagai pembimbing.'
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
      </Card>
    </PageContainer>
  );
}
