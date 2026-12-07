import { useEffect, useState, type FormEvent } from 'react';
import { Calendar, Plus, Send } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { ErrorState } from '../../components/ui/ErrorState';
import { FilterSelect } from '../../components/ui/FilterSelect';
import { Input, Textarea } from '../../components/ui/FormField';
import { LoadingState } from '../../components/ui/LoadingState';
import { PageHeader } from '../../components/ui/PageHeader';
import { Pagination } from '../../components/ui/Pagination';
import { SearchInput } from '../../components/ui/SearchInput';
import { useAuth } from '../../contexts/useAuth';
import { useApiData } from '../../hooks/useApiData';
import {
  cancelGuidanceSchedule,
  fetchThesisGuidanceSchedules,
  proposeGuidanceReschedule,
  requestGuidanceSchedule,
  respondGuidanceReschedule,
  type GuidanceScheduleListItem,
} from '../../lib/guidanceApi';
import { fetchDashboardSummary } from '../../lib/monitoringApi';
import type { GuidanceScheduleStatus } from '../../types';
import { ScheduleActionPanel, ScheduleCard } from './ScheduleCard';
import {
  nowWibInputValue,
  SCHEDULE_PAGE_SIZE,
  SCHEDULE_STATUS_OPTIONS,
  withProposers,
  type ActionKind,
  type ActionValues,
  type OpenAction,
} from './scheduleShared';

const TOPIC_MAX = 200;
const LOCATION_MAX = 255;

function tomorrowWib(): string {
  return new Date(Date.now() + 31 * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function MahasiswaJadwalView() {
  const { user } = useAuth();
  const [query, setQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | GuidanceScheduleStatus>('all');
  const [page, setPage] = useState(1);
  const [openAction, setOpenAction] = useState<OpenAction | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formNotice, setFormNotice] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);

  // Pencarian ke server diberi jeda agar tidak mengirim permintaan tiap ketikan
  useEffect(() => {
    const timer = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(timer);
  }, [query]);

  useEffect(() => {
    setPage(1);
  }, [debouncedQuery, statusFilter]);

  const summaryHook = useApiData(() => fetchDashboardSummary(), []);
  const thesis = summaryHook.data?.role === 'MAHASISWA' ? summaryHook.data.thesis : null;
  const thesisId = thesis?.id ?? null;

  const listHook = useApiData(
    () =>
      thesisId
        ? withProposers(
            fetchThesisGuidanceSchedules(thesisId, {
              q: debouncedQuery || undefined,
              status: statusFilter === 'all' ? undefined : statusFilter,
              page,
              pageSize: SCHEDULE_PAGE_SIZE,
            }),
          )
        : Promise.resolve(null),
    [thesisId, debouncedQuery, statusFilter, page],
  );

  if (summaryHook.loading) return <LoadingState label="Memuat jadwal bimbingan..." />;
  if (summaryHook.error) return <ErrorState message={summaryHook.error} onRetry={summaryHook.reload} />;

  const writable = thesis?.status === 'ACTIVE';
  const hasSupervisor = Boolean(thesis?.supervisorName);
  const canCreate = writable && hasSupervisor;

  const runAction = async (schedule: GuidanceScheduleListItem, kind: ActionKind, values: ActionValues) => {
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
        return;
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

  // Tombol mengikuti tabel transisi ADR-008 (`database/erd.md`) untuk mahasiswa pemilik.
  const actionsFor = (schedule: GuidanceScheduleListItem, proposerId: string | undefined) => {
    if (schedule.status === 'COMPLETED') {
      return [
        <Link
          key="notes"
          to="/app/catatan"
          className="text-sm font-semibold text-primary hover:text-primary-hover transition-colors"
        >
          Lihat Catatan Sesi →
        </Link>,
      ];
    }
    if (!writable) return [];

    switch (schedule.status) {
      case 'PENDING':
        return [actionButton(schedule, 'reschedule', 'Usulkan Waktu Lain'), actionButton(schedule, 'cancel', 'Batalkan')];
      case 'CONFIRMED':
        return [
          !schedule.isOverdue && actionButton(schedule, 'reschedule', 'Usulkan Waktu Lain'),
          actionButton(schedule, 'cancel', 'Batalkan'),
        ];
      case 'RESCHEDULE_PROPOSED':
        if (proposerId && proposerId !== user?.id) {
          return [
            actionButton(schedule, 'decline', 'Tolak Usulan'),
            !schedule.isOverdue && actionButton(schedule, 'accept', 'Terima Usulan', true),
          ];
        }
        return [
          <span key="waiting" className="text-xs text-slate-500">
            Menunggu respons dosen atas usulan waktu Anda.
          </span>,
        ];
      default:
        return [];
    }
  };

  const handleCreate = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!thesisId || creating) return;
    setFormError(null);
    setFormNotice(null);

    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const date = String(form.get('date') ?? '');
    const time = String(form.get('time') ?? '');
    const topic = String(form.get('topic') ?? '').trim();
    const locationOrLink = String(form.get('locationOrLink') ?? '').trim();

    if (!date || !time || topic.length < 3) {
      setFormError('Tanggal, waktu, dan topik (minimal 3 karakter) wajib diisi.');
      return;
    }

    // Input dibaca sebagai WIB, sama dengan zona waktu tampilan jadwal.
    const scheduledAt = `${date}T${time}:00+07:00`;
    if (new Date(scheduledAt).getTime() <= Date.now()) {
      setFormError('Waktu bimbingan harus di masa depan.');
      return;
    }

    setCreating(true);
    try {
      await requestGuidanceSchedule(thesisId, {
        topic,
        scheduledAt,
        ...(locationOrLink ? { locationOrLink } : {}),
      });
      formElement.reset();
      setFormNotice('Pengajuan jadwal terkirim dan menunggu konfirmasi dosen.');
      listHook.reload();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Pengajuan jadwal gagal dikirim.');
    } finally {
      setCreating(false);
    }
  };

  const list = listHook.data;
  const filtered = Boolean(debouncedQuery) || statusFilter !== 'all';

  return (
    <div className="flex flex-col gap-4 sm:gap-6 lg:gap-8 max-w-7xl mx-auto">
      <PageHeader
        eyebrow="Penjadwalan & Anti-Bentrok"
        title="Jadwal Bimbingan"
        description="Ajukan sesi bimbingan, tanggapi usulan waktu dari dosen, atau batalkan jadwal dengan alasan."
        actions={
          canCreate && (
            <Button
              className="rounded-full whitespace-nowrap"
              onClick={() =>
                document.getElementById('form-ajukan-jadwal')?.scrollIntoView({ behavior: 'smooth', block: 'start' })
              }
            >
              <Plus size={16} /> Ajukan Jadwal
            </Button>
          )
        }
      />

      {!thesis ? (
        <EmptyState
          title="Belum ada skripsi aktif"
          description="Jadwal bimbingan dapat diajukan setelah judul disetujui dan pembimbing ditetapkan."
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 sm:gap-6 lg:gap-8 items-start">
          <div className="lg:col-span-8 flex flex-col gap-4 sm:gap-6 min-w-0">
            <div className="flex flex-col sm:flex-row gap-3">
              <SearchInput value={query} onChange={setQuery} placeholder="Cari topik..." className="md:w-72" />
              <FilterSelect
                value={statusFilter}
                onChange={(value) => setStatusFilter(value as 'all' | GuidanceScheduleStatus)}
                options={SCHEDULE_STATUS_OPTIONS}
              />
            </div>

            {!writable && (
              <p className="text-sm text-slate-600 bg-slate-50 border border-slate-200 rounded-xl p-3">
                Skripsi sudah {thesis.status === 'COMPLETED' ? 'selesai' : 'dihentikan'}, jadi jadwal hanya dapat dilihat.
              </p>
            )}

            {listHook.loading && <LoadingState label="Memuat jadwal bimbingan..." />}
            {!listHook.loading && listHook.error && <ErrorState message={listHook.error} onRetry={listHook.reload} />}
            {!listHook.loading && !listHook.error && list && list.data.length === 0 && (
              <EmptyState
                title={filtered ? 'Tidak ada jadwal yang cocok' : 'Belum ada jadwal bimbingan'}
                description={filtered ? 'Ubah kata kunci atau filter status.' : 'Jadwal yang Anda ajukan akan tampil di sini.'}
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
                    counterpart={thesis.supervisorName ?? 'Pembimbing belum ditetapkan'}
                    proposerText={proposerId ? (proposerId === user?.id ? 'oleh Anda' : 'oleh dosen pembimbing') : undefined}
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

          <div className="lg:col-span-4 lg:sticky lg:top-8 min-w-0" id="form-ajukan-jadwal">
            <Card title="Ajukan Sesi Baru">
              {canCreate ? (
                <form className="mt-1 space-y-4" onSubmit={(event) => void handleCreate(event)}>
                  <Input label="Tanggal Bimbingan" name="date" type="date" defaultValue={tomorrowWib()} min={nowWibInputValue().slice(0, 10)} required />
                  <Input label="Waktu Mulai (WIB)" name="time" type="time" defaultValue="10:00" required />
                  <Textarea
                    label="Topik / Agenda"
                    name="topic"
                    rows={3}
                    required
                    maxLength={TOPIC_MAX}
                    hint={`3–${TOPIC_MAX} karakter.`}
                    placeholder="Pembahasan rancangan metode penelitian..."
                  />
                  <Input
                    label="Lokasi atau Tautan"
                    name="locationOrLink"
                    maxLength={LOCATION_MAX}
                    hint="Opsional"
                    placeholder="Ruang dosen atau URL pertemuan"
                  />

                  <div className="p-3 bg-emerald-50 text-emerald-800 rounded-xl text-xs flex items-start gap-2 border border-emerald-100">
                    <Calendar size={16} className="shrink-0 mt-0.5" />
                    <p>Slot 60 menit diperiksa terhadap jadwal terkonfirmasi dosen pembimbing sebelum disimpan.</p>
                  </div>

                  {formError && (
                    <p role="alert" className="text-xs font-medium text-rose-600 wrap-anywhere">
                      {formError}
                    </p>
                  )}
                  {formNotice && (
                    <p role="status" className="text-xs font-medium text-emerald-700">
                      {formNotice}
                    </p>
                  )}

                  <Button type="submit" className="w-full" disabled={creating}>
                    <Send size={16} /> {creating ? 'Mengirim...' : 'Kirim Pengajuan'}
                  </Button>
                </form>
              ) : (
                <p className="text-sm text-slate-500">
                  {writable
                    ? 'Pembimbing belum ditetapkan. Jadwal dapat diajukan setelah admin menetapkan pembimbing.'
                    : 'Pengajuan jadwal baru tidak tersedia untuk skripsi yang sudah selesai atau dihentikan.'}
                </p>
              )}
            </Card>
          </div>
        </div>
      )}
    </div>
  );
}
