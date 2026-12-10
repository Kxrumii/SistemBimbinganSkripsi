import type { StatusTone } from '../../components/ui/StatusBadge';
import {
  fetchGuidanceScheduleDetail,
  fetchGuidanceSchedules,
  type GuidanceListResult,
  type GuidanceScheduleListItem,
} from '../../lib/guidanceApi';
import type { User } from '../../types';
import { SCHEDULE_STATUS_LABEL } from '../../lib/labels';
import type { GuidanceScheduleStatus } from '../../types';

export const SCHEDULE_PAGE_SIZE = 10;
export const REASON_MIN = 3;
export const REASON_MAX = 500;

export const SCHEDULE_STATUS_TONE: Record<GuidanceScheduleStatus, StatusTone> = {
  PENDING: 'warning',
  RESCHEDULE_PROPOSED: 'info',
  CONFIRMED: 'success',
  REJECTED: 'danger',
  CANCELLED: 'danger',
  COMPLETED: 'neutral',
};

export const SCHEDULE_STATUS_OPTIONS = [
  { value: 'all', label: 'Semua status' },
  ...(Object.keys(SCHEDULE_STATUS_LABEL) as GuidanceScheduleStatus[]).map((status) => ({
    value: status,
    label: SCHEDULE_STATUS_LABEL[status],
  })),
];

/** Label status dengan kondisi terlewat (CLR-008). */
export function scheduleStatusLabel(schedule: GuidanceScheduleListItem): string {
  if (schedule.isOverdue && (schedule.status === 'PENDING' || schedule.status === 'RESCHEDULE_PROPOSED')) {
    return 'Terlewat';
  }
  if (schedule.isOverdue && schedule.status === 'CONFIRMED') return 'Menunggu ditandai selesai';
  return SCHEDULE_STATUS_LABEL[schedule.status];
}

/** Nilai `datetime-local` (waktu WIB) → ISO 8601 dengan offset +07:00. */
export function wibInputToIso(value: string): string {
  return `${value}:00+07:00`;
}

/** Waktu sekarang dalam WIB sebagai nilai minimum `datetime-local`. */
export function nowWibInputValue(): string {
  const wib = new Date(Date.now() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 16);
}

export interface ScheduleListWithProposers extends GuidanceListResult {
  /** `actorId` pengusul reschedule terakhir, per jadwal `RESCHEDULE_PROPOSED`. */
  proposers: Record<string, string>;
}

/**
 * Melengkapi daftar dengan pengusul reschedule. Pengusul dibaca dari event
 * `RESCHEDULE_PROPOSED` terakhir pada detail jadwal (CLR-006).
 */
export async function withProposers(listPromise: Promise<GuidanceListResult>): Promise<ScheduleListWithProposers> {
  const list = await listPromise;
  const entries = await Promise.all(
    list.data
      .filter((schedule) => schedule.status === 'RESCHEDULE_PROPOSED')
      .map(async (schedule) => {
        const detail = await fetchGuidanceScheduleDetail(schedule.id);
        const proposal = [...detail.events].reverse().find((event) => event.eventType === 'RESCHEDULE_PROPOSED');
        return [schedule.id, proposal?.actorId ?? ''] as const;
      }),
  );
  return { ...list, proposers: Object.fromEntries(entries) };
}

export type ActionKind = 'confirm' | 'reject' | 'reschedule' | 'cancel' | 'complete' | 'accept' | 'decline';

export interface OpenAction {
  scheduleId: string;
  kind: ActionKind;
}

interface ActionConfig {
  title: string;
  description: string;
  submitLabel: string;
  danger?: boolean;
  reason?: 'required' | 'optional';
  reasonLabel?: string;
  dateTime?: boolean;
}

export const ACTION_CONFIG: Record<ActionKind, ActionConfig> = {
  confirm: {
    title: 'Konfirmasi jadwal',
    description: 'Slot 60 menit akan diperiksa terhadap jadwal terkonfirmasi lain.',
    submitLabel: 'Ya, Konfirmasi',
  },
  reject: {
    title: 'Tolak permintaan jadwal',
    description: 'Alasan bersifat opsional dan akan terlihat oleh mahasiswa.',
    submitLabel: 'Tolak Jadwal',
    danger: true,
    reason: 'optional',
    reasonLabel: 'Alasan penolakan',
  },
  reschedule: {
    title: 'Usulkan waktu lain',
    description: 'Waktu baru berlaku setelah disetujui pihak lain. Sampai saat itu waktu sekarang tetap dipakai.',
    submitLabel: 'Kirim Usulan',
    reason: 'optional',
    reasonLabel: 'Alasan perubahan',
    dateTime: true,
  },
  cancel: {
    title: 'Batalkan jadwal',
    description: 'Pembatalan bersifat final dan alasannya tercatat di riwayat jadwal.',
    submitLabel: 'Batalkan Jadwal',
    danger: true,
    reason: 'required',
    reasonLabel: 'Alasan pembatalan',
  },
  complete: {
    title: 'Tandai sesi selesai',
    description: 'Sesi yang selesai dihitung pada kartu bimbingan dan tidak dapat diubah lagi.',
    submitLabel: 'Ya, Tandai Selesai',
  },
  accept: {
    title: 'Terima usulan waktu',
    description: 'Jadwal akan dipindahkan ke waktu usulan dan berstatus terkonfirmasi.',
    submitLabel: 'Ya, Terima Usulan',
  },
  decline: {
    title: 'Tolak usulan waktu',
    description: 'Jadwal kembali ke status dan waktu sebelumnya.',
    submitLabel: 'Ya, Tolak Usulan',
    danger: true,
  },
};

export interface ActionValues {
  reason?: string;
  /** ISO 8601 dengan offset WIB. */
  proposedTime?: string;
}


export interface ActionableSchedules {
  items: GuidanceScheduleListItem[];
  proposers: Record<string, string>;
}

/**
 * Jadwal yang menunggu tindakan `user` (tab "Perlu tanggapan" dan badge menu):
 * - dosen: permintaan baru, usulan ganti waktu dari mahasiswa, dan sesi
 *   terkonfirmasi yang waktunya sudah lewat (perlu ditandai selesai);
 * - mahasiswa: usulan ganti waktu dari dosen.
 * Diambil per status (maks. 50, atau 100 untuk sesi terkonfirmasi yang sudah lewat) lalu diurutkan menurut waktu.
 */
export async function fetchActionableSchedules(user: User): Promise<ActionableSchedules> {
  const reschedules = await withProposers(fetchGuidanceSchedules({ status: 'RESCHEDULE_PROPOSED', pageSize: 50 }));
  const awaitingMe = reschedules.data.filter(
    (schedule) => !schedule.isOverdue && reschedules.proposers[schedule.id] && reschedules.proposers[schedule.id] !== user.id,
  );
  let items = awaitingMe;
  if (user.role === 'DOSEN') {
    const [pending, confirmed] = await Promise.all([
      fetchGuidanceSchedules({ status: 'PENDING', pageSize: 50 }),
      // Server mengurutkan terbaru lebih dulu; batasi ke waktu yang sudah lewat agar sesi
      // terlewat tidak tergeser oleh jadwal mendatang.
      fetchGuidanceSchedules({ status: 'CONFIRMED', to: new Date().toISOString(), pageSize: 100 }),
    ]);
    items = [
      ...pending.data.filter((schedule) => !schedule.isOverdue),
      ...awaitingMe,
      ...confirmed.data.filter((schedule) => schedule.isOverdue),
    ];
  }
  items.sort((a, b) => a.scheduledAt.localeCompare(b.scheduledAt));
  return { items, proposers: reschedules.proposers };
}
