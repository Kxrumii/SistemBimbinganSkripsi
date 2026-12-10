import type {
  GuidanceScheduleStatus,
  ProgressStep,
  ThesisStage,
  TitleSubmissionStatus,
  UserRole,
} from '../types';

export const ROLE_LABEL: Record<UserRole, string> = {
  ADMIN: 'Administrator',
  DOSEN: 'Dosen Pembimbing',
  MAHASISWA: 'Mahasiswa',
};

/** Label singkat role untuk tabel pengguna (dosen di sini belum tentu pembimbing). */
export const ACCOUNT_ROLE_LABEL: Record<UserRole, string> = {
  ADMIN: 'Admin',
  DOSEN: 'Dosen',
  MAHASISWA: 'Mahasiswa',
};

// Urutan ini dipakai StageTimeline. Tidak ada persentase. `hint` menjelaskan pemicu
// tiap tahap (CLR-002): tahap adalah penanda yang hanya maju, bukan fase yang bergantian.
export const PROGRESS_STEPS: { key: ProgressStep; label: string; hint: string }[] = [
  { key: 'TITLE_SUBMITTED', label: 'Pengajuan Judul', hint: 'Mahasiswa mengirim judul' },
  { key: 'TITLE_APPROVED', label: 'Judul Disetujui', hint: 'Admin menyetujui judul' },
  { key: 'SUPERVISOR_ASSIGNED', label: 'Pembimbing Ditetapkan', hint: 'Admin menetapkan pembimbing' },
  { key: 'GUIDANCE_IN_PROGRESS', label: 'Bimbingan Berjalan', hint: 'Sejak sesi bimbingan pertama selesai' },
  { key: 'REVISION_IN_PROGRESS', label: 'Revisi Berjalan', hint: 'Sejak berkas revisi pertama diunggah; bimbingan tetap berlanjut' },
  { key: 'COMPLETED', label: 'Selesai', hint: 'Ditandai selesai oleh pembimbing' },
];

/** Label tahap skripsi; kode yang tidak dikenal ditampilkan apa adanya. */
export function stageLabel(stage: string): string {
  return PROGRESS_STEPS.find((step) => step.key === stage)?.label ?? stage;
}

/**
 * Opsi filter tahap untuk GET /theses. Hanya nilai enum ThesisStage —
 * `TITLE_SUBMITTED` bukan nilai `currentStage` sehingga tidak ikut difilter.
 */
export const THESIS_STAGE_FILTER_OPTIONS: { key: ThesisStage; label: string }[] = PROGRESS_STEPS.filter(
  (step): step is { key: ThesisStage; label: string; hint: string } => step.key !== 'TITLE_SUBMITTED',
);

export const SUBMISSION_STATUS_LABEL: Record<TitleSubmissionStatus, string> = {
  DRAFT: 'Draf',
  SUBMITTED: 'Diajukan',
  UNDER_REVIEW: 'Sedang Ditinjau',
  APPROVED: 'Disetujui',
  REJECTED: 'Ditolak',
  WITHDRAWN: 'Ditarik',
};

export const SCHEDULE_STATUS_LABEL: Record<GuidanceScheduleStatus, string> = {
  PENDING: 'Menunggu Konfirmasi',
  RESCHEDULE_PROPOSED: 'Usulan Ganti Waktu',
  CONFIRMED: 'Terkonfirmasi',
  REJECTED: 'Ditolak',
  CANCELLED: 'Dibatalkan',
  COMPLETED: 'Selesai',
};

/** Status skripsi (`Thesis.status`). `CANCELLED` = dihentikan prodi (DCR-001). */
export const THESIS_STATUS_LABEL: Record<'ACTIVE' | 'COMPLETED' | 'CANCELLED', string> = {
  ACTIVE: 'Aktif',
  COMPLETED: 'Selesai',
  CANCELLED: 'Dihentikan',
};

/** CLR-009 (juknis D.4): bimbingan minimal 8 kali. Sama dengan `MIN_GUIDANCE_SESSIONS` di server. */
export const MIN_GUIDANCE_SESSIONS = 8;
/** CLR-009 (juknis C.6.b): batas hari tanpa aktivitas. Penanda dihitung server (`isInactive`). */
export const INACTIVITY_DAYS = 30;

/** Label penghitung sesi, mis. "3/8 sesi". */
export function guidanceSessionLabel(completed: number): string {
  return `${completed}/${MIN_GUIDANCE_SESSIONS} sesi`;
}

/** Peristiwa yang mengubah tahap skripsi (`thesis_stage_history.source_event`). */
const SOURCE_EVENT_LABEL: Record<string, string> = {
  TITLE_SUBMITTED: 'Judul diajukan',
  TITLE_APPROVED: 'Judul disetujui admin prodi',
  SUPERVISOR_ASSIGNED: 'Dosen pembimbing ditetapkan',
  FIRST_GUIDANCE_COMPLETED: 'Sesi bimbingan pertama selesai',
  FIRST_REVISION_UPLOADED: 'Berkas revisi pertama diunggah',
  THESIS_COMPLETED: 'Skripsi dinyatakan selesai',
  THESIS_CANCELLED: 'Skripsi dihentikan',
  MANUAL_PERCENTAGE_UPDATE: 'Pembaruan tahap oleh admin',
};

export function sourceEventLabel(event: string): string {
  return SOURCE_EVENT_LABEL[event] ?? 'Perubahan tahap';
}
