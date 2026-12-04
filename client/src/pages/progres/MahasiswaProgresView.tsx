import {
  Calendar,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  MessageSquare,
  Search,
  UploadCloud,
  User,
} from 'lucide-react';
import { useState } from 'react';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { StageTimeline } from '../../components/ui/StageTimeline';
import { formatDateTime, formatDate } from '../../lib/format';
import { cn } from '../../lib/utils';
import {
  DEMO_ACTIVITIES,
  DEMO_SCHEDULES,
  DEMO_STAGE_HISTORY,
  DEMO_THESIS,
  type DemoActivity,
  type DemoActivityType,
} from '../../mocks/demoData';

const ACTIVITY_META: Record<DemoActivityType, { label: string; icon: typeof Calendar; color: string }> = {
  catatan: { label: 'Catatan', icon: MessageSquare, color: 'emerald' },
  revisi: { label: 'Revisi', icon: UploadCloud, color: 'blue' },
  jadwal: { label: 'Jadwal', icon: Calendar, color: 'amber' },
  judul: { label: 'Judul', icon: CheckCircle2, color: 'primary' },
};

const FILTERS: { key: 'semua' | DemoActivityType; label: string }[] = [
  { key: 'semua', label: 'Semua' },
  { key: 'judul', label: 'Judul' },
  { key: 'jadwal', label: 'Jadwal' },
  { key: 'revisi', label: 'Revisi' },
  { key: 'catatan', label: 'Catatan' },
];

const UPCOMING_STATUS = new Set(['PENDING', 'RESCHEDULE_PROPOSED', 'CONFIRMED']);

type TimeFilter = 'all' | '30d' | 'month';

function withinTimeFilter(occurredAt: string, timeFilter: TimeFilter): boolean {
  if (timeFilter === 'all') return true;
  const time = new Date(occurredAt).getTime();
  if (Number.isNaN(time)) return false;
  if (timeFilter === '30d') return time >= Date.now() - 30 * 24 * 60 * 60 * 1000;
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  return time >= startOfMonth;
}

export function MahasiswaProgresView() {
  const [activityFilter, setActivityFilter] = useState<'semua' | DemoActivityType>('semua');
  const [query, setQuery] = useState('');
  const [timeFilter, setTimeFilter] = useState<TimeFilter>('all');

  const thesis = DEMO_THESIS;

  const activities: DemoActivity[] = [...DEMO_ACTIVITIES].sort(
    (a, b) => new Date(b.occurredAt).getTime() - new Date(a.occurredAt).getTime(),
  );

  const thesisSchedules = DEMO_SCHEDULES.filter((schedule) => schedule.thesisId === thesis.id);
  const upcomingSchedules = thesisSchedules.filter(
    (schedule) =>
      UPCOMING_STATUS.has(schedule.status) &&
      new Date(schedule.scheduledAt).getTime() >= Date.now(),
  );

  const latestActivity = activities[0];

  const summaryCards = [
    {
      label: 'Total Aktivitas',
      value: String(activities.length),
      unit: 'Peristiwa',
      hint: 'Log append-only dari aktivitas sistem',
      icon: FileText,
      iconClassName: 'text-primary',
    },
    {
      label: 'Sesi Bimbingan',
      value: String(thesisSchedules.length),
      unit: 'Pertemuan',
      hint:
        upcomingSchedules.length > 0
          ? `${upcomingSchedules.length} terkonfirmasi berikutnya`
          : 'Belum ada jadwal berikutnya',
      icon: Calendar,
      iconClassName: 'text-primary',
    },
    {
      label: 'Terakhir Diperbarui',
      value: latestActivity ? formatDate(latestActivity.occurredAt) : '—',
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

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Pelacakan Tahapan & Audit"
        title="Monitoring Progres"
        description="Visualisasi milestone akademik dan log peristiwa otomatis yang tercatat secara atomik dari aktivitas pengajuan, jadwal, revisi, dan anotasi dosen."
        actions={
          <button className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white border border-slate-200 text-slate-700 text-sm font-semibold shadow-sm hover:bg-slate-50 transition-colors">
            <Download size={16} /> Ekspor Laporan
          </button>
        }
      />

      {/* ================= STAGE TIMELINE ================= */}
      <Card
        title="Lini Masa Tahapan Skripsi"
        description="Tahapan mengikuti riwayat stage skripsi. Tidak ada persentase progres."
      >
        <StageTimeline currentStage={thesis.currentStage} history={DEMO_STAGE_HISTORY} />
      </Card>

      {/* ================= METRICS GRID ================= */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-6">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm flex flex-col justify-between"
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

          <div className="flex items-center gap-3 w-full lg:w-auto">
            <div className="relative w-full lg:w-64">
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
