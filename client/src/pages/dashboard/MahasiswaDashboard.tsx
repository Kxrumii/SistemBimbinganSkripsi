import { Calendar, CheckCircle2, FileText, MessageSquare } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { GuidanceCardLink } from '../../components/ui/GuidanceCardLink';
import { InactivityNotice } from '../../components/ui/InactivityNotice';
import { ThesisCancelledNotice } from '../../components/ui/ThesisCancelledNotice';
import { ErrorState } from '../../components/ui/ErrorState';
import { LoadingState } from '../../components/ui/LoadingState';
import { useAuth } from '../../contexts/useAuth';
import { useApiData } from '../../hooks/useApiData';
import { formatDateTime } from '../../lib/format';
import { MIN_GUIDANCE_SESSIONS, PROGRESS_STEPS, THESIS_STATUS_LABEL } from '../../lib/labels';
import { fetchDashboardSummary, fetchThesis, findCancellation } from '../../lib/monitoringApi';

function stageLabel(stage: string): string {
  return PROGRESS_STEPS.find((step) => step.key === stage)?.label ?? stage;
}

function initials(name: string): string {
  return (
    name
      .split(' ')
      .filter((part) => /^[A-Z]/.test(part))
      .slice(0, 2)
      .map((part) => part[0])
      .join('') || '—'
  );
}

export function MahasiswaDashboard() {
  const { user } = useAuth();
  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const thesisId = summaryHook.data?.role === 'MAHASISWA' ? (summaryHook.data.thesis?.id ?? null) : null;
  const detailHook = useApiData(
    () => (thesisId ? fetchThesis(thesisId) : Promise.resolve(null)),
    [thesisId],
  );

  if (summaryHook.loading || (thesisId !== null && detailHook.loading)) {
    return <LoadingState label="Memuat ringkasan akademik..." />;
  }
  const firstError = summaryHook.error ?? detailHook.error;
  if (firstError) {
    return (
      <ErrorState
        message={firstError}
        onRetry={() => {
          summaryHook.reload();
          detailHook.reload();
        }}
      />
    );
  }

  const summary = summaryHook.data;
  if (!summary || summary.role !== 'MAHASISWA') return null;

  const thesis = summary.thesis;
  const detail = detailHook.data;

  if (!thesis || !detail) {
    return (
      <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
        <header className="pb-6 border-b border-slate-200">
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">Ringkasan Akademik</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Selamat datang, {user?.name ?? 'Mahasiswa'}
          </h1>
        </header>
        <EmptyState
          title="Belum ada skripsi aktif"
          description="Skripsi Anda akan muncul di sini setelah judul disetujui."
        />
      </div>
    );
  }

  const upcomingSchedules = summary.upcomingSchedules;
  const nextSchedule = upcomingSchedules[0] ?? null;
  const latestRevision = detail.revisions[0] ?? null;
  const latestNote = detail.lecturerNotes.at(-1) ?? null;
  const currentStageLabel = stageLabel(thesis.currentStage);
  const cancellation = thesis.status === 'CANCELLED' ? findCancellation(detail.stageHistories) : null;

  const summaryCards = [
    {
      label: 'Status Skripsi',
      value: currentStageLabel,
      unit: '',
      hint: `Skripsi ${THESIS_STATUS_LABEL[thesis.status]}`,
      icon: CheckCircle2,
      iconClassName: 'text-emerald-500',
    },
    {
      label: 'Sesi Bimbingan Selesai',
      value: `${detail.counts.completedGuidanceSchedules}/${MIN_GUIDANCE_SESSIONS}`,
      unit: 'Sesi',
      hint: `${detail.counts.guidanceSchedules} jadwal • ${upcomingSchedules.length} terjadwal`,
      icon: Calendar,
      iconClassName: 'text-primary',
    },
    {
      label: 'Versi Berkas',
      value: latestRevision ? `Versi ${latestRevision.versionNumber}` : 'Belum ada',
      unit: '',
      hint: latestRevision?.originalFileName ?? 'Belum ada berkas',
      icon: FileText,
      iconClassName: 'text-primary',
    },
    {
      label: 'Catatan Dosen',
      value: `${detail.counts.lecturerNotes} Catatan`,
      unit: '',
      hint: latestNote?.content ?? 'Belum ada catatan',
      icon: MessageSquare,
      iconClassName: 'text-amber-500',
    },
  ];

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">Ringkasan Akademik</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">
            Selamat datang, {user?.name ?? 'Mahasiswa'}
          </h1>
          <p className="text-sm text-slate-500 mt-1">{thesis.title}</p>
        </div>

        <div className="flex flex-wrap lg:flex-wrap-nowrap items-center gap-2 sm:gap-3">
          <GuidanceCardLink thesisId={thesis.id} size="md" />
          <Link to="/app/jadwal">
            <Button className="rounded-full whitespace-nowrap">
              <Calendar size={16} /> Ajukan Jadwal
            </Button>
          </Link>
        </div>
      </header>

      {thesis.isInactive && <InactivityNotice lastActivityAt={thesis.lastActivityAt} hint={'Juknis C.6.b: laporkan perkembangan kepada pembimbing minimal sebulan sekali, misalnya dengan mengajukan jadwal bimbingan atau mengunggah revisi.'} />}

      {thesis.status === 'CANCELLED' && (
        <ThesisCancelledNotice
          reason={cancellation?.note ?? null}
          changedAt={cancellation?.changedAt}
          actorName={cancellation?.actor?.name}
        />
      )}

      <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6">
        {summaryCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="p-4 sm:p-6 rounded-3xl bg-white border border-slate-200 shadow-sm flex flex-col justify-between"
            >
              <div className="flex justify-between items-center mb-4">
                <span className="text-sm font-semibold text-slate-500">{card.label}</span>
                <Icon size={20} className={card.iconClassName} />
              </div>
              <div>
                <h3 className="text-2xl font-bold text-slate-900 tracking-tight">
                  {card.value}{' '}
                  {card.unit && <span className="text-sm font-medium text-slate-400">{card.unit}</span>}
                </h3>
                <p className="text-sm text-slate-400 mt-1 truncate">{card.hint}</p>
              </div>
            </div>
          );
        })}
      </section>

      {nextSchedule && (
        <section className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-5 rounded-2xl bg-primary/5 border border-primary/10">
          <p className="text-sm text-slate-700 flex-1">
            Sesi bimbingan berikutnya dijadwalkan pada{' '}
            <strong className="font-semibold text-slate-900">
              {formatDateTime(nextSchedule.scheduledAt)} WIB
            </strong>{' '}
            untuk agenda {nextSchedule.topic}.
          </p>
          <Link
            to="/app/jadwal"
            className="font-semibold text-primary hover:text-primary-hover flex items-center gap-1 text-sm whitespace-nowrap transition-colors"
          >
            Lihat Detail
          </Link>
        </section>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8">
        <div className="lg:col-span-7 flex flex-col gap-4 sm:gap-6 lg:gap-8">
          <div className="p-4 sm:p-6 lg:p-8 rounded-3xl bg-white border border-slate-200 shadow-sm">
            <div className="flex justify-between items-center pb-5 border-b border-slate-100 mb-5">
              <h3 className="font-bold text-slate-900 text-lg">Jadwal Bimbingan Terdekat</h3>
              <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-3 py-1 rounded-full border border-emerald-200">
                {nextSchedule ? 'Terkonfirmasi' : 'Belum ada'}
              </span>
            </div>

            {nextSchedule ? (
              <div className="p-5 rounded-2xl bg-slate-50 border border-slate-100 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <div>
                  <p className="text-sm font-bold text-slate-900 flex items-center gap-2">
                    <Calendar size={18} className="text-primary" />
                    {formatDateTime(nextSchedule.scheduledAt)} WIB
                  </p>
                  <p className="text-sm text-slate-600 mt-2 font-medium">{nextSchedule.topic}</p>
                  <p className="text-sm text-slate-500 mt-1">{nextSchedule.thesisTitle}</p>
                </div>
                <Link to="/app/jadwal">
                  <Button className="whitespace-nowrap">Lihat Jadwal</Button>
                </Link>
              </div>
            ) : (
              <p className="text-sm text-slate-500">Belum ada jadwal bimbingan berikutnya.</p>
            )}
          </div>
        </div>

        <div className="lg:col-span-5 flex flex-col gap-4 sm:gap-6 lg:gap-8">
          <div className="p-4 sm:p-6 lg:p-8 rounded-3xl bg-white border border-slate-200 shadow-sm">
            <div className="flex justify-between items-center pb-5 border-b border-slate-100 mb-5">
              <h3 className="font-bold text-slate-900 text-lg">Dosen Pembimbing</h3>
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-500"></span>
            </div>
            <div className="flex items-center gap-4 mb-6">
              <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-primary to-[#237a5e] text-white flex items-center justify-center font-bold text-lg shadow-sm">
                {thesis.supervisorName ? initials(thesis.supervisorName) : '—'}
              </div>
              <div>
                <h4 className="font-bold text-slate-900 text-base">
                  {thesis.supervisorName ?? 'Belum ditetapkan'}
                </h4>
                <p className="text-sm text-slate-500 mt-0.5">
                  {detail.supervisorIdentityNumber ?? 'Pembimbing belum tersedia'}
                </p>
              </div>
            </div>
            <Link to="/app/catatan">
              <Button variant="secondary" className="w-full">
                <MessageSquare size={16} /> Lihat Catatan Dosen
              </Button>
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
