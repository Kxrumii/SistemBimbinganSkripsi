import type { StatusTone } from '../../components/ui/StatusBadge';
import { SUBMISSION_STATUS_LABEL } from '../../lib/labels';
import type { TitleSubmissionStatus } from '../../types';

export const SUBMISSION_STATUS_TONE: Record<TitleSubmissionStatus, StatusTone> = {
  DRAFT: 'neutral',
  SUBMITTED: 'info',
  UNDER_REVIEW: 'warning',
  APPROVED: 'success',
  REJECTED: 'danger',
  WITHDRAWN: 'neutral',
};

export const SUBMISSION_STATUS_OPTIONS = [
  { value: 'all', label: 'Semua status' },
  ...(Object.keys(SUBMISSION_STATUS_LABEL) as TitleSubmissionStatus[]).map((status) => ({
    value: status,
    label: SUBMISSION_STATUS_LABEL[status],
  })),
];

export const TITLE_MIN = 10;
export const TITLE_MAX = 255;
export const ABSTRACT_MAX = 5000;
export const REVIEW_NOTE_MAX = 500;
export const SUBMISSION_PAGE_SIZE = 10;
