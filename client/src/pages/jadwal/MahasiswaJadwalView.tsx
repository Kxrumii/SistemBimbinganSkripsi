import { Calendar, ExternalLink, MapPin, Plus, Search, Send, User } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DemoDataNotice } from '../../components/ui/DemoDataNotice';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Textarea } from '../../components/ui/FormField';
import { StatusBadge, type StatusTone } from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../lib/format';
import { SCHEDULE_STATUS_LABEL } from '../../lib/labels';
import { DEMO_SCHEDULES } from '../../mocks/demoData';
import type { GuidanceScheduleStatus } from '../../types';

const STATUS_TONE: Record<GuidanceScheduleStatus, StatusTone> = {
  PENDING: 'warning',
  RESCHEDULE_PROPOSED: 'info',
  CONFIRMED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'danger',
  COMPLETED: 'neutral',
};

const SORTED_SCHEDULES = [...DEMO_SCHEDULES].sort(
  (a, b) => new Date(b.scheduledAt).getTime() - new Date(a.scheduledAt).getTime(),
);

const FILTERS: { label: string; status: GuidanceScheduleStatus | null }[] = [
  { label: 'Semua Jadwal', status: null },
  { label: SCHEDULE_STATUS_LABEL.PENDING, status: 'PENDING' },
  { label: SCHEDULE_STATUS_LABEL.CONFIRMED, status: 'CONFIRMED' },
  { label: SCHEDULE_STATUS_LABEL.COMPLETED, status: 'COMPLETED' },
];

function countByStatus(status: GuidanceScheduleStatus | null): number {
  if (!status) return SORTED_SCHEDULES.length;
  return SORTED_SCHEDULES.filter((schedule) => schedule.status === status).length;
}

export function MahasiswaJadwalView() {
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
              placeholder="Cari agenda atau dosen..."
              className="w-full pl-9 pr-4 py-2 text-sm bg-white border border-slate-200 rounded-full focus:outline-none focus:ring-2 focus:ring-primary/20 transition-all"
            />
          </div>

          <Button className="rounded-full whitespace-nowrap" disabled>
            <Plus size={16} /> Ajukan Jadwal
          </Button>
        </div>
      </header>

      <DemoDataNotice issue="SBS-08" />

      <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
        {FILTERS.map((filter, index) => (
          <button
            key={filter.label}
            type="button"
            className={
              index === 0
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
          {SORTED_SCHEDULES.map((schedule) => {
            const isOnline = schedule.locationOrLink?.startsWith('http');
            return (
              <Card key={schedule.id} className="relative overflow-hidden">
                <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
                  <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold">
                    <Calendar size={14} className="text-primary" />
                    {formatDateTime(schedule.scheduledAt)} WIB
                  </div>
                  <StatusBadge
                    label={SCHEDULE_STATUS_LABEL[schedule.status]}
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
                      <User size={16} className="text-slate-400" /> {schedule.supervisorName}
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

                  {schedule.status === 'CONFIRMED' && (
                    <>
                      <Button variant="outline" size="sm">
                        Ajukan Waktu Lain
                      </Button>
                      <Button variant="outline" size="sm">
                        Batalkan
                      </Button>
                    </>
                  )}

                  {schedule.status === 'PENDING' && (
                    <Button variant="outline" size="sm">
                      Batalkan
                    </Button>
                  )}

                  {schedule.status === 'RESCHEDULE_PROPOSED' && (
                    <>
                      <Button variant="outline" size="sm">
                        Tolak Usulan
                      </Button>
                      <Button size="sm">Terima Usulan Waktu</Button>
                    </>
                  )}
                </div>
              </Card>
            );
          })}

          {SORTED_SCHEDULES.length === 0 && (
            <Card>
              <p className="text-sm text-slate-500">Belum ada jadwal bimbingan.</p>
            </Card>
          )}
        </div>

        <div className="lg:col-span-4 lg:sticky lg:top-8">
          <Card title="Ajukan Sesi Baru">
            <p className="text-xs text-slate-500 -mt-1">Sistem akan memvalidasi bentrok dengan jadwal dosen.</p>

            <form className="mt-5 space-y-4" onSubmit={(event) => event.preventDefault()}>
              <Input label="Tanggal Bimbingan" type="date" defaultValue="2026-12-10" required />
              <Input label="Waktu Mulai" type="time" defaultValue="10:00" required />
              <Textarea
                label="Topik / Agenda"
                rows={3}
                required
                placeholder="Pembahasan rancangan metode penelitian..."
              />
              <Input label="Lokasi atau Tautan" hint="Opsional" placeholder="Ruang dosen atau URL pertemuan" />

              <div className="p-3 bg-emerald-50 text-emerald-800 rounded-xl text-xs flex items-start gap-2 border border-emerald-100">
                <Calendar size={16} className="shrink-0 mt-0.5" />
                <p>Slot yang diajukan akan diperiksa terhadap jadwal pembimbing sebelum disimpan.</p>
              </div>

              <Button type="submit" className="w-full" disabled>
                <Send size={16} /> Kirim Pengajuan
              </Button>
            </form>
          </Card>
        </div>
      </div>
    </div>
  );
}
