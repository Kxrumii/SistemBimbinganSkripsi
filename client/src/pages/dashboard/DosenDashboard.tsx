import { buttonClassName } from '../../lib/buttonStyles';
import { Link } from 'react-router-dom';
import { BookOpen, Calendar, CalendarClock, CheckCircle2, Hourglass, Users } from 'lucide-react';
import { ActionPanel } from '../../components/ui/ActionPanel';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { StatCard, StatGrid } from '../../components/ui/StatCard';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../contexts/useAuth';
import { useActionCounts } from '../../hooks/useActionCounts';
import { useApiData } from '../../hooks/useApiData';
import { formatDateTime } from '../../lib/format';
import { INACTIVITY_DAYS, SCHEDULE_STATUS_LABEL, THESIS_STAGE_FILTER_OPTIONS } from '../../lib/labels';
import { fetchDashboardSummary } from '../../lib/monitoringApi';
import { SCHEDULE_STATUS_TONE } from '../jadwal/scheduleShared';

export function DosenDashboard() {
  const { user } = useAuth();
  const { counts } = useActionCounts();
  const { data, error, reload } = useApiData(() => fetchDashboardSummary(), []);

  if (error) {
    return (
      <PageContainer>
        <ErrorState message={error} onRetry={reload} />
      </PageContainer>
    );
  }

  const summary = data?.role === 'DOSEN' ? data : null;
  const upcoming = summary?.upcomingSchedules ?? [];
  const totalTheses = summary ? Object.values(summary.theses).reduce((total, count) => total + count, 0) : 0;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Ringkasan Bimbingan"
        title={`Selamat datang, ${user?.name ?? 'Dosen'}`}
        description="Tanggapi permintaan jadwal, beri catatan, dan pantau tahapan mahasiswa bimbingan."
      />

      <ActionPanel
        title="Perlu Tindakan"
        description="Permintaan yang menunggu tanggapan Anda."
        loading={!summary}
        emptyDescription="Tidak ada permintaan jadwal yang menunggu dan semua mahasiswa bimbingan aktif."
        items={[
          {
            id: 'jadwal',
            icon: CalendarClock,
            title: 'Jadwal menunggu tanggapan',
            description: 'Konfirmasi, tolak, atau jawab usulan ganti waktu.',
            count: counts.jadwal ?? 0,
            to: '/app/jadwal?tab=perlu',
          },
          {
            id: 'inactive',
            icon: Hourglass,
            title: `Mahasiswa tanpa aktivitas lebih dari ${INACTIVITY_DAYS} hari`,
            description: 'Ingatkan mahasiswa untuk melaporkan perkembangan.',
            count: summary?.inactiveStudents ?? 0,
            to: '/app/progres?activity=inactive',
            tone: 'danger',
          },
        ]}
      />

      <StatGrid columns={4}>
        <StatCard label="Mahasiswa Bimbingan" value={summary?.activeStudents ?? '—'} hint="Lihat daftar" icon={Users} to="/app/bimbingan" />
        <StatCard label="Jadwal Mendatang" value={summary ? upcoming.length : '—'} hint="Belum selesai" icon={Calendar} to="/app/jadwal" />
        <StatCard
          label="Tanpa Aktivitas"
          value={summary?.inactiveStudents ?? '—'}
          hint={`Lebih dari ${INACTIVITY_DAYS} hari`}
          icon={Hourglass}
          tone={summary && summary.inactiveStudents > 0 ? 'danger' : 'default'}
          to="/app/progres?activity=inactive"
        />
        <StatCard label="Skripsi Selesai" value={summary?.theses.COMPLETED ?? '—'} hint="Bimbingan tuntas" icon={CheckCircle2} tone="success" to="/app/progres?status=COMPLETED" />
      </StatGrid>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
        <Card
          className="lg:col-span-7"
          title="Jadwal Mendatang"
          actions={
            <Link to="/app/jadwal" className={buttonClassName('ghost', 'sm', '-my-2 -mr-2 text-primary')}>
              Buka jadwal
            </Link>
          }
        >
          {!summary ? (
            <div className="space-y-2">
              <Skeleton className="h-16 w-full rounded-xl" />
              <Skeleton className="h-16 w-full rounded-xl" />
            </div>
          ) : upcoming.length === 0 ? (
            <EmptyState
              icon={Calendar}
              title="Belum ada jadwal mendatang"
              description="Jadwal yang diajukan mahasiswa bimbingan akan muncul di sini untuk dikonfirmasi."
            />
          ) : (
            <ul className="divide-y divide-slate-100">
              {upcoming.map((item) => (
                <li key={item.id} className="flex items-start gap-3 py-3 first:pt-0 last:pb-0">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary">
                    <Calendar size={16} aria-hidden="true" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
                      <p className="text-sm font-semibold text-slate-900">{item.studentName}</p>
                      <StatusBadge label={SCHEDULE_STATUS_LABEL[item.status]} tone={SCHEDULE_STATUS_TONE[item.status]} />
                    </div>
                    <p className="mt-0.5 text-sm text-slate-600 wrap-break-word">{item.topic}</p>
                    <p className="mt-1 text-xs text-slate-500">{formatDateTime(item.scheduledAt)} WIB</p>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card className="lg:col-span-5" title="Tahapan Mahasiswa Bimbingan" description={summary ? `${totalTheses} skripsi menurut tahap terakhirnya.` : undefined}>
          {!summary ? (
            <div className="space-y-2">
              {THESIS_STAGE_FILTER_OPTIONS.map((stage) => (
                <Skeleton key={stage.key} className="h-9 w-full rounded-lg" />
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {THESIS_STAGE_FILTER_OPTIONS.map((stage) => (
                <li key={stage.key}>
                  <Link
                    to={`/app/progres?stage=${stage.key}`}
                    className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm transition-colors hover:text-primary"
                  >
                    <span className="flex items-center gap-2 text-slate-600">
                      <BookOpen size={14} className="text-slate-400" aria-hidden="true" />
                      {stage.label}
                    </span>
                    <span className="font-bold text-slate-900">{summary.theses[stage.key] ?? 0}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </PageContainer>
  );
}
