import { Link } from 'react-router-dom';
import {
  Calendar,
  CalendarClock,
  CalendarPlus,
  CheckCircle2,
  FilePlus2,
  FileText,
  FileUp,
  Hourglass,
  MessageSquare,
  UserCheck,
  type LucideIcon,
} from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Avatar } from '../../components/ui/Avatar';
import { Card } from '../../components/ui/Card';
import { ErrorState } from '../../components/ui/ErrorState';
import { GuidanceCardLink } from '../../components/ui/GuidanceCardLink';
import { InactivityNotice } from '../../components/ui/InactivityNotice';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { StageTimeline } from '../../components/ui/StageTimeline';
import { StatCard, StatGrid } from '../../components/ui/StatCard';
import { ThesisCancelledNotice } from '../../components/ui/ThesisCancelledNotice';
import { useAuth } from '../../contexts/useAuth';
import { useActionCounts } from '../../hooks/useActionCounts';
import { useApiData } from '../../hooks/useApiData';
import { buttonClassName } from '../../lib/buttonStyles';
import { formatDateTime } from '../../lib/format';
import { MIN_GUIDANCE_SESSIONS, SUBMISSION_STATUS_LABEL } from '../../lib/labels';
import {
  fetchDashboardSummary,
  fetchThesis,
  findCancellation,
  toTimelineEntries,
  type MahasiswaDashboardSummary,
  type ThesisDetailView,
} from '../../lib/monitoringApi';
import { fetchActiveSubmission, type Submission } from '../../lib/submissionApi';
import { ClampedNote } from '../judul/ClampedNote';

interface NextStep {
  icon: LucideIcon;
  title: string;
  description: string;
  action?: { label: string; to: string };
  tone: 'primary' | 'info' | 'success' | 'warning';
}

/** Langkah berikutnya mahasiswa, diturunkan dari data yang sudah ada (tanpa endpoint baru). */
function nextStep(
  summary: MahasiswaDashboardSummary,
  detail: ThesisDetailView | null,
  submission: Submission | null,
  pendingResponses: number,
): NextStep {
  const thesis = summary.thesis;
  if (!thesis || thesis.status === 'CANCELLED') {
    if (submission?.status === 'DRAFT') {
      return {
        icon: FilePlus2,
        tone: 'primary',
        title: 'Lanjutkan draf judul Anda',
        description: 'Draf belum dikirim. Lengkapi lalu kirim agar ditinjau admin prodi.',
        action: { label: 'Lanjutkan Draf', to: '/app/judul?open=new' },
      };
    }
    if (submission && (submission.status === 'SUBMITTED' || submission.status === 'UNDER_REVIEW')) {
      return {
        icon: Hourglass,
        tone: 'info',
        title: `Judul ${SUBMISSION_STATUS_LABEL[submission.status].toLowerCase()}`,
        description: 'Admin prodi sedang memproses pengajuan Anda. Keputusan dan catatannya tampil di halaman Pengajuan Judul.',
        action: { label: 'Lihat Pengajuan', to: '/app/judul' },
      };
    }
    return {
      icon: FilePlus2,
      tone: 'primary',
      title: thesis ? 'Ajukan judul baru' : 'Mulai dengan mengajukan judul',
      description: thesis
        ? 'Skripsi sebelumnya dihentikan. Ajukan judul baru untuk memulai lagi.'
        : 'Setelah judul disetujui, pembimbing ditetapkan dan bimbingan bisa dimulai.',
      action: { label: 'Ajukan Judul', to: '/app/judul?open=new' },
    };
  }
  if (thesis.status === 'COMPLETED') {
    return {
      icon: CheckCircle2,
      tone: 'success',
      title: 'Skripsi selesai',
      description: 'Bimbingan Anda sudah dinyatakan selesai oleh pembimbing. Kartu bimbingan dapat dicetak.',
      action: { label: 'Kartu Bimbingan', to: `/app/progres/${thesis.id}/kartu` },
    };
  }
  if (!thesis.supervisorId) {
    return {
      icon: UserCheck,
      tone: 'info',
      title: 'Menunggu penetapan pembimbing',
      description: 'Judul sudah disetujui. Admin prodi akan menetapkan dosen pembimbing; setelah itu Anda bisa mengajukan jadwal.',
    };
  }
  if (pendingResponses > 0) {
    return {
      icon: CalendarClock,
      tone: 'warning',
      title: 'Pembimbing mengusulkan waktu lain',
      description: 'Terima atau tolak usulan ganti waktu bimbingan.',
      action: { label: 'Tanggapi Usulan', to: '/app/jadwal?tab=perlu' },
    };
  }
  if (summary.upcomingSchedules.length === 0) {
    const sessions = detail?.counts.completedGuidanceSchedules ?? 0;
    return {
      icon: CalendarPlus,
      tone: 'primary',
      title: 'Ajukan jadwal bimbingan',
      description: `Belum ada jadwal mendatang. Sesi selesai: ${sessions} dari minimal ${MIN_GUIDANCE_SESSIONS}.`,
      action: { label: 'Ajukan Jadwal', to: '/app/jadwal?open=new' },
    };
  }
  // Jadwal mendatang bisa berupa sesi terkonfirmasi atau permintaan yang belum ditanggapi pembimbing.
  const next = summary.upcomingSchedules.find((schedule) => schedule.status === 'CONFIRMED');
  if (!next) {
    const waiting = summary.upcomingSchedules[0];
    return {
      icon: Hourglass,
      tone: 'info',
      title: 'Menunggu konfirmasi pembimbing',
      description: `Permintaan bimbingan ${formatDateTime(waiting.scheduledAt)} WIB (${waiting.topic}) belum dikonfirmasi pembimbing.`,
      action: { label: 'Lihat Jadwal', to: '/app/jadwal' },
    };
  }
  return {
    icon: Calendar,
    tone: 'info',
    title: `Bimbingan berikutnya: ${formatDateTime(next.scheduledAt)} WIB`,
    description: `Agenda: ${next.topic}. Siapkan berkas revisi terbaru sebelum sesi.`,
    action: { label: 'Unggah Revisi', to: '/app/revisi?open=upload' },
  };
}

const STEP_TONE: Record<NextStep['tone'], string> = {
  primary: 'border-primary/15 bg-primary/5',
  info: 'border-sky-100 bg-sky-50',
  success: 'border-emerald-100 bg-emerald-50',
  warning: 'border-amber-100 bg-amber-50',
};
const STEP_ICON_TONE: Record<NextStep['tone'], string> = {
  primary: 'bg-primary text-white',
  info: 'bg-sky-600 text-white',
  success: 'bg-emerald-600 text-white',
  warning: 'bg-amber-500 text-white',
};

export function MahasiswaDashboard() {
  const { user } = useAuth();
  const { counts } = useActionCounts();
  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const summary = summaryHook.data?.role === 'MAHASISWA' ? summaryHook.data : null;
  const thesisId = summary?.thesis?.id ?? null;
  const detailHook = useApiData(() => (thesisId ? fetchThesis(thesisId) : Promise.resolve(null)), [thesisId]);
  const needsSubmission = summary !== null && (!summary.thesis || summary.thesis.status === 'CANCELLED');
  const submissionHook = useApiData(
    () => (needsSubmission ? fetchActiveSubmission() : Promise.resolve(null)),
    [needsSubmission],
  );

  const error = summaryHook.error ?? detailHook.error ?? submissionHook.error;
  if (error) {
    return (
      <PageContainer>
        <ErrorState
          message={error}
          onRetry={() => {
            summaryHook.reload();
            detailHook.reload();
            submissionHook.reload();
          }}
        />
      </PageContainer>
    );
  }

  const loading = !summary || (thesisId !== null && detailHook.loading) || (needsSubmission && submissionHook.loading);
  const thesis = summary?.thesis ?? null;
  const detail = detailHook.data?.id === thesisId ? detailHook.data : null;
  const step = !loading && summary ? nextStep(summary, detail, submissionHook.data ?? null, counts.jadwal ?? 0) : null;
  const cancellation = thesis?.status === 'CANCELLED' && detail ? findCancellation(detail.stageHistories) : null;
  const latestRevision = detail?.revisions[0] ?? null;
  const latestNote = detail?.lecturerNotes.at(-1) ?? null;
  const hasActiveThesis = thesis && thesis.status !== 'CANCELLED';

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Ringkasan Akademik"
        title={`Selamat datang, ${user?.name ?? 'Mahasiswa'}`}
        description={hasActiveThesis ? <span className="wrap-break-word">{thesis.title}</span> : 'Ikuti langkah di bawah untuk memulai skripsi Anda.'}
        actions={hasActiveThesis && <GuidanceCardLink thesisId={thesis.id} size="md" />}
      />

      {/* Langkah berikutnya */}
      {!step ? (
        <Skeleton className="h-28 w-full rounded-2xl" />
      ) : (
        <section
          aria-label="Langkah berikutnya"
          className={`flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:p-5 ${STEP_TONE[step.tone]}`}
        >
          <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${STEP_ICON_TONE[step.tone]}`}>
            <step.icon size={20} aria-hidden="true" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-xs font-bold uppercase tracking-wider text-slate-600">Langkah berikutnya</p>
            <p className="mt-0.5 text-base font-bold text-slate-900">{step.title}</p>
            <p className="mt-0.5 text-sm text-slate-600">{step.description}</p>
          </div>
          {step.action && (
            <Link to={step.action.to} className={buttonClassName('primary', 'md', 'w-full sm:w-auto')}>
              {step.action.label}
            </Link>
          )}
        </section>
      )}

      {thesis?.isInactive && thesis.status === 'ACTIVE' && (
        <InactivityNotice
          lastActivityAt={thesis.lastActivityAt}
          hint="Laporkan perkembangan kepada pembimbing minimal sebulan sekali, misalnya dengan mengajukan jadwal bimbingan atau mengunggah revisi."
        />
      )}
      {thesis?.status === 'CANCELLED' && (
        <ThesisCancelledNotice
          reason={cancellation?.note ?? null}
          changedAt={cancellation?.changedAt}
          actorName={cancellation?.actor?.name}
        />
      )}

      {/* Tahapan */}
      <Card title="Tahapan Skripsi">
        {loading ? (
          <Skeleton className="h-20 w-full rounded-xl" />
        ) : (
          <StageTimeline
            currentStage={thesis ? thesis.currentStage : 'TITLE_SUBMITTED'}
            history={detail ? toTimelineEntries(detail.stageHistories) : []}
            stopped={thesis?.status === 'CANCELLED'}
          />
        )}
      </Card>

      {hasActiveThesis && (
        <>
          <StatGrid columns={4}>
            <StatCard
              label="Sesi Bimbingan"
              value={detail ? `${detail.counts.completedGuidanceSchedules}/${MIN_GUIDANCE_SESSIONS}` : '—'}
              hint="Selesai dari minimal"
              icon={CheckCircle2}
              to="/app/progres"
            />
            <StatCard
              label="Jadwal Mendatang"
              value={summary ? summary.upcomingSchedules.length : '—'}
              hint={counts.jadwal ? `${counts.jadwal} perlu ditanggapi` : 'Lihat jadwal'}
              icon={Calendar}
              tone={counts.jadwal ? 'warning' : 'default'}
              to="/app/jadwal"
            />
            <StatCard
              label="Versi Revisi"
              value={latestRevision?.versionNumber ?? 0}
              hint={latestRevision ? 'Lihat riwayat berkas' : 'Belum ada unggahan'}
              icon={FileText}
              to="/app/revisi"
            />
            <StatCard
              label="Catatan Dosen"
              value={detail ? detail.counts.lecturerNotes : '—'}
              hint="Baca umpan balik"
              icon={MessageSquare}
              to="/app/catatan"
            />
          </StatGrid>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12 lg:gap-6">
            <Card
              className="lg:col-span-7"
              title="Catatan Terbaru"
              actions={
                <Link to="/app/catatan" className={buttonClassName('ghost', 'sm', '-my-2 -mr-2 text-primary')}>
                  Semua catatan
                </Link>
              }
            >
              {!detail ? (
                <Skeleton className="h-16 w-full rounded-xl" />
              ) : latestNote ? (
                <div>
                  <ClampedNote note={latestNote.content} lines={4} className="text-sm leading-relaxed text-slate-700" />
                  <p className="mt-2 text-xs text-slate-500">
                    {latestNote.author.name} · {formatDateTime(latestNote.createdAt)} WIB
                  </p>
                </div>
              ) : (
                <p className="text-sm text-slate-500">Belum ada catatan. Catatan pembimbing setelah sesi bimbingan akan tampil di sini.</p>
              )}
            </Card>

            <Card className="lg:col-span-5" title="Dosen Pembimbing">
              {thesis.supervisorName ? (
                <div className="flex items-center gap-4">
                  <Avatar name={thesis.supervisorName} size="lg" />
                  <div className="min-w-0">
                    <p className="font-bold text-slate-900 wrap-break-word">{thesis.supervisorName}</p>
                    {detail?.supervisorIdentityNumber && (
                      <p className="mt-0.5 text-sm text-slate-500">NIP {detail.supervisorIdentityNumber}</p>
                    )}
                  </div>
                </div>
              ) : (
                <Alert tone="info">Pembimbing belum ditetapkan admin prodi.</Alert>
              )}
              <div className="mt-5 grid grid-cols-2 gap-2">
                <Link to="/app/jadwal?open=new" className={buttonClassName('outline', 'md', 'w-full')}>
                  <CalendarPlus size={16} aria-hidden="true" /> Jadwal
                </Link>
                <Link to="/app/revisi?open=upload" className={buttonClassName('outline', 'md', 'w-full')}>
                  <FileUp size={16} aria-hidden="true" /> Revisi
                </Link>
              </div>
            </Card>
          </div>
        </>
      )}
    </PageContainer>
  );
}
