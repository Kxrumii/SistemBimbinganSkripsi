import { useEffect, useMemo, useState, type FormEvent } from 'react';
import { Calendar, ExternalLink, MapPin, Plus, Search, Send, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DemoDataNotice } from '../../components/ui/DemoDataNotice';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Textarea } from '../../components/ui/FormField';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../lib/format';
import { SCHEDULE_STATUS_LABEL } from '../../lib/labels';
import {
  cancelGuidanceSchedule,
  fetchGuidanceScheduleDetail,
  fetchThesisGuidanceSchedules,
  proposeGuidanceReschedule,
  requestGuidanceSchedule,
  respondGuidanceReschedule,
  type GuidanceScheduleListItem,
} from '../../lib/guidanceApi';
import { fetchDashboardSummary } from '../../lib/monitoringApi';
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

const FILTERS: { label: string; status: GuidanceScheduleStatus | null }[] = [
  { label: 'Semua Jadwal', status: null },
  { label: SCHEDULE_STATUS_LABEL.PENDING, status: 'PENDING' },
  { label: SCHEDULE_STATUS_LABEL.CONFIRMED, status: 'CONFIRMED' },
  { label: SCHEDULE_STATUS_LABEL.COMPLETED, status: 'COMPLETED' },
];

function getTomorrowDate(): string {
  const date = new Date();
  date.setDate(date.getDate() + 1);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function toLocalDateTimeInput(value: string): string {
  const date = new Date(value);
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

export function MahasiswaJadwalView() {
  const { user } = useAuth();

  const [schedules, setSchedules] = useState<GuidanceScheduleListItem[]>([]);
  const [supervisorName, setSupervisorName] = useState<string | null>(null);
  const [proposalFromLecturer, setProposalFromLecturer] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actionLoading, setActionLoading] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeFilter, setActiveFilter] = useState<GuidanceScheduleStatus | null>(null);
  const [refreshKey, setRefreshKey] = useState(0);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function loadSchedules() {
      setLoading(true);
      setError(null);

      try {
        const summary = await fetchDashboardSummary();

        if (summary.role !== 'MAHASISWA' || !summary.thesis) {
          if (!cancelled) {
            setSchedules([]);
            setSupervisorName(null);
            setProposalFromLecturer({});
          }
          return;
        }

        const thesis = summary.thesis;
        const result = await fetchThesisGuidanceSchedules(thesis.id, {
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
          setSupervisorName(thesis.supervisorName);
          setProposalFromLecturer(Object.fromEntries(proposalEntries));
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
      const matchesStatus = !activeFilter || schedule.status === activeFilter;
      const matchesSearch =
        !query || schedule.topic.toLocaleLowerCase('id').includes(query);

      return matchesStatus && matchesSearch;
    });
  }, [schedules, searchTerm, activeFilter]);

  function countByStatus(status: GuidanceScheduleStatus | null): number {
    if (!status) return schedules.length;
    return schedules.filter((schedule) => schedule.status === status).length;
  }

  async function handleCreateSchedule(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFormError(null);

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const date = String(form.get('date') ?? '');
    const time = String(form.get('time') ?? '');
    const topic = String(form.get('topic') ?? '').trim();
    const locationOrLink = String(form.get('locationOrLink') ?? '').trim();

    if (!date || !time || !topic) {
      setFormError('Tanggal, waktu, dan topik wajib diisi.');
      return;
    }

    const scheduledAt = new Date(`${date}T${time}`);

    if (Number.isNaN(scheduledAt.getTime())) {
      setFormError('Tanggal atau waktu yang dimasukkan tidak valid.');
      return;
    }

    setActionLoading('create');

    try {
      const summary = await fetchDashboardSummary();

      if (summary.role !== 'MAHASISWA' || !summary.thesis) {
        throw new Error('Kamu belum memiliki skripsi aktif untuk mengajukan jadwal.');
      }

      await requestGuidanceSchedule(summary.thesis.id, {
        topic,
        scheduledAt: scheduledAt.toISOString(),
        ...(locationOrLink ? { locationOrLink } : {}),
      });

      formElement.reset();
      setRefreshKey((value) => value + 1);
    } catch (submitError) {
      setFormError(
        submitError instanceof Error
          ? submitError.message
          : 'Pengajuan jadwal gagal dikirim.',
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
        ? 'Terima usulan waktu baru ini?'
        : 'Tolak usulan waktu baru ini?';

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

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <header className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 pb-5 sm:pb-6 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-2">
            <span className="w-2 h-2 rounded-full bg-primary"></span>
            <span className="text-xs font-bold tracking-wider uppercase text-primary">Penjadwalan & Anti-Bentrok</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight">Jadwal Bimbingan</h1>
          <p className="text-sm text-slate-500 mt-1">
            Kelola sesi konsultasi Anda, konfirmasi usulan dosen, atau ajukan waktu baru.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 w-full md:w-auto">
          <div className="relative w-full sm:w-64">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" size={16} />
            <input
              type="text"
              value={searchTerm}
              onChange={(event) => setSearchTerm(event.target.value)}
              placeholder="Cari agenda..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>

          <Button
            className="rounded-full whitespace-nowrap"
            onClick={() =>
              document.getElementById('form-ajukan-jadwal')?.scrollIntoView({
                behavior: 'smooth',
                block: 'start',
              })
            }
          >
            <Plus size={16} /> Ajukan Jadwal
          </Button>
        </div>
      </header>

      <DemoDataNotice issue="SBS-08" />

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

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-start">
        <div className="lg:col-span-8 flex flex-col gap-4 sm:gap-6">
          {loading && (
            <Card>
              <p className="text-sm text-slate-500">Memuat jadwal bimbingan...</p>
            </Card>
          )}

          {!loading && error && (
            <Card>
              <p role="alert" className="text-sm text-rose-600">{error}</p>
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

          {!loading && !error && visibleSchedules.map((schedule) => {
            const isOnline = schedule.locationOrLink?.startsWith('http');
            const isBusy = actionLoading === schedule.id;

            return (
              <Card key={schedule.id} className="relative overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold">
                    <Calendar size={14} className="text-primary" />
                    {formatDateTime(schedule.scheduledAt)} WIB
                  </div>
                  <StatusBadge
                    label={schedule.isOverdue && schedule.status === "CONFIRMED" ? "Menunggu ditandai selesai" : schedule.isOverdue && (schedule.status === "PENDING" || schedule.status === "RESCHEDULE_PROPOSED") ? "Terlewat" : SCHEDULE_STATUS_LABEL[schedule.status]}
                    tone={STATUS_TONE[schedule.status]}
                  />
                </div>

                <div className="mt-5">
                  <h3 className="text-lg font-bold text-slate-900 leading-snug">{schedule.topic}</h3>
                  <div className="flex flex-wrap items-center gap-4 mt-3 text-sm text-slate-500">
                    <span className="flex items-center gap-1.5">
                      {isOnline ? (
                        <ExternalLink size={16} className="text-slate-400" />
                      ) : (
                        <MapPin size={16} className="text-slate-400" />
                      )}
                      {schedule.locationOrLink ?? 'Lokasi menyusul'}
                    </span>
                    <span className="flex items-center gap-1.5 font-medium text-slate-700">
                      <User size={16} className="text-slate-400" /> {supervisorName ?? 'Pembimbing belum ditetapkan'}
                    </span>
                  </div>
                </div>

                <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
                  {schedule.status === 'COMPLETED' && (
                    <Link
                      to="/app/catatan"
                      className="text-sm font-semibold text-primary hover:text-primary-hover transition-colors"
                    >
                      Lihat Catatan Sesi →
                    </Link>
                  )}

                  {schedule.status === 'CONFIRMED' && !schedule.isOverdue && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={Boolean(actionLoading)}
                      onClick={() => void handleProposeReschedule(schedule)}
                    >
                      Ajukan Waktu Lain
                    </Button>
                  )}

                  {schedule.status === 'CONFIRMED' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={Boolean(actionLoading)}
                      onClick={() => void handleCancel(schedule.id)}
                    >
                      Batalkan
                    </Button>
                  )}

                  {schedule.status === 'PENDING' && (
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={Boolean(actionLoading)}
                      onClick={() => void handleCancel(schedule.id)}
                    >
                      Batalkan
                    </Button>
                  )}

                  {schedule.status === 'RESCHEDULE_PROPOSED' &&
                    proposalFromLecturer[schedule.id] && (
                      <>
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={Boolean(actionLoading)}
                          onClick={() => void handleRescheduleResponse(schedule.id, 'DECLINE')}
                        >
                          Tolak Usulan
                        </Button>
                        {!schedule.isOverdue && (
                          <Button
                            size="sm"
                            disabled={Boolean(actionLoading)}
                            onClick={() => void handleRescheduleResponse(schedule.id, 'ACCEPT')}
                          >
                            Terima Usulan Waktu
                          </Button>
                        )}
                      </>
                    )}

                  {isBusy && (
                    <span className="text-xs text-slate-500">Memproses...</span>
                  )}
                </div>
              </Card>
            );
          })}

          {!loading && !error && visibleSchedules.length === 0 && (
            <Card>
              <p className="text-sm text-slate-500">
                {schedules.length === 0
                  ? 'Belum ada jadwal bimbingan.'
                  : 'Tidak ada jadwal yang sesuai dengan pencarian atau filter.'}
              </p>
            </Card>
          )}
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-8" id="form-ajukan-jadwal">
          <Card title="Ajukan Sesi Baru">
            <p className="text-xs text-slate-500 -mt-1">Sistem akan memvalidasi bentrok dengan jadwal dosen.</p>

            <form className="mt-5 space-y-4" onSubmit={handleCreateSchedule}>
              <Input label="Tanggal Bimbingan" name="date" type="date" defaultValue={getTomorrowDate()} required />
              <Input label="Waktu Mulai" name="time" type="time" defaultValue="10:00" required />
              <Textarea
                label="Topik / Agenda"
                name="topic"
                rows={3}
                required
                placeholder="Pembahasan rancangan metode penelitian..."
              />
              <Input
                label="Lokasi atau Tautan"
                name="locationOrLink"
                hint="Opsional"
                placeholder="Ruang dosen atau URL pertemuan"
              />

              <div className="p-3 bg-emerald-50 text-emerald-800 rounded-xl text-xs flex items-start gap-2 border border-emerald-100">
                <Calendar size={16} className="shrink-0 mt-0.5" />
                <p>Slot yang diajukan akan diperiksa terhadap jadwal pembimbing sebelum disimpan.</p>
              </div>

              {formError && (
                <p role="alert" className="text-xs font-medium text-rose-600">
                  {formError}
                </p>
              )}

              <Button type="submit" className="w-full" disabled={actionLoading !== null}>
                <Send size={16} /> {actionLoading === 'create' ? 'Mengirim...' : 'Kirim Pengajuan'}
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}

