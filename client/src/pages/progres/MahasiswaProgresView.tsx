import {
  Calendar,
  CheckCircle2,
  Clock,
  FileText,
  MessageSquare,
  Search,
  UploadCloud,
  User,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { GuidanceCardLink } from '../../components/ui/GuidanceCardLink';
import { InactivityNotice } from '../../components/ui/InactivityNotice';
import { ErrorState } from '../../components/ui/ErrorState';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { StageTimeline } from '../../components/ui/StageTimeline';
import { ThesisCancelledNotice } from '../../components/ui/ThesisCancelledNotice';
import { useApiData } from '../../hooks/useApiData';
import { formatDateTime, formatDate, formatFileSize } from '../../lib/format';
import { MIN_GUIDANCE_SESSIONS, PROGRESS_STEPS, SCHEDULE_STATUS_LABEL } from '../../lib/labels';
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
import type { ProgressStep } from '../../types';
import { cn } from '../../lib/utils';

type ActivityType = 'judul' | 'jadwal' | 'revisi' | 'catatan';

interface Activity {
  id: string;
  type: ActivityType;
  title: string;
  actorName: string;
  occurredAt: string;
  description: string;
}

const ACTIVITY_META: Record<ActivityType, { label: string; icon: typeof Calendar; color: string }> = {
  catatan: { label: 'Catatan', icon: MessageSquare, color: 'emerald' },
  revisi: { label: 'Revisi', icon: UploadCloud, color: 'blue' },
  jadwal: { label: 'Jadwal', icon: Calendar, color: 'amber' },
  judul: { label: 'Judul', icon: CheckCircle2, color: 'primary' },
};

const FILTERS: { key: 'semua' | ActivityType; label: string }[] = [
  { key: 'semua', label: 'Semua' },
  { key: 'judul', label: 'Judul' },
  { key: 'jadwal', label: 'Jadwal' },
  { key: 'revisi', label: 'Revisi' },
  { key: 'catatan', label: 'Catatan' },
];

type TimeFilter = 'all' | '30d' | 'month';

function stageLabel(stage: ProgressStep): string {
  return PROGRESS_STEPS.find((step) => step.key === stage)?.label ?? stage;
}

function stageActivityType(stage: ProgressStep): ActivityType {
  if (stage === 'GUIDANCE_IN_PROGRESS') return 'jadwal';
  if (stage === 'REVISION_IN_PROGRESS') return 'revisi';
  return 'judul';
}

function withinTimeFilter(occurredAt: string, timeFilter: TimeFilter): boolean {
  if (timeFilter === 'all') return true;
  const time = new Date(occurredAt).getTime();
  if (Number.isNaN(time)) return false;
  if (timeFilter === '30d') return time >= Date.now() - 30 * 24 * 60 * 60 * 1000;
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return time >= startOfMonth;
}

/**
 * Log peristiwa diturunkan dari data nyata: riwayat tahap, jadwal bimbingan,
 * unggahan revisi, dan catatan dosen milik skripsi mahasiswa bersangkutan.
 */
function buildActivities(
  detail: ThesisDetailView,
  history: StageHistoryEntry[],
): Activity[] {
  const items: Activity[] = [];

  for (const entry of history) {
    const cancelled = entry.sourceEvent === THESIS_CANCELLED_EVENT;
    items.push({
      id: `stage-${entry.changedAt}-${entry.sourceEvent}`,
      type: stageActivityType(entry.stage),
      title: cancelled ? 'Skripsi dihentikan' : `Tahap ${stageLabel(entry.stage)}`,
      actorName: entry.actor?.name ?? 'Sistem',
      occurredAt: entry.changedAt,
      description: cancelled
        ? `Dihentikan oleh program studi. Alasan: ${entry.note ?? '-'}`
        : `Tahap tercatat otomatis dari peristiwa ${entry.sourceEvent}.`,
    });
  }

  for (const schedule of detail.guidanceSchedules) {
    items.push({
      id: `schedule-${schedule.id}`,
      type: 'jadwal',
      title: `Jadwal bimbingan ${SCHEDULE_STATUS_LABEL[schedule.status].toLowerCase()}`,
      actorName: detail.studentName,
      occurredAt: schedule.createdAt,
      description: `${schedule.topic} â€” ${formatDateTime(schedule.scheduledAt)} WIB.`,
    });
  }

  for (const revision of detail.revisions) {
    items.push({
      id: `revision-${revision.id}`,
      type: 'revisi',
      title: `Berkas revisi Versi ${revision.versionNumber} diunggah`,
      actorName: revision.uploadedBy.name,
      occurredAt: revision.uploadedAt,
      description: `${revision.originalFileName} (${formatFileSize(revision.fileSizeBytes)}).${
        revision.summaryOfChanges ? ` ${revision.summaryOfChanges}` : ''
      }`,
    });
  }

  for (const note of detail.lecturerNotes) {
    items.push({
      id: `note-${note.id}`,
      type: 'catatan',
      title: 'Catatan dosen ditambahkan',
      actorName: note.author.name,
      occurredAt: note.createdAt,
      description: note.content,
    });
  }

  return items.sort((a, b) => Date.parse(b.occurredAt) - Date.parse(a.occurredAt));
}

export function MahasiswaProgresView() {
  const [activityFilter, setActivityFilter] = useState<'semua' | ActivityType>('semua');
  const [query, setQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');

  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const thesisId = summaryHook.data?.role === 'MAHASISWA' ? (summaryHook.data.thesis?.id ?? null) : null;

  const detailHook = useApiData(
    () => (thesisId ? fetchThesis(thesisId) : Promise.resolve(null)),
    [thesisId],
  );
  const historyHook = useApiData(
    () => (thesisId ? fetchStageHistory(thesisId) : Promise.resolve(null)),
    [thesisId],
  );

  const detail = detailHook.data;
  const historyResult = historyHook.data;

  const activities = useMemo(
    () => (detail && historyResult ? buildActivities(detail, historyResult.history) : []),
    [detail, historyResult],
  );

  if (summaryHook.loading || (thesisId !== null && (detailHook.loading || historyHook.loading))) {
    return <LoadingState label="Memuat progres skripsi..." />;
  }
  const firstError = summaryHook.error ?? detailHook.error ?? historyHook.error;
  if (firstError) {
    return (
      <ErrorState
        message={firstError}
        onRetry={() => {
          summaryHook.reload();
          detailHook.reload();
          historyHook.reload();
        }}
      />
    );
  }

  const summary = summaryHook.data;
  if (!summary || summary.role !== 'MAHASISWA') return null;

  const thesis = summary.thesis;
  if (!thesis || !detail || !historyResult) {
    return (
      <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
        <PageHeader
          eyebrow="Pelacakan Tahapan & Audit"
          title="Monitoring Progres"
          description="Tahapan skripsi akan muncul di sini setelah judul disetujui."
        />
        <EmptyState
          title="Belum ada skripsi aktif"
          description="Lini masa tahapan dan log peristiwa akan tampil setelah judul Anda disetujui."
        />
      </div>
    );
  }

  const upcomingSchedules = summary.upcomingSchedules;
  const latestActivity = activities[0];
  // Detail hanya memuat item terbaru per jenis; total lengkap diambil dari `counts`.
  const totalActivities =
    (historyResult?.history.length ?? 0) +
    detail.counts.guidanceSchedules +
    detail.counts.revisions +
    detail.counts.lecturerNotes;
  const isTruncated = totalActivities > activities.length;

  const summaryCards = [
    {
      label: 'Total Aktivitas',
      value: String(totalActivities),
      unit: 'Peristiwa',
      hint: isTruncated
        ? `Log menampilkan ${activities.length} peristiwa terbaru`
        : 'Log append-only dari aktivitas sistem',
      icon: FileText,
      iconClassName: 'text-primary',
    },
    {
      label: 'Sesi Bimbingan Selesai',
      value: `${detail.counts.completedGuidanceSchedules}/${MIN_GUIDANCE_SESSIONS}`,
      unit: 'Sesi',
      hint:
        upcomingSchedules.length > 0
          ? `Minimal ${MIN_GUIDANCE_SESSIONS} sesi â€¢ ${upcomingSchedules.length} terjadwal berikutnya`
          : `Minimal ${MIN_GUIDANCE_SESSIONS} sesi â€¢ belum ada jadwal berikutnya`,
      icon: Calendar,
      iconClassName: 'text-primary',
    },
    {
      label: 'Terakhir Diperbarui',
      value: latestActivity ? formatDate(latestActivity.occurredAt) : 'â€”',
      unit: '',
      hint: latestActivity ? `Oleh: ${latestActivity.actorName} (${latestActivity.title})` : 'Belum ada aktivitas',
      icon: Clock,
      iconClassName: 'text-amber-500',
      small: true,
    },
  ];

  const visibleActivities = activities.filter((activity) => {
    if (activityFilter !== 'semua' && activity.type !== activityFilter) return false;
    if (!withinTimeFilter(activity.occurredAt, timeFilter)) return false;
    const keyword = query.trim().toLowerCase();
    if (!keyword) return true;
    return (
      activity.title.toLowerCase().includes(keyword) ||
      activity.actorName.toLowerCase().includes(keyword) ||
      activity.description.toLowerCase().includes(keyword)
    );
  });

  const timelineEntries = toTimelineEntries(historyResult.history);
  const cancellation = thesis.status === 'CANCELLED' ? findCancellation(historyResult.history) : null;

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Pelacakan Tahapan & Audit"
        title="Monitoring Progres"
        description="Visualisasi milestone akademik dan log peristiwa otomatis yang tercatat secara atomik dari aktivitas pengajuan, jadwal, revisi, dan anotasi dosen."
        actions={<GuidanceCardLink thesisId={thesis.id} size="md" />}
      />

      {thesis.isInactive && <InactivityNotice lastActivityAt={thesis.lastActivityAt} hint={'Juknis C.6.b: laporkan perkembangan kepada pembimbing minimal sebulan sekali, misalnya dengan mengajukan jadwal bimbingan atau mengunggah revisi.'} />}

      {thesis.status === 'CANCELLED' && (
        <ThesisCancelledNotice
          reason={cancellation?.note ?? null}
          changedAt={cancellation?.changedAt}
          actorName={cancellation?.actor?.name}
        />
      )}

      {/* ================= STAGE TIMELINE ================= */}
      <Card
        title="Lini Masa Tahapan Skripsi"
        description="Tahapan mengikuti riwayat stage skripsi. Tidak ada persentase progres."
      >
        <StageTimeline currentStage={thesis.currentStage} history={timelineEntries} />
      </Card>

      {/* ================= METRICS GRID ================= */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-3xl border border-slate-200 p-4 sm:p-6 shadow-sm flex flex-col justify-between"
            >
              <div className="flex justify-between items-center mb-4">
                <span className="text-sm font-semibold text-slate-500">{card.label}</span>
                <Icon size={20} className={card.iconClassName} />
              </div>
              <div>
                <h3
                  className={cn(
                    'font-bold text-slate-900',
                    card.small ? 'text-xl' : 'text-3xl',
                  )}
                >
                  {card.value}{' '}
                  {card.unit && <span className="text-sm font-medium text-slate-400">{card.unit}</span>}
                </h3>
                <p className="text-xs text-slate-500 mt-1">{card.hint}</p>
              </div>
            </div>
          );
        })}
      </section>

      {/* ================= EVENT TIMELINE ================= */}
      <Card title="Log Peristiwa" description="Daftar peristiwa terbaru yang tercatat pada skripsi Anda.">
        {/* Filter Header */}
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 pb-6 border-b border-slate-100 mb-8">
          <div className="flex flex-wrap items-center gap-2">
            {FILTERS.map((filter) => (
              <button
                key={filter.key}
                onClick={() => setActivityFilter(filter.key)}
                className={cn(
                  'px-4 py-2 rounded-full text-sm transition',
                  activityFilter === filter.key
                    ? 'bg-primary text-white font-semibold shadow-sm'
                    : 'bg-slate-50 text-slate-600 hover:bg-slate-100 font-medium',
                )}
              >
                {filter.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-3 w-full lg:w-auto">
            <div className="relative w-full sm:w-64 lg:w-64">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
              <input
                type="text"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Cari log peristiwa..."
                className="w-full pl-9 pr-4 py-2 text-sm bg-slate-50 border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20"
              />
            </div>
            <select
              value={timeFilter}
              onChange={(event) => setTimeFilter(event.target.value as TimeFilter)}
              className="bg-slate-50 border border-slate-200 text-slate-700 text-sm rounded-full px-4 py-2 focus:outline-none focus:ring-2 focus:ring-primary/20 cursor-pointer"
            >
              <option value="all">Semua Waktu</option>
              <option value="30d">30 Hari Terakhir</option>
              <option value="month">Bulan Ini</option>
            </select>
          </div>
        </div>

        {/* Timeline List */}
        {visibleActivities.length > 0 ? (
          <div className="relative border-l-2 border-slate-100 ml-4 pl-8 space-y-8">
            {visibleActivities.map((event) => {
              const meta = ACTIVITY_META[event.type];
              const Icon = meta.icon;
              return (
                <div key={event.id} className="relative group">
                  {/* Timeline Node Icon */}
                  <div
                    className={cn(
                      'absolute -left-[45px] top-0 w-8 h-8 rounded-full flex items-center justify-center border-4 border-white shadow-sm',
                      meta.color === 'emerald' ? 'bg-emerald-100 text-emerald-600' :
                      meta.color === 'blue' ? 'bg-blue-100 text-blue-600' :
                      meta.color === 'amber' ? 'bg-amber-100 text-amber-600' :
                      'bg-primary text-white',
                    )}
                  >
                    <Icon size={14} />
                  </div>

                  {/* Event Card */}
                  <div className="bg-white border border-slate-200 rounded-2xl p-5 hover:shadow-md transition-shadow">
                    <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 mb-3">
                      <div>
                        <h4 className="text-base font-bold text-slate-900 leading-tight">{event.title}</h4>
                        <p className="text-xs text-slate-500 mt-1 flex items-center gap-2">
                          <User size={12} /> {event.actorName}
                        </p>
                      </div>
                      <div className="flex flex-col items-end gap-1">
                        <span className="text-xs text-slate-400 whitespace-nowrap">
                          {formatDateTime(event.occurredAt)} WIB
                        </span>
                        <span className="text-[10px] font-mono text-slate-400 bg-slate-100 px-2 py-0.5 rounded-md">
                          ID: {event.id}
                        </span>
                      </div>
                    </div>
                    <p className="text-sm text-slate-600 leading-relaxed bg-slate-50 p-3 rounded-xl border border-slate-100">
                      {event.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        ) : (
          <EmptyState
            title="Tidak ada peristiwa yang cocok"
            description="Ubah filter kategori, rentang waktu, atau kata kunci pencarian untuk melihat peristiwa lain."
          />
        )}

        {/* Footer Integritas */}
        <div className="mt-8 pt-6 border-t border-slate-100 flex items-center justify-center sm:justify-start gap-2 text-slate-500">
          <CheckCircle2 size={16} className="text-primary shrink-0" />
          <p className="text-xs">
            <strong className="text-slate-700">Integritas Log:</strong> Semua peristiwa dicatat secara atomik dan tidak dapat diubah (Append-Only).
          </p>
        </div>
      </Card>
    </div>
  );
}

