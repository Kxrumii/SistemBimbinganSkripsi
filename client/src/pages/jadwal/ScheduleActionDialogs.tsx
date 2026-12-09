import { useState, type FormEvent } from 'react';
import { Alert } from '../../components/ui/Alert';
import { Button } from '../../components/ui/Button';
import { ConfirmDialog } from '../../components/ui/ConfirmDialog';
import { Input, Textarea } from '../../components/ui/FormField';
import { Sheet } from '../../components/ui/Sheet';
import { useRetained } from '../../hooks/useRetained';
import { errorMessage } from '../../lib/errors';
import { formatDateTime } from '../../lib/format';
import type { GuidanceScheduleListItem } from '../../lib/guidanceApi';
import {
  ACTION_CONFIG,
  nowWibInputValue,
  REASON_MAX,
  REASON_MIN,
  wibInputToIso,
  type ActionKind,
  type ActionValues,
} from './scheduleShared';

export interface PendingAction {
  schedule: GuidanceScheduleListItem;
  kind: ActionKind;
}

interface ScheduleActionDialogsProps {
  action: PendingAction | null;
  onClose: () => void;
  onRun: (action: PendingAction, values: ActionValues) => Promise<void>;
}

/**
 * Dialog untuk aksi jadwal. Usul waktu lain memakai panel form; aksi lain
 * memakai dialog konfirmasi (dengan alasan bila diperlukan).
 */
export function ScheduleActionDialogs({ action, onClose, onRun }: ScheduleActionDialogsProps) {
  const shown = useRetained(action);
  const config = shown ? ACTION_CONFIG[shown.kind] : null;
  const isReschedule = shown?.kind === 'reschedule';

  return (
    <>
      <ConfirmDialog
        open={action !== null && !isReschedule}
        title={config?.title ?? ''}
        message={
          shown && (
            <>
              <span className="block font-medium text-slate-800 wrap-break-word">
                {shown.schedule.topic} · {formatDateTime(shown.schedule.scheduledAt)} WIB
              </span>
              <span className="mt-1 block">{config?.description}</span>
            </>
          )
        }
        confirmLabel={config?.submitLabel ?? 'Lanjutkan'}
        tone={config?.danger ? 'danger' : 'primary'}
        reason={
          config?.reason
            ? {
                label: config.reasonLabel ?? 'Alasan',
                required: config.reason === 'required',
                minLength: REASON_MIN,
                maxLength: REASON_MAX,
                hint: config.reason === 'required' ? `Wajib · minimal ${REASON_MIN} karakter` : 'Opsional',
              }
            : undefined
        }
        onClose={onClose}
        onConfirm={async (reason) => {
          if (!shown) return;
          await onRun(shown, reason ? { reason } : {});
        }}
      />
      <RescheduleSheet
        open={action !== null && isReschedule}
        schedule={shown?.schedule ?? null}
        onClose={onClose}
        onSubmit={async (values) => {
          if (shown) await onRun(shown, values);
        }}
      />
    </>
  );
}

function RescheduleSheet({
  open,
  schedule,
  onClose,
  onSubmit,
}: {
  open: boolean;
  schedule: GuidanceScheduleListItem | null;
  onClose: () => void;
  onSubmit: (values: ActionValues) => Promise<void>;
}) {
  const [dateTime, setDateTime] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [lastOpen, setLastOpen] = useState(false);
  if (open !== lastOpen) {
    setLastOpen(open);
    if (open) {
      setDateTime('');
      setReason('');
      setError(null);
    }
  }

  const trimmed = reason.trim();
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!dateTime) {
      setError('Pilih waktu usulan.');
      return;
    }
    if (new Date(wibInputToIso(dateTime)).getTime() <= Date.now()) {
      setError('Waktu usulan harus di masa depan.');
      return;
    }
    if (trimmed && trimmed.length < REASON_MIN) {
      setError(`Alasan minimal ${REASON_MIN} karakter bila diisi.`);
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onSubmit({ proposedTime: wibInputToIso(dateTime), ...(trimmed ? { reason: trimmed } : {}) });
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={ACTION_CONFIG.reschedule.title}
      description={ACTION_CONFIG.reschedule.description}
      busy={busy}
      dirty={Boolean(dateTime || trimmed)}
      onSubmit={submit}
      footer={
        <>
          <Button variant="ghost" onClick={onClose} disabled={busy} className="mr-auto">
            Batal
          </Button>
          <Button type="submit" loading={busy}>
            {ACTION_CONFIG.reschedule.submitLabel}
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        {schedule && (
          <div className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm">
            <p className="font-semibold text-slate-800 wrap-break-word">{schedule.topic}</p>
            <p className="mt-0.5 text-slate-500">Waktu sekarang: {formatDateTime(schedule.scheduledAt)} WIB</p>
          </div>
        )}
        {error && <Alert tone="danger">{error}</Alert>}
        <Input
          label="Waktu usulan (WIB)"
          type="datetime-local"
          required
          min={nowWibInputValue()}
          value={dateTime}
          onChange={(event) => setDateTime(event.target.value)}
          data-autofocus
        />
        <Textarea
          label={ACTION_CONFIG.reschedule.reasonLabel ?? 'Alasan'}
          rows={3}
          maxLength={REASON_MAX}
          hint={`Opsional · ${trimmed.length}/${REASON_MAX}`}
          value={reason}
          onChange={(event) => setReason(event.target.value)}
        />
      </div>
    </Sheet>
  );
}
