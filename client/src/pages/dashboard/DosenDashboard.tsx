import { BookOpen, Calendar, CheckCircle2, Clock, Hourglass, Users } from 'lucide-react';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../contexts/useAuth';
import { useApiData } from '../../hooks/useApiData';
import { formatDateTime } from '../../lib/format';
import { INACTIVITY_DAYS, SCHEDULE_STATUS_LABEL } from '../../lib/labels';
import { fetchDashboardSummary } from '../../lib/monitoringApi';

export function DosenDashboard() {
  const { user } = useAuth();
  const { data: summary, error, loading, reload } = useApiData(() => fetchDashboardSummary(), []);

  if (loading) return <LoadingState label="Memuat ringkasan bimbingan..." />;
  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (!summary || summary.role !== 'DOSEN') return null;

  const upcomingSchedules = summary.upcomingSchedules;
  const pendingSchedules = upcomingSchedules.filter((schedule) => schedule.status === 'PENDING');

  const summaryCards = [
    {
      label: 'Mahasiswa Bimbingan',
      value: String(summary.activeStudents),
      hint: 'Assignment aktif',
      icon: Users,
    },
    {
      label: 'Tanpa Aktivitas',
      value: String(summary.inactiveStudents),
      hint: `Lebih dari ${INACTIVITY_DAYS} hari, perlu diingatkan`,
      icon: Hourglass,
    },
    {
      label: 'Menunggu Konfirmasi',
      value: String(pendingSchedules.length),
      hint: 'Pengajuan jadwal',
      icon: Clock,
    },
    {
      label: 'Jadwal Mendatang',
      value: String(upcomingSchedules.length),
      hint: 'Belum selesai',
      icon: Calendar,
    },
    {
      label: 'Skripsi Selesai',
      value: String(summary.theses.COMPLETED),
      hint: 'Tuntas direvisi',
      icon: CheckCircle2,
    },
  ];

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Ringkasan Bimbingan"
        title={`Selamat datang, ${user?.name ?? 'Dosen'}`}
        description="Pantau mahasiswa bimbingan, permintaan jadwal, dan tahapan skripsi dari satu tempat."
      />

      <section className="grid grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 sm:gap-6">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label}>
              <div className="flex justify-between items-start sm:items-center gap-2 sm:gap-0 mb-4">
                <span className="text-sm font-semibold text-slate-500">{card.label}</span>
                <Icon size={20} className="text-primary" />
              </div>
              <h2 className="text-3xl font-bold text-slate-900">{card.value}</h2>
              <p className="text-xs text-slate-500 mt-1">{card.hint}</p>
            </Card>
          );
        })}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
        <Card
          title="Permintaan Jadwal"
          actions={
            <StatusBadge
              label={`${pendingSchedules.length} menunggu`}
              tone={pendingSchedules.length > 0 ? 'warning' : 'neutral'}
            />
          }
        >
          {pendingSchedules.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {pendingSchedules.map((item) => (
                <li key={item.id} className="py-4 flex flex-col gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{item.studentName}</p>
                    <p className="text-sm text-slate-600 mt-0.5">{item.topic}</p>
                    <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                      <Calendar size={12} /> {formatDateTime(item.scheduledAt)} WIB
                    </p>
                  </div>
                  <div>
                    <StatusBadge label={SCHEDULE_STATUS_LABEL[item.status]} tone="warning" />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Belum ada permintaan jadwal"
              description="Pengajuan jadwal baru dari mahasiswa bimbingan akan muncul di sini."
            />
          )}
        </Card>

        <Card
          title="Jadwal Mendatang"
          actions={
            <StatusBadge
              label={`${upcomingSchedules.length} jadwal`}
              tone={upcomingSchedules.length > 0 ? 'info' : 'neutral'}
            />
          }
        >
          {upcomingSchedules.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {upcomingSchedules.map((item) => (
                <li key={item.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <Calendar size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{item.studentName}</p>
                      <p className="text-xs text-slate-500 mt-0.5">{item.topic}</p>
                      <p className="text-xs text-slate-400 mt-1 flex items-center gap-1">
                        <BookOpen size={12} /> {item.thesisTitle}
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-col items-end gap-1.5 whitespace-nowrap">
                    <span className="text-xs text-slate-500">{formatDateTime(item.scheduledAt)} WIB</span>
                    <StatusBadge label={SCHEDULE_STATUS_LABEL[item.status]} tone="info" />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Belum ada jadwal mendatang"
              description="Jadwal bimbingan yang dikonfirmasi akan tampil di sini."
            />
          )}
        </Card>
      </div>
    </div>
  );
}

