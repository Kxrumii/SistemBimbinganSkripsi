import { Hourglass } from 'lucide-react';
import { formatDate } from '../../lib/format';
import { INACTIVITY_DAYS } from '../../lib/labels';

export interface InactivityNoticeProps {
  lastActivityAt: string;
  /** Kalimat tindak lanjut sesuai peran pembaca. */
  hint: string;
}

/**
 * Penanda skripsi tanpa aktivitas lebih dari 30 hari (CLR-009, juknis C.6.b).
 * Hanya indikator: sistem tidak menegur atau memblokir apa pun.
 */
export function InactivityNotice({ lastActivityAt, hint }: InactivityNoticeProps) {
  return (
    <section
      role="status"
      className="flex items-start gap-3 p-5 rounded-2xl bg-amber-50 border border-amber-100 text-sm text-amber-800"
    >
      <Hourglass size={18} className="shrink-0 mt-0.5" />
      <div>
        <p className="font-semibold">Tidak ada aktivitas lebih dari {INACTIVITY_DAYS} hari</p>
        <p className="mt-1">Aktivitas terakhir: {formatDate(lastActivityAt)}. {hint}</p>
      </div>
    </section>
  );
}
