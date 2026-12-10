import { useSearchParams } from 'react-router-dom';
import { useState } from 'react';
import { SearchX } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Select } from '../../components/ui/FormField';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchInput } from '../../components/ui/SearchInput';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { useApiData } from '../../hooks/useApiData';
import { useDebouncedValue } from '../../hooks/useDebouncedValue';
import { fetchTheses } from '../../lib/monitoringApi';
import { NotesHistory } from './NotesHistory';

const SEARCH_PAGE_SIZE = 20;

/** Admin membaca catatan semua skripsi tanpa menulis (api-contract §7, F6-03). */
export function AdminCatatanView() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query.trim(), 300);

  const thesisList = useApiData(
    () => fetchTheses({ q: debouncedQuery || undefined, pageSize: SEARCH_PAGE_SIZE }),
    [debouncedQuery],
  );

  const theses = thesisList.data?.items ?? [];
  const requested = searchParams.get('thesis');
  const thesis = theses.find((item) => item.id === requested) ?? theses[0] ?? null;
  const totalMatches = thesisList.data?.meta.totalItems ?? 0;

  const select = (id: string) =>
    setSearchParams(
      (params) => {
        params.set('thesis', id);
        return params;
      },
      { replace: true },
    );

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Monitoring"
        title="Catatan Dosen"
        description="Telusuri catatan dan koreksi dosen pada setiap skripsi. Catatan hanya ditulis oleh dosen pembimbing."
      />

      <Card>
        <div className="grid gap-3 md:grid-cols-[minmax(0,18rem)_minmax(0,1fr)] md:items-end">
          <div>
            <p className="mb-1.5 text-sm font-semibold text-slate-700" aria-hidden="true">
              Cari skripsi
            </p>
            <SearchInput label="Cari skripsi" value={query} onChange={setQuery} placeholder="Nama mahasiswa atau judul..." />
          </div>
          {thesis && (
            <Select
              label="Skripsi"
              value={thesis.id}
              onChange={(event) => select(event.target.value)}
              hint={totalMatches > theses.length ? `${theses.length} dari ${totalMatches} hasil` : `${theses.length} hasil`}
            >
              {theses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.studentName} — {item.title}
                </option>
              ))}
            </Select>
          )}
        </div>
        {thesis && (
          <p className="mt-3 text-sm text-slate-600">
            Pembimbing: <span className="font-semibold text-slate-800">{thesis.supervisorName ?? 'Belum ditetapkan'}</span>
          </p>
        )}
      </Card>

      {thesisList.error ? (
        <ErrorState message={thesisList.error} onRetry={thesisList.reload} />
      ) : thesisList.loading && !thesisList.data ? (
        <ListSkeleton rows={3} label="Memuat daftar skripsi..." />
      ) : !thesis ? (
        <EmptyState
          icon={SearchX}
          title={debouncedQuery ? 'Skripsi tidak ditemukan' : 'Belum ada skripsi'}
          description={debouncedQuery ? 'Ubah kata kunci pencarian.' : 'Catatan tampil setelah ada skripsi yang berjalan.'}
        />
      ) : (
        <NotesHistory
          key={thesis.id}
          thesisId={thesis.id}
          emptyDescription="Dosen pembimbing belum menulis catatan untuk skripsi ini."
        />
      )}
    </PageContainer>
  );
}
