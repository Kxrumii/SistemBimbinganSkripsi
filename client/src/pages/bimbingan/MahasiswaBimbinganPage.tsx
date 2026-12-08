import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Card } from '../../components/ui/Card';
import { DataTable, type DataTableColumn } from '../../components/ui/DataTable';
import { ErrorState } from '../../components/ui/ErrorState';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useFetched } from '../../hooks/useFetched';
import { buttonClassName } from '../../lib/buttonStyles';
import { fetchTheses, stageLabel, thesisStatusLabel, type ThesisRow } from '../../lib/userManagementApi';

export function MahasiswaBimbinganPage() {
  const [search, setSearch] = useState('');
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [search]);

  const list = useFetched((signal) => fetchTheses({ q: query, page }, signal), `${query}|${page}`);

  const columns: DataTableColumn<ThesisRow>[] = [
    {
      key: 'student',
      header: 'Mahasiswa',
      render: (row) => (
        <>
          <p className="text-sm font-semibold text-slate-900 wrap-anywhere">{row.student.name}</p>
          {row.student.email && <p className="text-xs text-slate-400 wrap-anywhere">{row.student.email}</p>}
        </>
      ),
    },
    { key: 'title', header: 'Judul', className: 'max-w-md wrap-anywhere' },
    {
      key: 'stage',
      header: 'Tahap',
      render: (row) => <StatusBadge label={stageLabel(row.currentStage)} tone="info" />,
    },
    {
      key: 'status',
      header: 'Status',
      render: (row) => (
        <StatusBadge
          label={thesisStatusLabel(row.status)}
          tone={row.status === 'ACTIVE' ? 'success' : row.status === 'CANCELLED' ? 'danger' : 'neutral'}
        />
      ),
    },
    {
      key: 'actions',
      header: 'Aksi',
      render: (row) => (
        <div className="flex justify-end">
          <Link to={`/app/progres/${row.id}/kartu`} className={buttonClassName('outline', 'sm')}>
            Kartu Bimbingan
          </Link>
        </div>
      ),
    },
  ];

  const meta = list.data?.meta;

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Bimbingan"
        title="Mahasiswa Bimbingan"
        description="Mahasiswa yang saat ini Anda bimbing sebagai pembimbing utama."
        actions={<SearchInput value={search} onChange={setSearch} placeholder="Cari judul atau nama mahasiswa..." />}
      />

      {list.error ? (
        <ErrorState message={list.error} onRetry={list.reload} />
      ) : (
        <Card title="Daftar Mahasiswa Bimbingan" className="overflow-hidden">
          {list.loading && !list.data ? (
            <LoadingState label="Memuat mahasiswa bimbingan..." />
          ) : (
            <DataTable
              columns={columns}
              rows={list.data?.items ?? []}
              getRowKey={(row) => row.id}
              emptyMessage="Belum ada mahasiswa bimbingan aktif."
            />
          )}
        </Card>
      )}

      <Pagination page={page} totalPages={meta?.totalPages ?? 1} totalItems={meta?.totalItems ?? 0} onChange={setPage} />
    </div>
  );
}

export default MahasiswaBimbinganPage;