import { Link } from 'react-router-dom';
import { Ban, BookOpen, CheckCircle2, FileText, Hourglass, Layers, UserCheck, UserPlus } from 'lucide-react';
import { ActionPanel } from '../../components/ui/ActionPanel';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Skeleton } from '../../components/ui/Skeleton';
import { StatCard, StatGrid } from '../../components/ui/StatCard';
import { useApiData } from '../../hooks/useApiData';
import { buttonClassName } from '../../lib/buttonStyles';
import { formatDate } from '../../lib/format';
import { INACTIVITY_DAYS, THESIS_STAGE_FILTER_OPTIONS } from '../../lib/labels';
import { fetchDashboardSummary, fetchTheses } from '../../lib/monitoringApi';

const UNASSIGNED_LIMIT = 5;

export function AdminDashboard() {
  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const unassignedHook = useApiData(
    () => fetchTheses({ stage: 'TITLE_APPROVED', status: 'ACTIVE', pageSize: UNASSIGNED_LIMIT }),
    [],
  );

  const error = summaryHook.error ?? unassignedHook.error;
  if (error) {
    return (
      <PageContainer>
        <ErrorState
          message={error}
          onRetry={() => {
            summaryHook.reload();
            unassignedHook.reload();
          }}
        />
      </PageContainer>
    );
  }

  const summary = summaryHook.data?.role === 'ADMIN' ? summaryHook.data : null;
  const unassigned = unassignedHook.data;
  const loading = !summary || !unassigned;

  const submitted = summary?.titleSubmissions.SUBMITTED ?? 0;
  const underReview = summary?.titleSubmissions.UNDER_REVIEW ?? 0;
  const totalTheses = summary ? Object.values(summary.thesisStatuses).reduce((total, count) => total + count, 0) : 0;
  const stages = THESIS_STAGE_FILTER_OPTIONS;

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Ringkasan Administrasi"
        title="Dashboard Administrator"
        description="Pantau pengajuan judul, penetapan pembimbing, dan tahapan skripsi."
      />

      <ActionPanel
        title="Perlu Tindakan"
        description="Pekerjaan admin prodi yang menunggu, urut sesuai alur skripsi."
        loading={loading}
        emptyDescription="Tidak ada pengajuan yang menunggu, semua skripsi sudah memiliki pembimbing, dan tidak ada skripsi tanpa aktivitas."
        items={[
          {
            id: 'submitted',
            icon: FileText,
            title: 'Pengajuan judul belum ditinjau',
            description: 'Mulai tinjau, lalu setujui atau tolak dengan catatan.',
            count: submitted,
            to: '/app/judul?status=SUBMITTED',
          },
          {
            id: 'review',
            icon: FileText,
            title: 'Pengajuan judul menunggu keputusan',
            description: 'Sudah ditinjau, belum disetujui atau ditolak.',
            count: underReview,
            to: '/app/judul?status=UNDER_REVIEW',
          },
          {
            id: 'unassigned',
            icon: UserPlus,
            title: 'Skripsi belum ada pembimbing',
            description: 'Mahasiswa baru bisa mengajukan jadwal setelah pembimbing ditetapkan.',
            count: unassigned?.meta.totalItems ?? 0,
            to: '/app/skripsi?view=unassigned',
          },
          {
            id: 'inactive',
            icon: Hourglass,
            title: `Skripsi tanpa aktivitas lebih dari ${INACTIVITY_DAYS} hari`,
            description: 'Pertimbangkan untuk menghubungi mahasiswa atau pembimbing.',
            count: summary?.inactiveTheses ?? 0,
            to: '/app/progres?activity=inactive',
            tone: 'danger',
          },
        ]}
      />

      <StatGrid columns={4}>
        <StatCard label="Total Skripsi" value={loading ? '—' : totalTheses} hint="Semua status" icon={Layers} to="/app/progres" />
        <StatCard label="Skripsi Aktif" value={summary?.thesisStatuses.ACTIVE ?? '—'} hint="Sedang berjalan" icon={BookOpen} to="/app/progres?status=ACTIVE" />
        <StatCard label="Selesai" value={summary?.thesisStatuses.COMPLETED ?? '—'} hint="Bimbingan tuntas" icon={CheckCircle2} tone="success" to="/app/progres?status=COMPLETED" />
        <StatCard label="Dihentikan" value={summary?.thesisStatuses.CANCELLED ?? '—'} hint="Oleh program studi" icon={Ban} tone="danger" to="/app/progres?status=CANCELLED" />
      </StatGrid>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2 lg:gap-6">
        <Card
          title="Skripsi Belum Ada Pembimbing"
          description="Tetapkan pembimbing agar bimbingan bisa dimulai."
          actions={
            (unassigned?.meta.totalItems ?? 0) > UNASSIGNED_LIMIT && (
              <Link to="/app/skripsi?view=unassigned" className="text-sm font-semibold text-primary hover:text-primary-hover">
                Lihat semua
              </Link>
            )
          }
        >
          {!unassigned ? (
            <div className="space-y-2">
              <Skeleton className="h-14 w-full rounded-xl" />
              <Skeleton className="h-14 w-full rounded-xl" />
            </div>
          ) : unassigned.items.length === 0 ? (
            <EmptyState icon={UserCheck} title="Semua skripsi aktif sudah memiliki pembimbing" />
          ) : (
            <ul className="divide-y divide-slate-100">
              {unassigned.items.map((thesis) => (
                <li key={thesis.id} className="flex flex-col gap-3 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-slate-900">{thesis.studentName}</p>
                    <p className="mt-0.5 text-sm text-slate-600 wrap-break-word">{thesis.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500">Disetujui {formatDate(thesis.createdAt)}</p>
                  </div>
                  <Link to={`/app/skripsi?assign=${thesis.id}`} className={buttonClassName('primary', 'sm')}>
                    <UserPlus size={14} aria-hidden="true" /> Tetapkan
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Skripsi per Tahap" description="Semua skripsi menurut tahap terakhirnya, termasuk yang dihentikan.">
          {!summary ? (
            <div className="space-y-2">
              {stages.map((stage) => (
                <Skeleton key={stage.key} className="h-9 w-full rounded-lg" />
              ))}
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {stages.map((stage) => (
                <li key={stage.key}>
                  <Link
                    to={`/app/progres?stage=${stage.key}`}
                    className="flex min-h-11 items-center justify-between gap-3 py-2 text-sm transition-colors hover:text-primary"
                  >
                    <span className="text-slate-600">{stage.label}</span>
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
