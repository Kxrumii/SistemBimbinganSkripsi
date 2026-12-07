import { Ban } from 'lucide-react';
import { formatDate } from '../../lib/format';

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
  return (
    <section
      role="status"
      className="flex items-start gap-3 p-5 rounded-2xl bg-rose-50 border border-rose-100 text-sm text-rose-800"
    >
      <Ban size={18} className="shrink-0 mt-0.5" />
      <div>
        <p className="font-semibold">Skripsi ini dihentikan oleh program studi</p>
        {reason && <p className="mt-1 whitespace-pre-line">Alasan: {reason}</p>}
        {(changedAt || actorName) && (
          <p className="mt-1 text-xs text-rose-700/80">
            {changedAt ? formatDate(changedAt) : ''}
            {changedAt && actorName ? ' · ' : ''}
            {actorName ?? ''}
          </p>
        )}
        <p className="mt-2 text-xs text-rose-700/80">
          Data bersifat baca-saja. Ganti judul dilakukan dengan mengajukan judul baru setelah penghentian.
        </p>
      </div>
    </section>
  );
}
