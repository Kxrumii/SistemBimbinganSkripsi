import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { Ban, CalendarClock, CheckCircle2, Check, MessageSquare, X } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { FilterSelect } from '../../components/ui/FilterSelect';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { ListSkeleton } from '../../components/ui/Skeleton';
import { useAuth } from '../../contexts/useAuth';
import { useApiData } from '../../hooks/useApiData';
import {
  cancelGuidanceSchedule,
  completeGuidanceSchedule,
  decideGuidanceSchedule,
  fetchGuidanceSchedules,
  fetchThesisGuidanceSchedules,
  proposeGuidanceReschedule,
  respondGuidanceReschedule,
  type GuidanceScheduleListItem,
} from '../../lib/guidanceApi';
import { fetchTheses } from '../../lib/monitoringApi';
import { ScheduleBoard } from './ScheduleBoard';
import { SessionNotesDialog } from './SessionNotesDialog';
import { withProposers, type ActionKind, type ActionValues } from './scheduleShared';

async function runAction(schedule: GuidanceScheduleListItem, kind: ActionKind, values: ActionValues) {
  switch (kind) {
    case 'confirm':
      await decideGuidanceSchedule(schedule.id, { action: 'CONFIRM' });
      break;
    case 'reject':
      await decideGuidanceSchedule(schedule.id, { action: 'REJECT', ...(values.reason ? { reason: values.reason } : {}) });
      break;
    case 'reschedule':
      await proposeGuidanceReschedule(schedule.id, {
        proposedTime: values.proposedTime ?? '',
        ...(values.reason ? { reason: values.reason } : {}),
      });
      break;
    case 'cancel':
      await cancelGuidanceSchedule(schedule.id, values.reason ?? '');
      break;
    case 'complete':
      await completeGuidanceSchedule(schedule.id);
      break;
    case 'accept':
    case 'decline':
      await respondGuidanceReschedule(schedule.id, { action: kind === 'accept' ? 'ACCEPT' : 'DECLINE' });
      break;
  }
}

export function DosenJadwalView() {
  const { user } = useAuth();
  const [notesFor, setNotesFor] = useState<GuidanceScheduleListItem | null>(null);
  const [searchParams, setSearchParams] = useSearchParams();

  // Filter per mahasiswa bimbingan; pilihan disimpan di URL (`?thesis=`) agar bisa ditautkan.
  const theses = useApiData(() => fetchTheses({ pageSize: 100 }), []);
  const students = (theses.data?.items ?? [])
    .map((thesis) => ({ value: thesis.id, label: thesis.studentName }))
    .sort((a, b) => a.label.localeCompare(b.label, 'id'));
  const requested = searchParams.get('thesis');
  // ID yang tidak ada di daftar bimbingan diabaikan setelah daftar termuat.
  const thesisId = requested && students.some((s) => s.value === requested) ? requested : null;
  const setThesis = (value: string) =>
    setSearchParams(
      (params) => {
        if (value === 'all') params.delete('thesis');
        else params.set('thesis', value);
        return params;
      },
      { replace: true },
    );

  return (
    <PageContainer>
      <PageHeader
        eyebrow="Penjadwalan"
        title="Jadwal Bimbingan"
        description="Konfirmasi permintaan jadwal dari mahasiswa bimbingan, usulkan waktu lain bila bentrok, dan tandai sesi yang sudah selesai."
        actions={
          students.length > 1 && (
            <FilterSelect
              label="Filter mahasiswa bimbingan"
              value={thesisId ?? 'all'}
              onChange={setThesis}
              options={[{ value: 'all', label: 'Semua mahasiswa' }, ...students]}
              className="md:min-w-64"
            />
          )
        }
      />

      {requested && !theses.data && !theses.error ? (
        // Tautan `?thesis=` diperiksa dulu terhadap daftar bimbingan agar ID asing tidak memicu request.
        <ListSkeleton rows={3} label="Memuat jadwal bimbingan..." />
      ) : (

      <ScheduleBoard
        loadAll={(params) =>
          withProposers(thesisId ? fetchThesisGuidanceSchedules(thesisId, params) : fetchGuidanceSchedules(params))
        }
        scopeKey={thesisId}
        actionableFilter={thesisId ? (schedule) => schedule.thesisId === thesisId : undefined}
        counterpart={(schedule) => schedule.student.name}
        proposerText={(schedule, proposerId) => {
          if (!proposerId) return undefined;
          if (proposerId === user?.id) return 'oleh Anda';
          if (proposerId === schedule.student.id) return `oleh ${schedule.student.name}`;
          return 'oleh dosen pembimbing sebelumnya';
        }}
        // Tombol mengikuti tabel transisi ADR-008 (`database/erd.md`) untuk dosen pembimbing aktif.
        actionsFor={(schedule, proposerId, open) => {
          switch (schedule.status) {
            case 'COMPLETED':
              return [
                <Button key="notes" variant="ghost" size="sm" className="text-primary" onClick={() => setNotesFor(schedule)}>
                  <MessageSquare size={14} aria-hidden="true" /> Lihat Catatan
                </Button>,
              ];
            case 'PENDING':
              return [
                <Button key="reject" variant="ghost" size="sm" className="text-rose-700" onClick={() => open('reject')}>
                  <X size={14} aria-hidden="true" /> Tolak
                </Button>,
                <Button key="reschedule" variant="outline" size="sm" onClick={() => open('reschedule')}>
                  <CalendarClock size={14} aria-hidden="true" /> Usulkan Waktu Lain
                </Button>,
                !schedule.isOverdue && (
                  <Button key="confirm" size="sm" onClick={() => open('confirm')}>
                    <Check size={14} aria-hidden="true" /> Konfirmasi
                  </Button>
                ),
              ];
            case 'CONFIRMED':
              return [
                <Button key="cancel" variant="ghost" size="sm" className="text-rose-700" onClick={() => open('cancel')}>
                  <Ban size={14} aria-hidden="true" /> Batalkan
                </Button>,
                !schedule.isOverdue && (
                  <Button key="reschedule" variant="outline" size="sm" onClick={() => open('reschedule')}>
                    <CalendarClock size={14} aria-hidden="true" /> Usulkan Waktu Lain
                  </Button>
                ),
                <Button key="complete" size="sm" onClick={() => open('complete')}>
                  <CheckCircle2 size={14} aria-hidden="true" /> Tandai Selesai
                </Button>,
              ];
            case 'RESCHEDULE_PROPOSED':
              if (proposerId && proposerId === schedule.student.id) {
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
                  Menunggu jawaban mahasiswa atas usulan waktu.
                </span>,
              ];
            default:
              return [];
          }
        }}
        runAction={runAction}
        successToast={(schedule, kind) =>
          kind === 'complete'
            ? {
                title: 'Sesi ditandai selesai',
                description: 'Sesi ini dihitung di kartu bimbingan. Tambahkan catatan untuk mahasiswa.',
                action: {
                  label: 'Tulis catatan sesi',
                  to: `/app/catatan?thesis=${schedule.thesisId}&schedule=${schedule.id}&open=new`,
                },
              }
            : undefined
        }
        searchPlaceholder="Cari topik atau nama mahasiswa..."
        emptyAll={{
          title: 'Belum ada jadwal bimbingan',
          description: 'Permintaan jadwal dari mahasiswa bimbingan akan tampil di sini.',
        }}
        emptyActionable="Permintaan jadwal baru dan usulan ganti waktu dari mahasiswa akan muncul di sini."
      />
      )}
      <SessionNotesDialog
        schedule={notesFor}
        counterpart={notesFor?.student.name}
        canWrite
        onClose={() => setNotesFor(null)}
      />
    </PageContainer>
  );
}
