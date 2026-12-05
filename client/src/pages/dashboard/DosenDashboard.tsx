import { Calendar, CheckCircle2, Clock, FileText, Users } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { PageHeader } from '../../components/ui/PageHeader';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { useAuth } from '../../contexts/useAuth';
import { formatDate, formatDateTime } from '../../lib/format';
import { DEMO_REVISIONS, DEMO_SCHEDULES, DEMO_THESES } from '../../mocks/demoData';

const UPCOMING_STATUS = new Set(['PENDING', 'RESCHEDULE_PROPOSED', 'CONFIRMED']);

export function DosenDashboard() {
  const { user } = useAuth();

  const myStudents = DEMO_THESES.filter((thesis) => thesis.supervisorId === user?.id);
  const myThesisIds = new Set(myStudents.map((thesis) => thesis.id));

  const pendingSchedules = DEMO_SCHEDULES.filter(
    (schedule) => schedule.status === 'PENDING' && myThesisIds.has(schedule.thesisId),
  ).sort((a, b) => new Date(a.scheduledAt).getTime() - new Date(b.scheduledAt).getTime());

  const now = Date.now();
  const upcomingSchedules = DEMO_SCHEDULES.filter(
    (schedule) =>
      UPCOMING_STATUS.has(schedule.status) &&
      new Date(schedule.scheduledAt).getTime() >= now &&
      myThesisIds.has(schedule.thesisId),
  );

  const latestRevisions = DEMO_REVISIONS.filter((revision) => myThesisIds.has(revision.thesisId)).sort(
    (a, b) => new Date(b.uploadedAt).getTime() - new Date(a.uploadedAt).getTime(),
  );

  const summaryCards = [
    {
      label: 'Mahasiswa Bimbingan',
      value: String(myStudents.length),
      hint: 'Assignment aktif',
      icon: Users,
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
      label: 'Revisi Baru',
      value: String(latestRevisions.length),
      hint: 'Belum ditinjau',
      icon: FileText,
    },
  ];

  return (
    <div className="flex flex-col gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Ringkasan Bimbingan"
        title={`Selamat datang, ${user?.name ?? 'Dosen'}`}
        description="Pantau mahasiswa bimbingan, permintaan jadwal, dan revisi terbaru dari satu tempat."
      />

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <Card key={card.label}>
              <div className="flex justify-between items-center mb-4">
                <span className="text-sm font-semibold text-slate-500">{card.label}</span>
                <Icon size={20} className="text-primary" />
              </div>
              <h2 className="text-3xl font-bold text-slate-900">{card.value}</h2>
              <p className="text-xs text-slate-500 mt-1">{card.hint}</p>
            </Card>
          );
        })}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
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
                  <div className="flex gap-2">
                    <Button size="sm" className="gap-1.5">
                      <CheckCircle2 size={14} /> Konfirmasi
                    </Button>
                    <Button size="sm" variant="outline">
                      Tolak
                    </Button>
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
          title="Revisi Terbaru"
          actions={
            <StatusBadge
              label={`${latestRevisions.length} berkas`}
              tone={latestRevisions.length > 0 ? 'info' : 'neutral'}
            />
          }
        >
          {latestRevisions.length > 0 ? (
            <ul className="divide-y divide-slate-100">
              {latestRevisions.map((item) => (
                <li key={item.id} className="py-4 flex items-start justify-between gap-4">
                  <div className="flex items-start gap-3">
                    <div className="w-9 h-9 rounded-xl bg-primary/10 text-primary flex items-center justify-center shrink-0">
                      <FileText size={16} />
                    </div>
                    <div>
                      <p className="text-sm font-semibold text-slate-900">{item.studentName}</p>
                      <p className="text-xs text-slate-500 mt-0.5">
                        Versi {item.versionNumber} · {item.originalFileName}
                      </p>
                    </div>
                  </div>
                  <span className="text-xs text-slate-400 whitespace-nowrap">
                    {formatDate(item.uploadedAt)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState
              title="Belum ada berkas revisi"
              description="Berkas terbaru yang diunggah mahasiswa bimbingan akan tampil di sini."
            />
          )}
        </Card>
      </div>
    </div>
  );
}
