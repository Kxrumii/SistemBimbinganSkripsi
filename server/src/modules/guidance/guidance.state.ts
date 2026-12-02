export const GUIDANCE_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'REJECTED',
  'RESCHEDULE_PROPOSED',
  'CANCELLED',
  'COMPLETED',
] as const;

export type GuidanceStatus = (typeof GUIDANCE_STATUSES)[number];

export type GuidanceTransitionContext = {
  originalStatus?: 'PENDING' | 'CONFIRMED';
  rescheduleDecision?: 'ACCEPTED' | 'REJECTED';
};

const ALLOWED_TRANSITIONS: Record<
  GuidanceStatus,
  readonly GuidanceStatus[]
> = {
  PENDING: [
    'CONFIRMED',
    'REJECTED',
    'RESCHEDULE_PROPOSED',
    'CANCELLED',
  ],
  CONFIRMED: [
    'RESCHEDULE_PROPOSED',
    'CANCELLED',
    'COMPLETED',
  ],
  REJECTED: [],
  RESCHEDULE_PROPOSED: [],
  CANCELLED: [],
  COMPLETED: [],
};

export function canTransitionGuidanceStatus(
  from: GuidanceStatus,
  to: GuidanceStatus,
  context?: GuidanceTransitionContext,
): boolean {
  if (from === 'RESCHEDULE_PROPOSED') {
    if (context?.rescheduleDecision === 'ACCEPTED') {
      return (
        (context.originalStatus === 'PENDING' ||
          context.originalStatus === 'CONFIRMED') &&
        to === 'CONFIRMED'
      );
    }

    if (context?.rescheduleDecision === 'REJECTED') {
      return to === context.originalStatus;
    }

    return false;
  }

  return ALLOWED_TRANSITIONS[from].includes(to);
}

export function hasValidCancellationReason(
  reason: string,
): boolean {
  return reason.trim().length > 0;
}