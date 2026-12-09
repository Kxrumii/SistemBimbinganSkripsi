import { useApiData } from '../../hooks/useApiData';
import { fetchThesisRevisions } from '../../lib/revisionApi';

/**
 * Nomor versi terbaru skripsi (0 bila belum ada revisi), diambil dari server
 * agar tetap benar walau riwayat sedang difilter atau berada di halaman lain.
 */
export function useLatestRevisionVersion(thesisId: string | null, reloadKey = 0): number | null {
  const latest = useApiData(
    () =>
      thesisId
        ? fetchThesisRevisions(thesisId, { pageSize: 1 }).then((result) => result.data[0]?.versionNumber ?? 0)
        : Promise.resolve(null),
    [thesisId, reloadKey],
  );

  return latest.data;
}
