import { CheckCircle2, PlayCircle, XCircle } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Sheet } from '../../components/ui/Sheet';
import { Skeleton } from '../../components/ui/Skeleton';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useApiData } from '../../hooks/useApiData';
import { useRetained } from '../../hooks/useRetained';
import { formatDate, formatDateTime } from '../../lib/format';
import { SUBMISSION_STATUS_LABEL } from '../../lib/labels';
import { fetchSubmission, type Submission } from '../../lib/submissionApi';
import { ClampedNote } from './ClampedNote';
import { SUBMISSION_STATUS_TONE } from './submissionShared';

export interface SubmissionDetailSheetProps {
  /** Pengajuan dari daftar; detail lengkap (aktor keputusan) dimuat ulang dari server. */
  submission: Submission | null;
  onClose: () => void;
  onStartReview: (submission: Submission) => void;
  onDecide: (submission: Submission, decision: 'APPROVED' | 'REJECTED') => void;
  busy?: boolean;
}

/** Detail pengajuan untuk admin, dengan aksi tinjau di bawah panel. */
export function SubmissionDetailSheet({ submission, onClose, onStartReview, onDecide, busy = false }: SubmissionDetailSheetProps) {
  const shown = useRetained(submission);
  const id = shown?.id ?? null;
  const detail = useApiData(() => (id ? fetchSubmission(id) : Promise.resolve(null)), [id, shown?.status]);
  const data = detail.data?.id === id ? detail.data : shown;

  const footer =
    data?.status === 'SUBMITTED' ? (
      <Button onClick={() => onStartReview(data)} loading={busy}>
        <PlayCircle size={16} aria-hidden="true" /> Mulai Tinjau
      </Button>
    ) : data?.status === 'UNDER_REVIEW' ? (
      <>
        <Button variant="outline" onClick={() => onDecide(data, 'REJECTED')} disabled={busy} className="text-rose-700">
          <XCircle size={16} aria-hidden="true" /> Tolak
        </Button>
        <Button onClick={() => onDecide(data, 'APPROVED')} disabled={busy}>
          <CheckCircle2 size={16} aria-hidden="true" /> Setujui
        </Button>
      </>
    ) : undefined;

  return (
    <Sheet open={submission !== null} onClose={onClose} title="Detail Pengajuan" size="lg" footer={footer}>
      {data && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-3">
            <StatusBadge label={SUBMISSION_STATUS_LABEL[data.status]} tone={SUBMISSION_STATUS_TONE[data.status]} />
            <span className="text-xs text-slate-500">
              {data.submittedAt ? `Diajukan ${formatDate(data.submittedAt)}` : `Dibuat ${formatDate(data.createdAt)}`}
            </span>
          </div>

          <dl className="space-y-4">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Mahasiswa</dt>
              <dd className="mt-1">
                <p className="font-semibold text-slate-900">{data.student?.name ?? '—'}</p>
                <p className="text-sm text-slate-500 wrap-break-word">{data.student?.email}</p>
              </dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Judul</dt>
              <dd className="mt-1 text-lg font-bold leading-snug text-slate-900 wrap-break-word">{data.title}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wider text-slate-500">Abstrak</dt>
              <dd className="mt-1">
                <ClampedNote note={data.abstract} lines={4} empty="Abstrak belum diisi." className="text-sm leading-relaxed text-slate-600" />
              </dd>
            </div>
          </dl>

          <section className="border-t border-slate-100 pt-5">
            <h3 className="text-sm font-bold text-slate-900">Riwayat keputusan</h3>
            {detail.loading && !detail.data ? (
              <div className="mt-3 space-y-2">
                <Skeleton className="h-16 w-full rounded-xl" />
              </div>
            ) : detail.error ? (
              <Alert tone="danger" className="mt-3">
                {detail.error}
              </Alert>
            ) : data.decisions?.length ? (
              <ol className="mt-3 space-y-3">
                {data.decisions.map((decision) => (
                  <li key={decision.id} className="rounded-xl border border-slate-100 bg-slate-50 p-3">
                    <p className="text-sm font-semibold text-slate-800">
                      {SUBMISSION_STATUS_LABEL[decision.decision] ?? 'Keputusan'}
                      {decision.actor && <span className="font-normal text-slate-500"> oleh {decision.actor.name}</span>}
                    </p>
                    {decision.note && (
                      <p className="mt-1 whitespace-pre-line text-sm text-slate-600 wrap-break-word">{decision.note}</p>
                    )}
                    <p className="mt-2 text-xs text-slate-500">{formatDateTime(decision.createdAt)} WIB</p>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="mt-2 text-sm text-slate-500">Belum ada keputusan.</p>
            )}
          </section>
        </div>
      )}
    </Sheet>
  );
}
