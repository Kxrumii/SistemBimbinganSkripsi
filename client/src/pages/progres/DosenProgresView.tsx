import { useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarClock, CheckCircle2, FolderOpen, MessageSquare, Users } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { GuidanceCardLink } from '../../components/ui/GuidanceCardLink';
import { InactivityNotice } from '../../components/ui/InactivityNotice';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { StageTimeline } from '../../components/ui/StageTimeline';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { ThesisCancelledNotice } from '../../components/ui/ThesisCancelledNotice';
import { useApiData } from '../../hooks/useApiData';
import { useToast } from '../../hooks/useToast';
import { buttonClassName } from '../../lib/buttonStyles';
import { formatDate, formatDateTime } from '../../lib/format';
import { guidanceSessionLabel, MIN_GUIDANCE_SESSIONS, sourceEventLabel } from '../../lib/labels';
import { completeThesis, fetchStageHistory, findCancellation, toTimelineEntries } from '../../lib/monitoringApi';
import { ThesisPicker } from '../bimbingan/ThesisPicker';
import { useSupervisedThesis } from '../bimbingan/useSupervisedThesis';

export function DosenProgresView() {
  const toast = useToast();
  const { list, theses, thesis, select, missingRequested } = useSupervisedThesis();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const historyHook = useApiData(() => (thesis ? fetchStageHistory(thesis.id) : Promise.resolve(null)), [thesis?.id]);

  const header = (
    <PageHeader
      eyebrow="Monitoring"
      title="Monitoring Progres"
      description="Pantau tahapan skripsi mahasiswa bimbingan dan tandai selesai setelah seluruh revisi rampung."
    />
  );

  if (list.error) {
    return (
      <PageContainer>
        {header}
        <ErrorState message={list.error} onRetry={list.reload} />
      </PageContainer>
    );
  }
  if (list.loading) {
    return (
      <PageContainer>
        {header}
        <ListSkeleton rows={3} label="Memuat progres mahasiswa bimbingan..." />
      </PageContainer>
    );
  }
  if (!thesis) {
    return (
      <PageContainer>
        {header}
        <EmptyState
          icon={Users}
          title="Belum ada mahasiswa bimbingan"
          description="Tahapan skripsi tampil setelah admin prodi menetapkan Anda sebagai pembimbing."
        />
      </PageContainer>
    );
  }

  const history = historyHook.data?.history ?? [];
  const cancellation = thesis.status === 'CANCELLED' ? findCancellation(history) : null;
  const canComplete = thesis.currentStage === 'REVISION_IN_PROGRESS' && thesis.status === 'ACTIVE';
  const sessionsMet = thesis.completedGuidanceSchedules >= MIN_GUIDANCE_SESSIONS;
  const context = `?thesis=${thesis.id}`;

  return (
    <PageContainer>
      {header}
      <ThesisPicker theses={theses} value={thesis} onChange={select} missingRequested={missingRequested} />

      {thesis.isInactive && thesis.status === 'ACTIVE' && (
        <InactivityNotice
          lastActivityAt={thesis.lastActivityAt}
          hint={`Ingatkan ${thesis.studentName} untuk melaporkan perkembangan, dan informasikan ke program studi bila perlu.`}
        />
      )}
      {thesis.status === 'CANCELLED' && (
        <ThesisCancelledNotice
          reason={cancellation?.note ?? null}
          changedAt={cancellation?.changedAt}
          actorName={cancellation?.actor?.name}
        />
      )}

      <div className="grid grid-cols-1 gap-4 sm:gap-6 lg:grid-cols-3">
        <div className="flex min-w-0 flex-col gap-4 sm:gap-6 lg:col-span-2">
          <Card title="Tahapan Skripsi">
            {historyHook.error ? (
              <ErrorState message={historyHook.error} onRetry={historyHook.reload} />
            ) : historyHook.loading && !historyHook.data ? (
              <ListSkeleton rows={2} />
            ) : (
              <StageTimeline
                currentStage={thesis.currentStage}
                history={toTimelineEntries(history)}
                stopped={thesis.status === 'CANCELLED'}
              />
            )}
          </Card>

          <Card title="Riwayat Tahapan" description="Tercatat otomatis dari aktivitas bimbingan.">
            {history.length > 0 ? (
              <ol className="divide-y divide-slate-100">
                {history.map((entry) => (
                  <li
                    key={`${entry.sourceEvent}-${entry.changedAt}`}
                    className="flex flex-col gap-0.5 py-3 first:pt-0 sm:flex-row sm:items-baseline sm:justify-between sm:gap-4"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-slate-900">{sourceEventLabel(entry.sourceEvent)}</p>
                      <p className="text-xs text-slate-500">{entry.actor?.name ?? 'Sistem'}</p>
                    </div>
                    <time dateTime={entry.changedAt} className="shrink-0 text-xs text-slate-500">
                      {formatDateTime(entry.changedAt)} WIB
                    </time>
                  </li>
                ))}
              </ol>
            ) : (
              <p className="text-sm text-slate-500">Belum ada riwayat tahapan.</p>
            )}
          </Card>
        </div>

        <div className="flex min-w-0 flex-col gap-4 sm:gap-6">
          <Card title="Penyelesaian">
            <div className="flex items-center justify-between gap-3 rounded-xl bg-slate-50 px-4 py-3">
              <div>
                <p className="text-xs text-slate-500">Sesi bimbingan selesai</p>
                <p className="text-lg font-bold text-slate-900">{guidanceSessionLabel(thesis.completedGuidanceSchedules)}</p>
              </div>
              <StatusBadge label={sessionsMet ? 'Terpenuhi' : 'Belum terpenuhi'} tone={sessionsMet ? 'success' : 'warning'} />
            </div>
            <p className="mt-3 text-xs text-slate-500">Aktivitas terakhir {formatDate(thesis.lastActivityAt)}</p>

            <div className="mt-4 flex flex-col gap-2">
              {canComplete ? (
                <Button onClick={() => setConfirmOpen(true)}>
                  <CheckCircle2 size={16} aria-hidden="true" /> Tandai Skripsi Selesai
                </Button>
              ) : (
                <Alert tone="info">
                  {thesis.status === 'ACTIVE'
                    ? 'Skripsi dapat ditandai selesai saat sudah di tahap Revisi Berjalan.'
                    : `Skripsi ${thesis.status === 'COMPLETED' ? 'sudah selesai' : 'dihentikan'} dan bersifat baca-saja.`}
                </Alert>
              )}
              <GuidanceCardLink thesisId={thesis.id} size="md" label="Kartu Bimbingan" />
            </div>
          </Card>

          <Card title="Buka Data Bimbingan">
            <div className="grid grid-cols-1 gap-2">
              <Link to={`/app/jadwal`} className={buttonClassName('outline', 'md', 'justify-start')}>
                <CalendarClock size={16} aria-hidden="true" /> Jadwal Bimbingan
              </Link>
              <Link to={`/app/revisi${context}`} className={buttonClassName('outline', 'md', 'justify-start')}>
                <FolderOpen size={16} aria-hidden="true" /> Berkas Revisi
              </Link>
              <Link to={`/app/catatan${context}`} className={buttonClassName('outline', 'md', 'justify-start')}>
                <MessageSquare size={16} aria-hidden="true" /> Catatan Dosen
              </Link>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirmOpen}
        title="Tandai skripsi selesai?"
        tone="primary"
        confirmLabel="Tandai Selesai"
        message={
          <>
            Skripsi <strong>{thesis.studentName}</strong> menjadi baca-saja. Pastikan seluruh revisi sudah rampung.
            {!sessionsMet && (
              <span className="mt-2 block font-medium text-amber-800">
                Sesi bimbingan baru {guidanceSessionLabel(thesis.completedGuidanceSchedules)}.
              </span>
            )}
          </>
        }
        reason={{ label: 'Catatan penyelesaian', hint: 'Opsional', maxLength: 500 }}
        onConfirm={async (note) => {
          await completeThesis(thesis.id, note || undefined);
          toast.show({ title: 'Skripsi ditandai selesai', description: `Kartu bimbingan ${thesis.studentName} siap dicetak.` });
          list.reload();
          historyHook.reload();
        }}
        onClose={() => setConfirmOpen(false)}
      />
    </PageContainer>
  );
}
