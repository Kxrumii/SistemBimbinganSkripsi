import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarCheck, CheckCircle2, FileText, Flag, MessageSquare, UploadCloud, type LucideIcon } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { GuidanceCardLink } from '../../components/ui/GuidanceCardLink';
import { InactivityNotice } from '../../components/ui/InactivityNotice';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { StageTimeline } from '../../components/ui/StageTimeline';
import { StatCard, StatGrid } from '../../components/ui/StatCard';
import { Tabs } from '../../components/ui/Tabs';
import { ThesisCancelledNotice } from '../../components/ui/ThesisCancelledNotice';
import { useApiData } from '../../hooks/useApiData';
import { buttonClassName } from '../../lib/buttonStyles';
import { formatDateTime, formatFileSize } from '../../lib/format';
import { MIN_GUIDANCE_SESSIONS, SCHEDULE_STATUS_LABEL, sourceEventLabel } from '../../lib/labels';
import {
  fetchDashboardSummary,
  fetchStageHistory,
  fetchThesis,
  findCancellation,
  THESIS_CANCELLED_EVENT,
  toTimelineEntries,
  type StageHistoryEntry,
  type ThesisDetailView,
} from '../../lib/monitoringApi';
import { cn } from '../../lib/utils';

type ActivityType = 'tahap' | 'jadwal' | 'revisi' | 'catatan';

interface Activity {
  key: string;
  type: ActivityType;
  title: string;
  actorName: string;
  occurredAt: string;
  description?: string;
}

const ACTIVITY_META: Record<ActivityType, { icon: LucideIcon; className: string }> = {
  tahap: { icon: Flag, className: 'bg-primary/10 text-primary' },
  jadwal: { icon: CalendarCheck, className: 'bg-amber-50 text-amber-700' },
  revisi: { icon: UploadCloud, className: 'bg-sky-50 text-sky-700' },
  catatan: { icon: MessageSquare, className: 'bg-emerald-50 text-emerald-700' },
};

const PAGE_STEP = 10;

/**
 * Log peristiwa dari data nyata: riwayat tahap, jadwal, revisi, dan catatan.
 * Detail skripsi hanya memuat item terbaru per jenis; riwayat lengkap ada di halaman masing-masing.
 */
function buildActivities(detail: ThesisDetailView, history: StageHistoryEntry[]): Activity[] {
  const items: Activity[] = [];
  for (const entry of history) {
    const cancelled = entry.sourceEvent === THESIS_CANCELLED_EVENT;
    items.push({
      key: `stage-${entry.changedAt}-${entry.sourceEvent}`,
      type: 'tahap',
      title: sourceEventLabel(entry.sourceEvent),
      actorName: entry.actor?.name ?? 'Sistem',
      occurredAt: entry.changedAt,
      description: cancelled && entry.note ? `Alasan: ${entry.note}` : undefined,
    });
  }
  for (const schedule of detail.guidanceSchedules) {
    items.push({
      key: `schedule-${schedule.id}`,
      type: 'jadwal',
      title: `Jadwal bimbingan · ${SCHEDULE_STATUS_LABEL[schedule.status]}`,
      actorName: detail.studentName,
      occurredAt: schedule.createdAt,
      description: `${schedule.topic} · ${formatDateTime(schedule.scheduledAt)} WIB`,
    });
  }
  for (const revision of detail.revisions) {
    items.push({
      key: `revision-${revision.id}`,
      type: 'revisi',
      title: `Revisi versi ${revision.versionNumber} diunggah`,
      actorName: revision.uploadedBy.name,
      occurredAt: revision.uploadedAt,
      description: revision.summaryOfChanges ?? `${revision.originalFileName} · ${formatFileSize(revision.fileSizeBytes)}`,
    });
  }
  for (const note of detail.lecturerNotes) {
    items.push({
      key: `note-${note.id}`,
      type: 'catatan',
      title: 'Catatan dosen',
      actorName: note.author.name,
      occurredAt: note.createdAt,
      description: note.content,
    });
  }
  return items.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
}

export function MahasiswaProgresView() {
  const [tab, setTab] = useState<'semua' | ActivityType>('semua');
  const [visible, setVisible] = useState(PAGE_STEP);

  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const thesisId = summaryHook.data?.role === 'MAHASISWA' ? (summaryHook.data.thesis?.id ?? null) : null;
  const detailHook = useApiData(() => (thesisId ? fetchThesis(thesisId) : Promise.resolve(null)), [thesisId]);
  const historyHook = useApiData(() => (thesisId ? fetchStageHistory(thesisId) : Promise.resolve(null)), [thesisId]);

  const detail = detailHook.data;
  const historyResult = historyHook.data;
  const activities = useMemo(
    () => (detail && historyResult ? buildActivities(detail, historyResult.history) : []),
    [detail, historyResult],
  );

  const thesis = summaryHook.data?.role === 'MAHASISWA' ? summaryHook.data.thesis : null;

  const header = (
    <PageHeader
      eyebrow="Monitoring"
      title="Progres Skripsi"
      description="Tahapan skripsi dan peristiwa terbaru dari pengajuan, jadwal, revisi, dan catatan dosen."
      actions={thesis && <GuidanceCardLink thesisId={thesis.id} size="md" />}
    />
  );

  const firstError = summaryHook.error ?? detailHook.error ?? historyHook.error;
  if (firstError) {
    return (
      <PageContainer>
        {header}
        <ErrorState
          message={firstError}
          onRetry={() => {
            summaryHook.reload();
            detailHook.reload();
            historyHook.reload();
          }}
        />
      </PageContainer>
    );
  }
  if (summaryHook.loading || (thesisId !== null && (!detail || !historyResult))) {
    return (
      <PageContainer>
        {header}
        <ListSkeleton rows={4} label="Memuat progres skripsi..." />
      </PageContainer>
    );
  }
  if (!thesis || !detail || !historyResult) {
    return (
      <PageContainer>
        {header}
        <EmptyState
          icon={Flag}
          title="Belum ada skripsi"
          description="Tahapan dan log peristiwa tampil setelah judul Anda disetujui."
          action={
            <Link to="/app/judul" className={buttonClassName('primary')}>
              Ke Pengajuan Judul
            </Link>
          }
        />
      </PageContainer>
    );
  }

  const counts = {
    tahap: activities.filter((item) => item.type === 'tahap').length,
    jadwal: activities.filter((item) => item.type === 'jadwal').length,
    revisi: activities.filter((item) => item.type === 'revisi').length,
    catatan: activities.filter((item) => item.type === 'catatan').length,
  };
  const filtered = tab === 'semua' ? activities : activities.filter((item) => item.type === tab);
  const shown = filtered.slice(0, visible);
  const truncated =
    detail.counts.guidanceSchedules > detail.guidanceSchedules.length ||
    detail.counts.revisions > detail.revisions.length ||
    detail.counts.lecturerNotes > detail.lecturerNotes.length;
  const cancellation = thesis.status === 'CANCELLED' ? findCancellation(historyResult.history) : null;
  const sessions = detail.counts.completedGuidanceSchedules;

  return (
    <PageContainer>
      {header}

      {thesis.isInactive && thesis.status === 'ACTIVE' && (
        <InactivityNotice
          lastActivityAt={thesis.lastActivityAt}
          hint="Laporkan perkembangan kepada pembimbing minimal sebulan sekali, misalnya dengan mengajukan jadwal atau mengunggah revisi."
        />
      )}
      {thesis.status === 'CANCELLED' && (
        <ThesisCancelledNotice
          reason={cancellation?.note ?? null}
          changedAt={cancellation?.changedAt}
          actorName={cancellation?.actor?.name}
        />
      )}

      <Card title="Tahapan Skripsi" description={thesis.title}>
        <StageTimeline
          currentStage={thesis.currentStage}
          history={toTimelineEntries(historyResult.history)}
          stopped={thesis.status === 'CANCELLED'}
        />
      </Card>

      <StatGrid columns={3}>
        <StatCard
          label="Sesi bimbingan selesai"
          value={`${sessions}/${MIN_GUIDANCE_SESSIONS}`}
          hint={sessions >= MIN_GUIDANCE_SESSIONS ? 'Syarat minimal terpenuhi' : `Minimal ${MIN_GUIDANCE_SESSIONS} sesi`}
          icon={CheckCircle2}
          tone={sessions >= MIN_GUIDANCE_SESSIONS ? 'success' : 'default'}
          to="/app/jadwal"
        />
        <StatCard label="Versi revisi" value={detail.counts.revisions} hint="Lihat riwayat berkas" icon={FileText} to="/app/revisi" />
        <StatCard
          label="Catatan dosen"
          value={detail.counts.lecturerNotes}
          hint="Baca umpan balik"
          icon={MessageSquare}
          to="/app/catatan"
        />
      </StatGrid>

      <Card
        title="Log Peristiwa"
        description={
          truncated
            ? 'Peristiwa terbaru per jenis. Riwayat lengkap ada di halaman Jadwal, Berkas Revisi, dan Catatan Dosen.'
            : 'Semua peristiwa pada skripsi Anda, terbaru di atas.'
        }
      >
        <Tabs
          label="Jenis peristiwa"
          value={tab}
          onChange={(id) => {
            setTab(id as typeof tab);
            setVisible(PAGE_STEP);
          }}
          items={[
            { id: 'semua', label: 'Semua', count: activities.length },
            { id: 'tahap', label: 'Tahap', count: counts.tahap },
            { id: 'jadwal', label: 'Jadwal', count: counts.jadwal },
            { id: 'revisi', label: 'Revisi', count: counts.revisi },
            { id: 'catatan', label: 'Catatan', count: counts.catatan },
          ]}
        >
          {shown.length === 0 ? (
            <EmptyState title="Belum ada peristiwa" description="Peristiwa jenis ini akan tampil setelah ada aktivitas." />
          ) : (
            <ol className="divide-y divide-slate-100">
              {shown.map((item) => {
                const meta = ACTIVITY_META[item.type];
                const Icon = meta.icon;
                return (
                  <li key={item.key} className="flex gap-3 py-3 first:pt-1">
                    <span
                      className={cn('mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-full', meta.className)}
                      aria-hidden="true"
                    >
                      <Icon size={15} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between sm:gap-3">
                        <p className="text-sm font-semibold text-slate-900">{item.title}</p>
                        <time dateTime={item.occurredAt} className="shrink-0 text-xs text-slate-500">
                          {formatDateTime(item.occurredAt)} WIB
                        </time>
                      </div>
                      {item.description && (
                        <p className="mt-0.5 line-clamp-2 break-words text-sm text-slate-600">{item.description}</p>
                      )}
                      <p className="mt-0.5 text-xs text-slate-500">{item.actorName}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
          {filtered.length > shown.length && (
            <div className="mt-3 flex justify-center border-t border-slate-100 pt-4">
              <Button variant="outline" size="sm" onClick={() => setVisible((value) => value + PAGE_STEP)}>
                Tampilkan {Math.min(PAGE_STEP, filtered.length - shown.length)} lagi
              </Button>
            </div>
          )}
        </Tabs>
      </Card>
    </PageContainer>
  );
}
