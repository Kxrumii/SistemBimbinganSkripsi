import { useEffect, useState, type ReactNode } from 'react';
import { errorMessage } from '../../lib/errors';
import { Alert } from './Alert';
import { Button } from './Button';
import { Dialog } from './Dialog';
import { Textarea } from './FormField';

export interface ConfirmReasonOptions {
  label: string;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  minLength?: number;
  maxLength?: number;
}

export interface ConfirmDialogProps {
  open: boolean;
  title: string;
  message?: ReactNode;
  confirmLabel: string;
  cancelLabel?: string;
  tone?: 'danger' | 'primary';
  /** Kolom alasan (mis. alasan penolakan/penghentian). */
  reason?: ConfirmReasonOptions;
  /** Dijalankan saat dikonfirmasi; error yang dilempar ditampilkan di dialog. */
  onConfirm: (reason: string) => Promise<void> | void;
  onClose: () => void;
}

/** Konfirmasi aksi penting/destruktif. Menggantikan `window.confirm`. */
export function ConfirmDialog({
  open,
  title,
  message,
  confirmLabel,
  cancelLabel = 'Batal',
  tone = 'danger',
  reason,
  onConfirm,
  onClose,
}: ConfirmDialogProps) {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setText('');
      setError(null);
      setBusy(false);
    }
  }, [open]);

  const trimmed = text.trim();
  const minLength = reason?.minLength ?? (reason?.required ? 1 : 0);
  // Alasan wajib: minimal `minLength`. Alasan opsional: boleh kosong, tetapi bila diisi minimal `minLength`.
  const reasonInvalid =
    Boolean(reason) &&
    (reason?.required ? trimmed.length < Math.max(1, minLength) : trimmed.length > 0 && trimmed.length < minLength);

  const confirm = async () => {
    if (reasonInvalid) {
      setError(
        reason?.required && trimmed.length === 0
          ? `${reason.label} wajib diisi.`
          : `${reason?.label} minimal ${minLength} karakter.`,
      );
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await onConfirm(trimmed);
      onClose();
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={open}
      role="alertdialog"
      title={title}
      description={message}
      onClose={onClose}
      busy={busy}
      footer={
        <>
          <Button variant="outline" onClick={onClose} disabled={busy} data-autofocus={reason ? undefined : true}>
            {cancelLabel}
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={() => void confirm()} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {(reason || error) && (
        <div className="space-y-3">
          {reason && (
            <Textarea
              label={reason.label}
              required={reason.required}
              placeholder={reason.placeholder}
              hint={reason.hint}
              maxLength={reason.maxLength}
              rows={3}
              value={text}
              onChange={(event) => setText(event.target.value)}
              data-autofocus
            />
          )}
          {error && <Alert tone="danger">{error}</Alert>}
        </div>
      )}
    </Dialog>
  );
}
