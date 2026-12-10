import { ErrorState } from '../../components/ui/ErrorState';
import { Sheet } from '../../components/ui/Sheet';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useApiData } from '../../hooks/useApiData';
import { useRetained } from '../../hooks/useRetained';
import { formatDateTime } from '../../lib/format';
import type { ThesisView } from '../../lib/monitoringApi';
import { fetchAssignments } from '../../lib/userManagementApi';

/** Riwayat penugasan pembimbing (ADMIN melihat alasan dan penetap). */
export function SupervisorHistorySheet({ thesis, onClose }: { thesis: ThesisView | null; onClose: () => void }) {
  const shown = useRetained(thesis);
  const history = useApiData(() => (thesis ? fetchAssignments(thesis.id) : Promise.resolve(null)), [thesis?.id]);
  const rows = [...(history.data ?? [])].sort((a, b) => Date.parse(b.assignedAt) - Date.parse(a.assignedAt));

  return (
    <Sheet
      open={thesis !== null}
      onClose={onClose}
      title="Riwayat Pembimbing"
      description={shown ? `${shown.studentName} · ${shown.title}` : undefined}
    >
      {history.error ? (
        <ErrorState message={history.error} onRetry={history.reload} />
      ) : history.loading || !history.data ? (
        <ListSkeleton rows={2} label="Memuat riwayat..." />
      ) : rows.length === 0 ? (
        <p className="text-sm text-slate-500">Belum ada pembimbing yang pernah ditetapkan.</p>
      ) : (
        <ol className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="rounded-xl border border-slate-200 p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="font-semibold text-slate-900">{row.supervisor.name}</p>
                {row.endedAt ? <StatusBadge label="Berakhir" /> : <StatusBadge label="Aktif" tone="success" />}
              </div>
              <dl className="mt-2 grid grid-cols-[7rem_minmax(0,1fr)] gap-x-3 gap-y-1 text-sm">
                <dt className="text-slate-500">Ditetapkan</dt>
                <dd className="text-slate-700">
                  {formatDateTime(row.assignedAt)} WIB{row.assignedBy ? ` · ${row.assignedBy.name}` : ''}
                </dd>
                {row.endedAt && (
                  <>
                    <dt className="text-slate-500">Berakhir</dt>
                    <dd className="text-slate-700">{formatDateTime(row.endedAt)} WIB</dd>
                  </>
                )}
                {row.endReason && (
                  <>
                    <dt className="text-slate-500">Alasan</dt>
                    <dd className="break-words text-slate-700">{row.endReason}</dd>
                  </>
                )}
              </dl>
            </li>
          ))}
        </ol>
      )}
    </Sheet>
  );
}
