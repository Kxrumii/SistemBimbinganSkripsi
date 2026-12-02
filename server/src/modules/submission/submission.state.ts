export const SUBMISSION_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
] as const;

export type SubmissionStatus =
  (typeof SUBMISSION_STATUSES)[number];

export const SUBMISSION_DECISION_TYPES = [
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
] as const;

export type SubmissionDecisionType =
  (typeof SUBMISSION_DECISION_TYPES)[number];

const ACTIVE_SUBMISSION_STATUSES: readonly SubmissionStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
];

const TERMINAL_SUBMISSION_STATUSES: readonly SubmissionStatus[] = [
  'APPROVED',
  'REJECTED',
  'WITHDRAWN',
];

const ALLOWED_SUBMISSION_TRANSITIONS: Record<
  SubmissionStatus,
  readonly SubmissionStatus[]
> = {
  DRAFT: ['SUBMITTED', 'WITHDRAWN'],
  SUBMITTED: ['UNDER_REVIEW', 'WITHDRAWN'],
  UNDER_REVIEW: ['APPROVED', 'REJECTED', 'WITHDRAWN'],
  APPROVED: [],
  REJECTED: [],
  WITHDRAWN: [],
};

export function isActiveSubmissionStatus(
  status: SubmissionStatus,
): boolean {
  return ACTIVE_SUBMISSION_STATUSES.includes(status);
}

export function isTerminalSubmissionStatus(
  status: SubmissionStatus,
): boolean {
  return TERMINAL_SUBMISSION_STATUSES.includes(status);
}

export function canTransitionSubmissionStatus(
  from: SubmissionStatus,
  to: SubmissionStatus,
): boolean {
  return ALLOWED_SUBMISSION_TRANSITIONS[from].includes(to);
}

export function getSubmissionDecisionType(
  status: SubmissionStatus,
): SubmissionDecisionType | null {
  switch (status) {
    case 'APPROVED':
    case 'REJECTED':
    case 'WITHDRAWN':
      return status;

    default:
      return null;
  }
}