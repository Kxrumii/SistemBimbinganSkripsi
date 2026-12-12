import { Ban } from 'lucide-react';
import { formatDate } from '../../lib/format';
import { Alert } from './Alert';

export interface ThesisCancelledNoticeProps {
  reason: string | null;
  changedAt?: string;
  actorName?: string | null;
}

/**
 * Pemberitahuan skripsi yang dihentikan prodi (DCR-001). Skripsi bersifat
 * baca-saja; riwayat tetap ditampilkan di bawahnya.
 */
export function ThesisCancelledNotice({ reason, changedAt, actorName }: ThesisCancelledNoticeProps) {
  const meta = [changedAt ? formatDate(changedAt) : null, actorName ?? null].filter(Boolean).join(' · ');
  return (
    <Alert tone="danger" role="status" icon={Ban} title="Skripsi ini dihentikan oleh program studi">
      {reason && <p className="whitespace-pre-line">Alasan: {reason}</p>}
      {meta && <p className="mt-1 text-xs opacity-80">{meta}</p>}
      <p className="mt-2 text-xs opacity-80">
        Data hanya dapat dibaca. Untuk mengganti judul, ajukan judul baru.
      </p>
    </Alert>
  );
}
