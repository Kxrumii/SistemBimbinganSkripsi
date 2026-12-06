import { CheckCircle2, Clock, FileText } from 'lucide-react';
import { useState } from 'react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { GuidanceCardLink } from '../../components/ui/GuidanceCardLink';
import { InactivityNotice } from '../../components/ui/InactivityNotice';
import { ErrorState } from '../../components/ui/ErrorState';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { StageTimeline } from '../../components/ui/StageTimeline';
import { ThesisCancelledNotice } from '../../components/ui/ThesisCancelledNotice';
import { useApiData } from '../../hooks/useApiData';
import { formatDate } from '../../lib/format';
import { guidanceSessionLabel, MIN_GUIDANCE_SESSIONS, PROGRESS_STEPS, THESIS_STATUS_LABEL } from '../../lib/labels';
import {
  completeThesis,
  fetchStageHistory,
  fetchTheses,
  findCancellation,
  THESIS_CANCELLED_EVENT,
  toTimelineEntries,
} from '../../lib/monitoringApi';

function stageLabel(key: string): string {
  return PROGRESS_STEPS.find((step) => step.key === key)?.label ?? key;
}

export function DosenProgresView() {
  const listHook = useApiData(() => fetchTheses({ pageSize: 100 }), []);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [completing, setCompleting] = useState(false);

  const theses = listHook.data?.items ?? [];
  const thesis = theses.find((item) => item.id === selectedId) ?? theses[0] ?? null;

  const historyHook = useApiData(
    () => (thesis ? fetchStageHistory(thesis.id) : Promise.resolve(null)),
    [thesis?.id],
  );

  const reloadAll = () => {
    listHook.reload();
    historyHook.reload();
  };

  if (listHook.loading || (thesis !== null && historyHook.loading)) {
    return <LoadingState label="Memuat progres mahasiswa bimbingan..." />;
  }
  const firstError = listHook.error ?? historyHook.error;
  if (firstError) return <ErrorState message={firstError} onRetry={reloadAll} />;

  if (!thesis) {
    return (
      <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
        <PageHeader
          eyebrow="Pemantauan Mahasiswa"
          title="Monitoring Progres"
          description="Pantau tahapan skripsi mahasiswa bimbingan dan tandai penyelesaian setelah seluruh revisi selesai."
        />
        <EmptyState
          title="Belum ada mahasiswa bimbingan"
          description="Tahapan skripsi akan muncul di sini setelah Anda ditetapkan sebagai pembimbing."
        />
      </div>
    );
  }

  const history = historyHook.data?.history ?? [];
  const timelineEntries = toTimelineEntries(history);
  const cancellation = thesis.status === 'CANCELLED' ? findCancellation(history) : null;
  const canComplete = thesis.currentStage === 'REVISION_IN_PROGRESS' && thesis.status === 'ACTIVE';

  const handleComplete = async () => {
    if (!canComplete || completing) return;
    const confirmed = window.confirm(
      `Tandai skripsi ${thesis.studentName} sebagai selesai? Pastikan seluruh revisi sudah rampung.`,
    );
    if (!confirmed) return;

    setCompleting(true);
    setActionError(null);
    try {
      await completeThesis(thesis.id);
      reloadAll();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Gagal menandai skripsi selesai');
    } finally {
      setCompleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Pemantauan Mahasiswa"
        title="Monitoring Progres"
        description="Pantau tahapan skripsi mahasiswa bimbingan dan tandai penyelesaian setelah seluruh revisi selesai."
        actions={
          theses.length > 1 ? (
            <select
              value={thesis.id}
              onChange={(event) => setSelectedId(event.target.value)}
              className="appearance-none bg-white text-slate-700 text-sm px-4 py-2 pr-10 rounded-full border border-slate-200 cursor-pointer focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all font-medium max-w-full"
            >
              {theses.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.studentName}
                  {item.status !== 'ACTIVE' ? ` (${THESIS_STATUS_LABEL[item.status]})` : ''}
                  {item.isInactive ? ' (tanpa aktivitas)' : ''}
                </option>
              ))}
            </select>
          ) : (
            <StatusBadge label={thesis.studentName} tone="info" />
          )
        }
      />

      {thesis.isInactive && (
        <InactivityNotice
          lastActivityAt={thesis.lastActivityAt}
          hint={`Juknis C.6.b: ingatkan ${thesis.studentName} dan informasikan ke program studi bila perlu.`}
        />
      )}

      {thesis.status === 'CANCELLED' && (
        <ThesisCancelledNotice
          reason={cancellation?.note ?? null}
          changedAt={cancellation?.changedAt}
          actorName={cancellation?.actor?.name}
        />
      )}

      <Card
        title="Lini Masa Tahapan Skripsi"
        description={`Tahapan skripsi ${thesis.studentName}. Timeline berasal dari riwayat tahapan skripsi.`}
        actions={<StatusBadge label={`Tahap saat ini: ${stageLabel(thesis.currentStage)}`} tone="info" />}
      >
        <StageTimeline currentStage={thesis.currentStage} history={timelineEntries} />
      </Card>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 sm:gap-6">
        <Card title="Riwayat Tahapan" className="lg:col-span-2">
          {history.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {history.map((entry) => (
                <li
                  key={`${entry.sourceEvent}-${entry.changedAt}`}
                  className="py-3 flex items-center justify-between gap-4"
                >
                  <div>
                    <span className="text-sm font-semibold text-slate-800">
                      {entry.sourceEvent === THESIS_CANCELLED_EVENT ? 'Skripsi dihentikan' : stageLabel(entry.stage)}
                    </span>
                    <p className="text-xs text-slate-400 mt-0.5">
                      {entry.actor?.name ?? 'Sistem'} · {entry.sourceEvent}
                    </p>
                  </div>
                  <span className="text-xs text-slate-500 flex items-center gap-1.5">
                    <Clock size={12} /> {formatDate(entry.changedAt)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Belum ada riwayat tahapan"
              description="Riwayat tahapan akan tercatat otomatis mengikuti aktivitas mahasiswa."
            />
          )}
        </Card>

        <Card title="Aksi Dosen">
          <div className="flex flex-col gap-4 h-full">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
              <div>
                <p className="text-xs text-slate-500">Sesi bimbingan selesai</p>
                <p className="text-lg font-bold text-slate-900">{guidanceSessionLabel(thesis.completedGuidanceSchedules)}</p>
                <p className="text-[11px] text-slate-400">Aktivitas terakhir {formatDate(thesis.lastActivityAt)}</p>
              </div>
              <StatusBadge
                label={thesis.completedGuidanceSchedules >= MIN_GUIDANCE_SESSIONS ? 'Terpenuhi' : 'Belum terpenuhi'}
                tone={thesis.completedGuidanceSchedules >= MIN_GUIDANCE_SESSIONS ? 'success' : 'warning'}
              />
            </div>
            <GuidanceCardLink thesisId={thesis.id} size="md" label="Lihat & Cetak Kartu Bimbingan" />

            <div className="flex items-start gap-3 text-sm text-slate-600">
              <FileText size={18} className="text-primary shrink-0 mt-0.5" />
              {thesis.status === 'ACTIVE' ? (
                <p>
                  Skripsi {thesis.studentName} berada pada tahap{' '}
                  <strong className="text-slate-800">{stageLabel(thesis.currentStage)}</strong>. Tombol selesai hanya
                  tersedia pada tahap <strong className="text-slate-800">Revisi Berjalan</strong>.
                </p>
              ) : (
                <p>
                  Skripsi {thesis.studentName} berstatus{' '}
                  <strong className="text-slate-800">{THESIS_STATUS_LABEL[thesis.status]}</strong> pada tahap{' '}
                  <strong className="text-slate-800">{stageLabel(thesis.currentStage)}</strong>. Tidak ada aksi yang
                  tersedia.
                </p>
              )}
            </div>

            {actionError && (
              <p className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-xl p-3">{actionError}</p>
            )}

            {canComplete ? (
              <Button className="mt-auto w-full" onClick={handleComplete} disabled={completing}>
                <CheckCircle2 size={16} /> {completing ? 'Menandai...' : 'Tandai Skripsi Selesai'}
              </Button>
            ) : (
              <p className="mt-auto text-xs text-slate-400">
                {thesis.status === 'ACTIVE'
                  ? 'Tombol penyelesaian belum tersedia pada tahap ini.'
                  : `Skripsi berstatus ${THESIS_STATUS_LABEL[thesis.status]} dan bersifat baca-saja.`}
              </p>
            )}
          </div>
        </Card>
      </div>
    </div>
  );
}
