export type UserRole = 'ADMIN' | 'DOSEN' | 'MAHASISWA';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  /** NIM (mahasiswa) atau NIP (dosen), CLR-015. Admin: `null`. */
  identityNumber: string | null;
}

export type TitleSubmissionStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'APPROVED'
  | 'REJECTED'
  | 'WITHDRAWN';

export type ThesisStage =
  | 'TITLE_APPROVED'
  | 'SUPERVISOR_ASSIGNED'
  | 'GUIDANCE_IN_PROGRESS'
  | 'REVISION_IN_PROGRESS'
  | 'COMPLETED';

export type ProgressStep = 'TITLE_SUBMITTED' | ThesisStage;

export type GuidanceScheduleStatus =
  | 'PENDING'
  | 'RESCHEDULE_PROPOSED'
  | 'CONFIRMED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'COMPLETED';