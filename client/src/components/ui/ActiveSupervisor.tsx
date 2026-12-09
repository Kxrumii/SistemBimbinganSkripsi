import { useApiData } from '../../hooks/useApiData';
import { fetchAssignments } from '../../lib/userManagementApi';
import { LoadingState } from './LoadingState';

/** Pembimbing aktif sebuah skripsi. `thesisId` kosong berarti judul belum disetujui. */
export function ActiveSupervisor({ thesisId }: { thesisId: string | null | undefined }) {
  const result = useApiData(() => (thesisId ? fetchAssignments(thesisId) : Promise.resolve([])), [thesisId]);

  if (!thesisId) {
    return <p className="text-sm text-slate-500">Judul belum disetujui, pembimbing belum ditetapkan.</p>;
  }
  if (result.loading) return <LoadingState label="Memuat pembimbing..." className="py-2 justify-start" />;
  if (result.error) return <p className="text-sm text-rose-600">{result.error}</p>;

  const active = result.data?.find((item) => item.endedAt === null);
  if (!active) return <p className="text-sm text-slate-500">Belum ada pembimbing yang ditetapkan.</p>;

  return (
    <div>
      <p className="font-semibold text-slate-900 wrap-anywhere">{active.supervisor.name}</p>
      <p className="text-sm text-slate-500 wrap-anywhere">{active.supervisor.email}</p>
    </div>
  );
}
