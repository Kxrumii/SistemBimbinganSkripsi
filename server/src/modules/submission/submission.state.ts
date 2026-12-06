import type { TitleSubmissionStatus } from '../../generated/prisma/enums.js';

/** Status aktif (ADR-006): dibatasi satu per mahasiswa oleh `TitleSubmission_one_active_per_student`. */
export const ACTIVE_SUBMISSION_STATUSES = ['DRAFT', 'SUBMITTED', 'UNDER_REVIEW'] as const satisfies readonly TitleSubmissionStatus[];

/**
 * Transisi sah `TitleSubmission` (CLR-005, diperketat CLR-012).
 * Keputusan admin hanya dari `UNDER_REVIEW`. `APPROVED`, `REJECTED`, dan `WITHDRAWN` terminal.
 */
const ALLOWED_TRANSITIONS: Record<TitleSubmissionStatus, readonly TitleSubmissionStatus[]> = {
  DRAFT: ['SUBMITTED', 'WITHDRAWN'],
  SUBMITTED: ['UNDER_REVIEW', 'WITHDRAWN'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'WITHDRAWN'],
  APPROVED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export function isActiveSubmissionStatus(status: TitleSubmissionStatus): boolean {
  return (ACTIVE_SUBMISSION_STATUSES as readonly TitleSubmissionStatus[]).includes(status);
}

export function canTransitionSubmissionStatus(from: TitleSubmissionStatus, to: TitleSubmissionStatus): boolean {
  return ALLOWED_TRANSITIONS[from].includes(to);
}
