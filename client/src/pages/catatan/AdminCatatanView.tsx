import { useEffect, useState } from 'react';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { Select } from '../../components/ui/FormField';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { SearchInput } from '../../components/ui/SearchInput';
import { useApiData } from '../../hooks/useApiData';
import { fetchTheses } from '../../lib/monitoringApi';
import { NotesHistory } from './NotesHistory';

const SEARCH_PAGE_SIZE = 20;

/** Admin membaca catatan semua skripsi tanpa menulis (api-contract §7, F6-03). */
export function AdminCatatanView() {
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedId, setSelectedId] = useState<string | null>(null);

  // Pencarian ke server diberi jeda agar tidak mengirim permintaan tiap ketikan.
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  const thesisList = useApiData(
    () => fetchTheses({ q: debouncedQuery || undefined, pageSize: SEARCH_PAGE_SIZE }),
    [debouncedQuery],
  );

  const theses = thesisList.data?.items ?? [];
  const thesis = theses.find((item) => item.id === selectedId) ?? theses[0] ?? null;
  const totalMatches = thesisList.data?.meta.totalItems ?? 0;

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-5xl mx-auto">
      <PageHeader
        eyebrow="Audit & Catatan Append-Only"
        title="Catatan Dosen Pembimbing"
        description="Telusuri catatan dan koreksi dosen pada setiap skripsi. Admin hanya dapat membaca; catatan ditulis oleh dosen pembimbing."
      />

      <div className="flex flex-col md:flex-row md:items-end gap-3">
        <SearchInput value={query} onChange={setQuery} placeholder="Cari judul atau mahasiswa..." className="md:mb-0.5" />
        {thesis && (
          <div className="flex-1 min-w-0">
            <Select
              label="Skripsi"
              value={thesis.id}
              onChange={(event) => setSelectedId(event.target.value)}
              hint={totalMatches > theses.length ? `${theses.length} dari ${totalMatches} hasil, persempit pencarian` : undefined}
            >
              {theses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.studentName} — {item.title}
                </option>
              ))}
            </Select>
          </div>
        )}
      </div>

      {thesisList.loading ? (
        <LoadingState label="Memuat daftar skripsi..." />
      ) : thesisList.error ? (
        <ErrorState message={thesisList.error} onRetry={thesisList.reload} />
      ) : !thesis ? (
        <EmptyState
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
    </div>
  );
}
