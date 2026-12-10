import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Ban, CalendarClock, CalendarPlus, MessageSquare } from 'lucide-react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../contexts/useAuth';
import { useActionCounts } from '../../hooks/useActionCounts';
import { useApiData } from '../../hooks/useApiData';
import { useToast } from '../../hooks/useToast';
import { buttonClassName } from '../../lib/buttonStyles';
import {
  cancelGuidanceSchedule,
  fetchThesisGuidanceSchedules,
  proposeGuidanceReschedule,
  respondGuidanceReschedule,
  type GuidanceScheduleListItem,
} from '../../lib/guidanceApi';
import { fetchDashboardSummary } from '../../lib/monitoringApi';
import { ScheduleBoard } from './ScheduleBoard';
import { ScheduleFormSheet } from './ScheduleFormSheet';
import { SessionNotesDialog } from './SessionNotesDialog';
import { withProposers, type ActionKind, type ActionValues } from './scheduleShared';

async function runAction(schedule: GuidanceScheduleListItem, kind: ActionKind, values: ActionValues) {
  switch (kind) {
    case 'reschedule':
      await proposeGuidanceReschedule(schedule.id, {
        proposedTime: values.proposedTime ?? '',
        ...(values.reason ? { reason: values.reason } : {}),
      });
      break;
    case 'cancel':
      await cancelGuidanceSchedule(schedule.id, values.reason ?? '');
      break;
    case 'accept':
    case 'decline':
      await respondGuidanceReschedule(schedule.id, { action: kind === 'accept' ? 'ACCEPT' : 'DECLINE' });
      break;
    default:
      break;
  }
}

export function MahasiswaJadwalView() {
  const { user } = useAuth();
  const toast = useToast();
  const { refresh: refreshCounts } = useActionCounts();
  const [searchParams, setSearchParams] = useSearchParams();
  const [formOpen, setFormOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [notesFor, setNotesFor] = useState<GuidanceScheduleListItem | null>(null);

  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const thesis = summaryHook.data?.role === 'MAHASISWA' ? summaryHook.data.thesis : null;
  const writable = thesis?.status === 'ACTIVE';
  const hasSupervisor = Boolean(thesis?.supervisorName);
  const canCreate = writable && hasSupervisor;

  // Deep link `?open=new` dari dashboard membuka form langsung.
  useEffect(() => {
    if (searchParams.get('open') === 'new' && canCreate) {
      setFormOpen(true);
      setSearchParams(
        (params) => {
          params.delete('open');
          return params;
        },
        { replace: true },
      );
    }
  }, [searchParams, setSearchParams, canCreate]);

  const header = (
    <PageHeader
      eyebrow="Penjadwalan"
      title="Jadwal Bimbingan"
      description="Ajukan sesi bimbingan, tanggapi usulan waktu dari pembimbing, atau batalkan jadwal dengan alasan."
      actions={
        canCreate && (
          <Button onClick={() => setFormOpen(true)}>
            <CalendarPlus size={16} aria-hidden="true" /> Ajukan Jadwal
          </Button>
        )
      }
    />
  );

  if (summaryHook.error) {
    return (
      <PageContainer>
        {header}
        <ErrorState message={summaryHook.error} onRetry={summaryHook.reload} />
      </PageContainer>
    );
  }
  if (summaryHook.loading) {
    return (
      <PageContainer>
        {header}
        <ListSkeleton rows={3} label="Memuat jadwal bimbingan..." />
      </PageContainer>
    );
  }

  if (!thesis) {
    return (
      <PageContainer>
        {header}
        <EmptyState
          icon={CalendarClock}
          title="Jadwal belum bisa diajukan"
          description="Jadwal bimbingan dapat diajukan setelah judul disetujui dan pembimbing ditetapkan admin prodi."
          action={
            <Link to="/app/judul" className={buttonClassName('primary')}>
              Ke Pengajuan Judul
            </Link>
          }
        />
      </PageContainer>
    );
  }

  return (
    <PageContainer>
      {header}

      {!writable && (
        <Alert tone="info">
          Skripsi sudah {thesis.status === 'COMPLETED' ? 'selesai' : 'dihentikan'}, jadi jadwal hanya dapat dilihat.
        </Alert>
      )}
      {writable && !hasSupervisor && (
        <Alert tone="info" title="Menunggu penetapan pembimbing">
          Jadwal dapat diajukan setelah admin prodi menetapkan dosen pembimbing.
        </Alert>
      )}

      <ScheduleBoard
        scopeKey={thesis.id}
        refreshKey={refreshKey}
        loadAll={(params) => withProposers(fetchThesisGuidanceSchedules(thesis.id, params))}
        counterpart={() => thesis.supervisorName ?? 'Pembimbing belum ditetapkan'}
        proposerText={(_, proposerId) =>
          proposerId ? (proposerId === user?.id ? 'oleh Anda' : 'oleh dosen pembimbing') : undefined
        }
        // Tombol mengikuti tabel transisi ADR-008 (`database/erd.md`) untuk mahasiswa pemilik.
        actionsFor={(schedule, proposerId, open) => {
          if (schedule.status === 'COMPLETED') {
            return [
              <Button key="notes" variant="ghost" size="sm" className="text-primary" onClick={() => setNotesFor(schedule)}>
                <MessageSquare size={14} aria-hidden="true" /> Lihat Catatan
              </Button>,
            ];
          }
          if (!writable) return [];
          switch (schedule.status) {
            case 'PENDING':
            case 'CONFIRMED':
              return [
                <Button key="cancel" variant="ghost" size="sm" className="text-rose-700" onClick={() => open('cancel')}>
                  <Ban size={14} aria-hidden="true" /> Batalkan
                </Button>,
                !(schedule.status === 'CONFIRMED' && schedule.isOverdue) && (
                  <Button key="reschedule" variant="outline" size="sm" onClick={() => open('reschedule')}>
                    <CalendarClock size={14} aria-hidden="true" /> Usulkan Waktu Lain
                  </Button>
                ),
              ];
            case 'RESCHEDULE_PROPOSED':
              if (proposerId && proposerId !== user?.id) {
                return [
                  <Button key="decline" variant="outline" size="sm" onClick={() => open('decline')}>
                    Tolak Usulan
                  </Button>,
                  !schedule.isOverdue && (
                    <Button key="accept" size="sm" onClick={() => open('accept')}>
                      Terima Usulan
                    </Button>
                  ),
                ];
              }
              return [
                <span key="waiting" className="text-sm text-slate-500">
                  Menunggu jawaban pembimbing atas usulan waktu Anda.
                </span>,
              ];
            default:
              return [];
          }
        }}
        runAction={runAction}
        searchPlaceholder="Cari topik..."
        emptyAll={{
          title: 'Belum ada jadwal bimbingan',
          description: canCreate
            ? 'Ajukan sesi pertama Anda. Pembimbing akan mengonfirmasi atau mengusulkan waktu lain.'
            : 'Jadwal yang diajukan akan tampil di sini.',
          action: canCreate && (
            <Button onClick={() => setFormOpen(true)}>
              <CalendarPlus size={16} aria-hidden="true" /> Ajukan Jadwal
            </Button>
          ),
        }}
        emptyActionable="Usulan ganti waktu dari pembimbing akan muncul di sini untuk Anda terima atau tolak."
      />

      {canCreate && (
        <ScheduleFormSheet
          open={formOpen}
          thesisId={thesis.id}
          supervisorName={thesis.supervisorName ?? 'pembimbing'}
          onClose={() => setFormOpen(false)}
          onCreated={() => {
            setFormOpen(false);
            setRefreshKey((value) => value + 1);
            refreshCounts();
            toast.show({
              title: 'Permintaan jadwal terkirim',
              description: 'Menunggu konfirmasi pembimbing. Statusnya tampil di tab Semua jadwal.',
            });
          }}
        />
      )}
      <SessionNotesDialog
        schedule={notesFor}
        counterpart={thesis.supervisorName ?? undefined}
        onClose={() => setNotesFor(null)}
      />
    </PageContainer>
  );
}
