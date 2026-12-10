import { useCallback } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useApiData } from '../../hooks/useApiData';
import { fetchTheses, type ThesisView } from '../../lib/monitoringApi';

/**
 * Skripsi terpilih untuk halaman dosen (Revisi, Catatan). Pilihan disimpan di
 * `?thesis=` agar konteks ikut terbawa antar halaman dan bisa ditautkan langsung.
 * Daftar sudah ter-scope ke bimbingan aktif dosen (RBAC-07).
 */
export function useSupervisedThesis() {
  const [params, setParams] = useSearchParams();
  const list = useApiData(() => fetchTheses({ pageSize: 100 }), []);
  const theses: ThesisView[] = list.data?.items ?? [];
  const requested = params.get('thesis');
  const thesis = theses.find((item) => item.id === requested) ?? theses[0] ?? null;
  // `?thesis=` menunjuk skripsi di luar daftar (mis. bimbingan sudah berakhir): halaman
  // menampilkan skripsi pertama dan memberi tahu, bukan diam-diam berpindah mahasiswa.
  const missingRequested = Boolean(requested && list.data && thesis?.id !== requested);

  const select = useCallback(
    (id: string) =>
      setParams(
        (current) => {
          current.set('thesis', id);
          return current;
        },
        { replace: true },
      ),
    [setParams],
  );

  return { list, theses, thesis, select, missingRequested };
}
