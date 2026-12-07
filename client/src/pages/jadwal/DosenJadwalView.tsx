import { useEffect, useState } from 'react';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { FilterSelect } from '../../components/ui/FilterSelect';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { useAuth } from '../../contexts/useAuth';
import { useApiData } from '../../hooks/useApiData';
import {
  cancelGuidanceSchedule,
  completeGuidanceSchedule,
  decideGuidanceSchedule,
  fetchGuidanceSchedules,
  proposeGuidanceReschedule,
  respondGuidanceReschedule,
  type GuidanceScheduleListItem,
} from '../../lib/guidanceApi';
import type { GuidanceScheduleStatus } from '../../types';
import { ScheduleActionPanel, ScheduleCard } from './ScheduleCard';
import {
  SCHEDULE_PAGE_SIZE,
  SCHEDULE_STATUS_OPTIONS,
  withProposers,
  type ActionKind,
  type ActionValues,
  type OpenAction,
} from './scheduleShared';

export function DosenJadwalView() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | GuidanceScheduleStatus>('all');
  const [page, setPage] = useState(1);
  const [openAction, setOpenAction] = useState<OpenAction | null>(null);

  // Pencarian ke server diberi jeda agar tidak mengirim permintaan tiap ketikan
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, statusFilter]);

  const listHook = useApiData(
    () =>
      withProposers(
        fetchGuidanceSchedules({
          q: debouncedQuery || undefined,
          status: statusFilter === 'all' ? undefined : statusFilter,
          page,
          pageSize: SCHEDULE_PAGE_SIZE,
        }),
      ),
    [debouncedQuery, statusFilter, page],
  );

  const runAction = async (schedule: GuidanceScheduleListItem, kind: ActionKind, values: ActionValues) => {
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
    setOpenAction(null);
    listHook.reload();
  };

  const actionButton = (schedule: GuidanceScheduleListItem, kind: ActionKind, label: string, primary = false) => (
    <Button
      key={kind}
      variant={primary ? 'primary' : 'outline'}
      size="sm"
      aria-expanded={openAction?.scheduleId === schedule.id && openAction.kind === kind}
      onClick={() => setOpenAction({ scheduleId: schedule.id, kind })}
    >
      {label}
    </Button>
  );

  // Tombol mengikuti tabel transisi ADR-008 (`database/erd.md`) untuk dosen pembimbing aktif.
  const actionsFor = (schedule: GuidanceScheduleListItem, proposerId: string | undefined) => {
    switch (schedule.status) {
      case 'PENDING':
        return [
          actionButton(schedule, 'reject', 'Tolak'),
          actionButton(schedule, 'reschedule', 'Usulkan Waktu Lain'),
          !schedule.isOverdue && actionButton(schedule, 'confirm', 'Konfirmasi', true),
        ];
      case 'CONFIRMED':
        return [
          !schedule.isOverdue && actionButton(schedule, 'reschedule', 'Usulkan Waktu Lain'),
          actionButton(schedule, 'cancel', 'Batalkan'),
          actionButton(schedule, 'complete', 'Tandai Selesai', true),
        ];
      case 'RESCHEDULE_PROPOSED':
        if (proposerId && proposerId === schedule.student.id) {
          return [
            actionButton(schedule, 'decline', 'Tolak Usulan'),
            !schedule.isOverdue && actionButton(schedule, 'accept', 'Terima Usulan', true),
          ];
        }
        return [
          <span key="waiting" className="text-xs text-slate-500">
            Menunggu respons mahasiswa atas usulan waktu.
          </span>,
        ];
      default:
        return [];
    }
  };

  const proposerText = (schedule: GuidanceScheduleListItem, proposerId: string | undefined) => {
    if (!proposerId) return undefined;
    if (proposerId === user?.id) return 'oleh Anda';
    if (proposerId === schedule.student.id) return `oleh ${schedule.student.name}`;
    return 'oleh dosen pembimbing sebelumnya';
  };

  const list = listHook.data;

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Penjadwalan & Anti-Bentrok"
        title="Jadwal Bimbingan"
        description="Tinjau permintaan jadwal dari mahasiswa bimbingan: konfirmasi, tolak, usulkan waktu lain, atau tandai sesi selesai."
        actions={
          <div className="flex flex-col sm:flex-row gap-3 w-full md:w-auto">
            <SearchInput value={query} onChange={setQuery} placeholder="Cari topik atau nama mahasiswa..." />
            <FilterSelect
              value={statusFilter}
              onChange={(value) => setStatusFilter(value as 'all' | GuidanceScheduleStatus)}
              options={SCHEDULE_STATUS_OPTIONS}
            />
          </div>
        }
      />

      <div className="flex flex-col gap-4 sm:gap-6">
        {listHook.loading && <LoadingState label="Memuat jadwal bimbingan..." />}
        {!listHook.loading && listHook.error && <ErrorState message={listHook.error} onRetry={listHook.reload} />}
        {!listHook.loading && !listHook.error && list && list.data.length === 0 && (
          <EmptyState
            title={debouncedQuery || statusFilter !== 'all' ? 'Tidak ada jadwal yang cocok' : 'Belum ada jadwal bimbingan'}
            description={
              debouncedQuery || statusFilter !== 'all'
                ? 'Ubah kata kunci atau filter status.'
                : 'Permintaan jadwal dari mahasiswa bimbingan akan tampil di sini.'
            }
          />
        )}
        {!listHook.loading &&
          !listHook.error &&
          list?.data.map((schedule) => {
            const proposerId = list.proposers[schedule.id];
            const active = openAction?.scheduleId === schedule.id ? openAction : null;
            return (
              <ScheduleCard
                key={schedule.id}
                schedule={schedule}
                counterpart={schedule.student.name}
                proposerText={proposerText(schedule, proposerId)}
                actions={actionsFor(schedule, proposerId)}
                panel={
                  active && (
                    <ScheduleActionPanel
                      key={active.kind}
                      kind={active.kind}
                      onSubmit={(values) => runAction(schedule, active.kind, values)}
                      onClose={() => setOpenAction(null)}
                    />
                  )
                }
              />
            );
          })}
        {list && (
          <Pagination
            page={list.meta.page}
            totalPages={list.meta.totalPages}
            totalItems={list.meta.totalItems}
            onChange={setPage}
          />
        )}
      </div>
    </div>
  );
}
