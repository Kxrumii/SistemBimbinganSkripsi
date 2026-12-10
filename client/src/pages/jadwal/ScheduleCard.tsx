import type { ReactNode } from 'react';
import { Calendar, CalendarClock, ExternalLink, MapPin, User } from 'lucide-react';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../lib/format';
import type { GuidanceScheduleListItem } from '../../lib/guidanceApi';
import { cn } from '../../lib/utils';
import { SCHEDULE_STATUS_TONE, scheduleStatusLabel } from './scheduleShared';

interface ScheduleCardProps {
  schedule: GuidanceScheduleListItem;
  /** Nama pihak lain: mahasiswa (untuk dosen) atau pembimbing (untuk mahasiswa). */
  counterpart: string;
  /** Teks pengusul reschedule, mis. "oleh Anda" atau "oleh dosen". */
  proposerText?: string;
  /** Elemen aksi; nilai `false` (aksi tidak berlaku) diabaikan. */
  actions: ReactNode[];
  /** Tandai kartu yang menunggu tindakan pengguna. */
  highlight?: boolean;
}

/** Satu jadwal bimbingan: waktu, status, topik, pihak lain, lokasi, dan aksi. */
export function ScheduleCard({ schedule, counterpart, proposerText, actions, highlight = false }: ScheduleCardProps) {
  const isOnline = schedule.locationOrLink?.startsWith('http');
  const visibleActions = actions.filter(Boolean);

  return (
    <article
      className={cn(
        'rounded-2xl border bg-white p-4 shadow-card sm:p-5',
        highlight ? 'border-amber-200 ring-1 ring-amber-100' : 'border-slate-200',
      )}
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-2 text-sm font-semibold text-slate-800">
          <Calendar size={16} className="text-primary" aria-hidden="true" />
          {formatDateTime(schedule.scheduledAt)} WIB
        </span>
        <StatusBadge label={scheduleStatusLabel(schedule)} tone={SCHEDULE_STATUS_TONE[schedule.status]} />
      </div>

      <h2 className="mt-3 text-base font-bold leading-snug text-slate-900 wrap-break-word">{schedule.topic}</h2>

      <dl className="mt-2 flex flex-col gap-1.5 text-sm text-slate-600 sm:flex-row sm:flex-wrap sm:gap-x-5">
        <div className="flex min-w-0 items-center gap-1.5">
          <dt className="sr-only">Dengan</dt>
          <User size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
          <dd className="wrap-break-word">{counterpart}</dd>
        </div>
        <div className="flex min-w-0 items-center gap-1.5">
          <dt className="sr-only">Lokasi</dt>
          {isOnline ? (
            <ExternalLink size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
          ) : (
            <MapPin size={15} className="shrink-0 text-slate-400" aria-hidden="true" />
          )}
          {/* Ditampilkan sebagai teks, bukan tautan (SEC-07). */}
          <dd className="min-w-0 wrap-anywhere">{schedule.locationOrLink ?? 'Lokasi menyusul'}</dd>
        </div>
      </dl>

      {schedule.status === 'RESCHEDULE_PROPOSED' && schedule.proposedAt && (
        <div className="mt-3 flex items-start gap-2 rounded-xl border border-sky-100 bg-sky-50 px-3 py-2.5 text-sm text-sky-900">
          <CalendarClock size={16} className="mt-0.5 shrink-0 text-sky-600" aria-hidden="true" />
          <p>
            <span className="font-semibold">Usulan waktu baru: {formatDateTime(schedule.proposedAt)} WIB</span>
            {proposerText && <span className="text-sky-800"> · diusulkan {proposerText}</span>}
          </p>
        </div>
      )}

      {visibleActions.length > 0 && (
        <div className="mt-4 flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3 [&>button]:flex-1 sm:[&>button]:flex-none">
          {visibleActions}
        </div>
      )}
    </article>
  );
}
