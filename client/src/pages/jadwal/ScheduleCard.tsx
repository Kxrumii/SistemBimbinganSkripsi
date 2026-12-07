import { useState, type ReactNode } from 'react';
import { Calendar, ExternalLink, MapPin, User } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { Input, Textarea } from '../../components/ui/FormField';
import { StatusBadge } from '../../components/ui/StatusBadge';
import { formatDateTime } from '../../lib/format';
import type { GuidanceScheduleListItem } from '../../lib/guidanceApi';
import {
  ACTION_CONFIG,
  nowWibInputValue,
  REASON_MAX,
  REASON_MIN,
  SCHEDULE_STATUS_TONE,
  scheduleStatusLabel,
  wibInputToIso,
  type ActionKind,
  type ActionValues,
} from './scheduleShared';

interface ScheduleActionPanelProps {
  kind: ActionKind;
  onSubmit: (values: ActionValues) => Promise<void>;
  onClose: () => void;
}

/** Form aksi inline di dalam kartu jadwal (menggantikan `window.prompt`). */
export function ScheduleActionPanel({ kind, onSubmit, onClose }: ScheduleActionPanelProps) {
  const config = ACTION_CONFIG[kind];
  const [reason, setReason] = useState('');
  const [dateTime, setDateTime] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const trimmed = reason.trim();
  const reasonValid =
    !config.reason ||
    (config.reason === 'optional' && trimmed.length === 0) ||
    (trimmed.length >= REASON_MIN && trimmed.length <= REASON_MAX);
  const dateValid = !config.dateTime || dateTime.length > 0;

  const submit = async () => {
    if (!reasonValid || !dateValid || submitting) return;
    if (config.dateTime && new Date(wibInputToIso(dateTime)).getTime() <= Date.now()) {
      setError('Waktu usulan harus di masa depan.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      await onSubmit({
        ...(trimmed ? { reason: trimmed } : {}),
        ...(config.dateTime ? { proposedTime: wibInputToIso(dateTime) } : {}),
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Aksi gagal diproses.');
      setSubmitting(false);
    }
  };

  return (
    <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 flex flex-col gap-4">
      <div>
        <p className="text-sm font-semibold text-slate-900">{config.title}</p>
        <p className="text-xs text-slate-500 mt-1">{config.description}</p>
      </div>
      {config.dateTime && (
        <Input
          label="Waktu usulan (WIB)"
          type="datetime-local"
          required
          min={nowWibInputValue()}
          value={dateTime}
          onChange={(event) => setDateTime(event.target.value)}
        />
      )}
      {config.reason && (
        <Textarea
          label={config.reasonLabel ?? 'Alasan'}
          required={config.reason === 'required'}
          rows={3}
          value={reason}
          maxLength={REASON_MAX}
          onChange={(event) => setReason(event.target.value)}
          hint={`${trimmed.length}/${REASON_MAX} karakter${config.reason === 'required' ? `, minimal ${REASON_MIN}` : `, opsional (minimal ${REASON_MIN} bila diisi)`}.`}
        />
      )}
      {error && (
        <p role="alert" className="text-xs text-rose-600 bg-rose-50 border border-rose-100 rounded-xl p-3 wrap-anywhere">
          {error}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-3">
        <Button variant="outline" size="sm" onClick={onClose} disabled={submitting}>
          Kembali
        </Button>
        <Button
          variant={config.danger ? 'danger' : 'primary'}
          size="sm"
          onClick={() => void submit()}
          disabled={!reasonValid || !dateValid || submitting}
        >
          {submitting ? 'Memproses...' : config.submitLabel}
        </Button>
      </div>
    </div>
  );
}

interface ScheduleCardProps {
  schedule: GuidanceScheduleListItem;
  /** Nama pihak lain: mahasiswa (untuk dosen) atau pembimbing (untuk mahasiswa). */
  counterpart: string;
  /** Teks pengusul reschedule, mis. "oleh Anda" atau "oleh dosen". */
  proposerText?: string;
  /** Elemen aksi; nilai `false` (aksi tidak berlaku) diabaikan. */
  actions: ReactNode[];
  panel?: ReactNode;
}

export function ScheduleCard({ schedule, counterpart, proposerText, actions, panel }: ScheduleCardProps) {
  const isOnline = schedule.locationOrLink?.startsWith('http');
  const visibleActions = actions.filter(Boolean);

  return (
    <Card className="relative overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-50 border border-slate-200 text-slate-700 text-xs font-bold">
          <Calendar size={14} className="text-primary" />
          {formatDateTime(schedule.scheduledAt)} WIB
        </div>
        <StatusBadge label={scheduleStatusLabel(schedule)} tone={SCHEDULE_STATUS_TONE[schedule.status]} />
      </div>

      {schedule.status === 'RESCHEDULE_PROPOSED' && schedule.proposedAt && (
        <div className="mt-4 rounded-xl border border-sky-100 bg-sky-50 px-4 py-3 text-sm text-sky-900">
          <p className="font-semibold">
            Usulan waktu baru: {formatDateTime(schedule.proposedAt)} WIB
          </p>
          {proposerText && <p className="text-xs text-sky-800 mt-0.5">Diusulkan {proposerText}.</p>}
        </div>
      )}

      <div className="mt-5">
        <h3 className="text-lg font-bold text-slate-900 leading-snug wrap-anywhere">{schedule.topic}</h3>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2 mt-3 text-sm text-slate-500">
          <span className="flex items-center gap-1.5 font-medium text-slate-700 min-w-0">
            <User size={16} className="text-slate-400 shrink-0" />
            <span className="wrap-anywhere">{counterpart}</span>
          </span>
          <span className="flex items-center gap-1.5 min-w-0">
            {isOnline ? (
              <ExternalLink size={16} className="text-slate-400 shrink-0" />
            ) : (
              <MapPin size={16} className="text-slate-400 shrink-0" />
            )}
            {/* Ditampilkan sebagai teks, bukan tautan (SEC-07). */}
            <span className="wrap-anywhere">{schedule.locationOrLink ?? 'Lokasi menyusul'}</span>
          </span>
        </div>
      </div>

      {visibleActions.length > 0 && (
        <div className="mt-6 pt-4 border-t border-slate-100 flex flex-wrap items-center justify-end gap-3">
          {visibleActions}
        </div>
      )}
      {panel}
    </Card>
  );
}
