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

// Urutan ini dipakai StageTimeline. Tidak ada persentase.
export const PROGRESS_STEPS: { key: ProgressStep; label: string }[] = [
  { key: 'TITLE_SUBMITTED', label: 'Pengajuan Judul' },
  { key: 'TITLE_APPROVED', label: 'Judul Disetujui' },
  { key: 'SUPERVISOR_ASSIGNED', label: 'Pembimbing Ditetapkan' },
  { key: 'GUIDANCE_IN_PROGRESS', label: 'Bimbingan Berjalan' },
  { key: 'REVISION_IN_PROGRESS', label: 'Revisi Berjalan' },
  { key: 'COMPLETED', label: 'Selesai' },
];

/**
 * Opsi filter tahap untuk GET /theses. Hanya nilai enum ThesisStage —
 * `TITLE_SUBMITTED` bukan nilai `currentStage` sehingga tidak ikut difilter.
 */
export const THESIS_STAGE_FILTER_OPTIONS: { key: ThesisStage; label: string }[] = PROGRESS_STEPS.filter(
  (step): step is { key: ThesisStage; label: string } => step.key !== 'TITLE_SUBMITTED',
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
