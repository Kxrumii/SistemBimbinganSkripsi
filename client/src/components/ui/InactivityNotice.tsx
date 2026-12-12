import { Hourglass } from 'lucide-react';
import { formatDate } from '../../lib/format';
import { INACTIVITY_DAYS } from '../../lib/labels';
import { Alert } from './Alert';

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
    <Alert tone="warning" icon={Hourglass} title={`Tidak ada aktivitas lebih dari ${INACTIVITY_DAYS} hari`}>
      Aktivitas terakhir: {formatDate(lastActivityAt)}. {hint}
    </Alert>
  );
}
