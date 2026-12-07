import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  ExternalLink,
  MapPin,
  Search,
  User,
} from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { PageHeader } from '../../components/ui/PageHeader';
import { formatDateTime } from '../../lib/format';
import { SCHEDULE_STATUS_LABEL } from '../../lib/labels';
import {
  cancelGuidanceSchedule,
  completeGuidanceSchedule,
  decideGuidanceSchedule,
  fetchGuidanceScheduleDetail,
  fetchGuidanceSchedules,
  proposeGuidanceReschedule,
  respondGuidanceReschedule,
  type GuidanceScheduleListItem,
} from '../../lib/guidanceApi';
import { useAuth } from '../../contexts/useAuth';
import type { GuidanceScheduleStatus } from '../../types';

const STATUS_TONE: Record<GuidanceScheduleStatus, StatusTone> = {
  PENDING: 'warning',
  RESCHEDULE_PROPOSED: 'info',
  CONFIRMED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'danger',
  COMPLETED: 'neutral',
};

const FILTERS: {
  label: string;
  status: GuidanceScheduleStatus | null;
}[] = [
  { label: 'Semua Jadwal', status: null },
  { label: SCHEDULE_STATUS_LABEL.PENDING, status: 'PENDING' },
  { label: SCHEDULE_STATUS_LABEL.CONFIRMED, status: 'CONFIRMED' },
  { label: SCHEDULE_STATUS_LABEL.COMPLETED, status: 'COMPLETED' },
];

function toLocalDateTimeInput(value: string): string {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');

  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function DosenJadwalView() {
  const { user } = useAuth();

  const [schedules, setSchedules] = useState<GuidanceScheduleListItem[]>([]);
  const [proposalFromStudent, setProposalFromStudent] = useState<
    Record<string, boolean>
  >({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] =
    useState<GuidanceScheduleStatus | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    let cancelled = false;

    async function loadSchedules() {
      setLoading(true);
      setError(null);

      try {
        const result = await fetchGuidanceSchedules({
          page: 1,
          pageSize: 100,
        });

        const proposedSchedules = result.data.filter(
          (schedule) => schedule.status === 'RESCHEDULE_PROPOSED',
        );

        const proposalEntries = await Promise.all(
          proposedSchedules.map(async (schedule) => {
            const detail = await fetchGuidanceScheduleDetail(schedule.id);
            const proposal = [...detail.events]
              .reverse()
              .find((event) => event.eventType === 'RESCHEDULE_PROPOSED');

            return [
              schedule.id,
              Boolean(proposal && proposal.actorId !== user?.id),
            ] as const;
          }),
        );

        if (!cancelled) {
          setSchedules(
            [...result.data].sort(
              (a, b) =>
                new Date(b.scheduledAt).getTime() -
                new Date(a.scheduledAt).getTime(),
            ),
          );
          setProposalFromStudent(Object.fromEntries(proposalEntries));
        }
      } catch (loadError) {
        if (!cancelled) {
          setError(
            loadError instanceof Error
              ? loadError.message
              : 'Gagal memuat jadwal bimbingan.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void loadSchedules();

    return () => {
      cancelled = true;
    };
  }, [refreshKey, user?.id]);

  const visibleSchedules = useMemo(() => {
    const query = searchTerm.trim().toLocaleLowerCase('id');

    return schedules.filter((schedule) => {
      const matchesStatus =
        !activeFilter || schedule.status === activeFilter;

      const matchesSearch =
        !query ||
        schedule.topic.toLocaleLowerCase('id').includes(query) ||
        schedule.student.name.toLocaleLowerCase('id').includes(query);

      return matchesStatus && matchesSearch;
    });
  }, [schedules, searchTerm, activeFilter]);

  function countByStatus(status: GuidanceScheduleStatus | null): number {
    if (!status) return schedules.length;

    return schedules.filter((schedule) => schedule.status === status).length;
  }

  async function handleDecision(
    scheduleId: string,
    action: 'CONFIRM' | 'REJECT',
  ) {
    let reason: string | undefined;

    if (action === 'REJECT') {
      const input = window.prompt('Masukkan alasan penolakan jadwal:');

      if (input === null) return;

      if (input.trim().length < 3) {
        window.alert('Alasan penolakan minimal 3 karakter.');
        return;
      }

      reason = input.trim();
    } else if (!window.confirm('Konfirmasi jadwal bimbingan ini?')) {
      return;
    }

    setActionLoading(scheduleId);

    try {
      await decideGuidanceSchedule(scheduleId, {
        action,
        ...(reason ? { reason } : {}),
      });

      setRefreshKey((value) => value + 1);
    } catch (actionError) {
      window.alert(
        actionError instanceof Error
          ? actionError.message
          : 'Keputusan jadwal gagal disimpan.',
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function handleCancel(scheduleId: string) {
    const reason = window.prompt('Masukkan alasan pembatalan jadwal:');

    if (reason === null) return;

    if (reason.trim().length < 3) {
      window.alert('Alasan pembatalan minimal 3 karakter.');
      return;
    }

    setActionLoading(scheduleId);

    try {
      await cancelGuidanceSchedule(scheduleId, reason.trim());
      setRefreshKey((value) => value + 1);
    } catch (actionError) {
      window.alert(
        actionError instanceof Error
          ? actionError.message
          : 'Jadwal gagal dibatalkan.',
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function handleProposeReschedule(schedule: GuidanceScheduleListItem) {
    const currentTime = toLocalDateTimeInput(schedule.scheduledAt);
    const proposedTime = window.prompt(
      'Masukkan waktu baru (format: YYYY-MM-DDTHH:mm):',
      currentTime,
    );

    if (proposedTime === null) return;

    const parsedTime = new Date(proposedTime);

    if (
      !proposedTime.trim() ||
      Number.isNaN(parsedTime.getTime()) ||
      parsedTime.getTime() <= Date.now()
    ) {
      window.alert('Masukkan waktu baru yang valid dan belum berlalu.');
      return;
    }

    const reason = window.prompt('Alasan perubahan waktu (opsional):');

    if (reason === null) return;

    setActionLoading(schedule.id);

    try {
      await proposeGuidanceReschedule(schedule.id, {
        proposedTime: parsedTime.toISOString(),
        ...(reason.trim() ? { reason: reason.trim() } : {}),
      });

      setRefreshKey((value) => value + 1);
    } catch (actionError) {
      window.alert(
        actionError instanceof Error
          ? actionError.message
          : 'Usulan perubahan waktu gagal dikirim.',
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function handleRescheduleResponse(
    scheduleId: string,
    action: 'ACCEPT' | 'DECLINE',
  ) {
    const confirmation =
      action === 'ACCEPT'
        ? 'Terima usulan waktu baru dari mahasiswa?'
        : 'Tolak usulan waktu baru dari mahasiswa?';

    if (!window.confirm(confirmation)) return;

    setActionLoading(scheduleId);

    try {
      await respondGuidanceReschedule(scheduleId, { action });
      setRefreshKey((value) => value + 1);
    } catch (actionError) {
      window.alert(
        actionError instanceof Error
          ? actionError.message
          : 'Respons usulan perubahan waktu gagal disimpan.',
      );
    } finally {
      setActionLoading(null);
    }
  }

  async function handleComplete(scheduleId: string) {
    if (!window.confirm('Tandai sesi bimbingan ini sudah selesai?')) return;

    setActionLoading(scheduleId);

    try {
      await completeGuidanceSchedule(scheduleId);
      setRefreshKey((value) => value + 1);
    } catch (actionError) {
      window.alert(
        actionError instanceof Error
          ? actionError.message
          : 'Jadwal gagal ditandai selesai.',
      );
    } finally {
      setActionLoading(null);
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Penjadwalan & Anti-Bentrok"
        title="Jadwal Bimbingan"
        description="Tinjau permintaan jadwal dari mahasiswa bimbingan, konfirmasi, tolak, atau usulkan waktu baru."
      />

      <div className="flex items-center gap-3 w-full md:w-auto">
        <div className="relative w-full md:w-80">
          <Search
            className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400"
            size={16}
          />
          <input
            type="text"
            value={searchTerm}
            onChange={(event) => setSearchTerm(event.target.value)}
            placeholder="Cari agenda atau nama mahasiswa..."
            className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
          />
        </div>
      </div>

      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        {FILTERS.map((filter) => (
          <button
            key={filter.label}
            type="button"
            onClick={() => setActiveFilter(filter.status)}
            aria-pressed={activeFilter === filter.status}
            className={
              activeFilter === filter.status
                ? 'px-4 py-2 rounded-full bg-primary text-white text-sm font-medium shadow-sm whitespace-nowrap'
                : 'px-4 py-2 rounded-full bg-white border border-slate-200 text-slate-600 hover:bg-slate-50 text-sm font-medium transition whitespace-nowrap'
            }
          >
            {filter.label} ({countByStatus(filter.status)})
          </button>
        ))}
      </div>

      <div className="flex flex-col gap-6">
        {loading && (
          <Card>
            <p className="text-sm text-slate-500">
              Memuat jadwal bimbingan...
            </p>
          </Card>
        )}

        {!loading && error && (
          <Card>
            <p role="alert" className="text-sm text-rose-600">
              {error}
            </p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3"
              onClick={() => setRefreshKey((value) => value + 1)}
            >
              Coba Lagi
            </Button>
          </Card>
        )}

        {!loading &&
          !error &&
          visibleSchedules.map((schedule) => {
            const isBusy = actionLoading === schedule.id;
            const isOnline = schedule.locationOrLink?.startsWith('http');
            const studentProposed = proposalFromStudent[schedule.id];

            const statusLabel =
              schedule.isOverdue &&
              (schedule.status === 'PENDING' ||
                schedule.status === 'RESCHEDULE_PROPOSED')
                ? 'Terlewat'
                : schedule.isOverdue && schedule.status === 'CONFIRMED'
                  ? 'Menunggu ditandai selesai'
                  : SCHEDULE_STATUS_LABEL[schedule.status];

            return (
              <Card key={schedule.id} className="relative overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold">
                    <Calendar size={14} className="text-primary" />
                    {formatDateTime(schedule.scheduledAt)} WIB
                  </div>

                  <StatusBadge
                    label={statusLabel}
                    tone={STATUS_TONE[schedule.status]}
                  />
                </div>

                <div className="mt-5">
                  <h3 className="text-lg font-bold text-slate-900 leading-snug">
                    {schedule.topic}
                  </h3>

                  <div className="flex flex-wrap items-center gap-4 mt-3 text-sm text-slate-500">
                    <span className="flex items-center gap-1.5">
                      <User size={16} className="text-slate-400" />
                      {schedule.student.name}
                    </span>

                    <span className="flex items-center gap-1.5">
                      {isOnline ? (
                        <ExternalLink size={16} className="text-slate-400" />
                      ) : (
                        <MapPin size={16} className="text-slate-400" />
                      )}
                      {schedule.locationOrLink ?? 'Lokasi menyusul'}
                    </span>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
                  {schedule.status === 'PENDING' && (
                    <>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={Boolean(actionLoading)}
                        onClick={() => void handleDecision(schedule.id, 'REJECT')}
                      >
                        Tolak
                      </Button>

                      {!schedule.isOverdue && (
                        <Button
                          size="sm"
                          disabled={Boolean(actionLoading)}
                          onClick={() => void handleDecision(schedule.id, 'CONFIRM')}
                        >
                          Konfirmasi
                        </Button>
                      )}

                      <Button
                        variant="outline"
                        size="sm"
                        disabled={Boolean(actionLoading)}
                        onClick={() => void handleCancel(schedule.id)}
                      >
                        Batalkan
                      </Button>
                    </>
                  )}

                  {schedule.status === 'CONFIRMED' && (
                    <>
                      {!schedule.isOverdue && (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={Boolean(actionLoading)}
                          onClick={() => void handleProposeReschedule(schedule)}
                        >
                          Ajukan Waktu Lain
                        </Button>
                      )}

                      <Button
                        variant="outline"
                        size="sm"
                        disabled={Boolean(actionLoading)}
                        onClick={() => void handleCancel(schedule.id)}
                      >
                        Batalkan
                      </Button>

                      <Button
                        size="sm"
                        disabled={Boolean(actionLoading)}
                        onClick={() => void handleComplete(schedule.id)}
                      >
                        Tandai Selesai
                      </Button>
                    </>
                  )}

                  {schedule.status === 'RESCHEDULE_PROPOSED' &&
                    studentProposed && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={Boolean(actionLoading)}
                          onClick={() =>
                            void handleRescheduleResponse(schedule.id, 'DECLINE')
                          }
                        >
                          Tolak Usulan
                        </Button>

                        {!schedule.isOverdue && (
                          <Button
                            size="sm"
                            disabled={Boolean(actionLoading)}
                            onClick={() =>
                              void handleRescheduleResponse(schedule.id, 'ACCEPT')
                            }
                          >
                            Terima Usulan Waktu
                          </Button>
                        )}
                      </>
                    )}

                  {schedule.status === 'RESCHEDULE_PROPOSED' &&
                    !studentProposed && (
                      <span className="text-xs text-slate-500">
                        Menunggu respons mahasiswa atas usulan dosen.
                      </span>
                    )}

                  {schedule.status === 'RESCHEDULE_PROPOSED' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={Boolean(actionLoading)}
                      onClick={() => void handleCancel(schedule.id)}
                    >
                      Batalkan
                    </Button>
                  )}

                  {isBusy && (
                    <span className="text-xs text-slate-500">
                      Memproses...
                    </span>
                  )}
                </div>
              </Card>
            );
          })}

        {!loading && !error && visibleSchedules.length === 0 && (
          <Card>
            <p className="text-sm text-slate-500">
              {schedules.length === 0
                ? 'Belum ada jadwal bimbingan untuk mahasiswa yang kamu bimbing.'
                : 'Tidak ada jadwal yang sesuai dengan pencarian atau filter.'}
            </p>
          </Card>
        )}
      </div>
    </div>
  );
}
