import type { GuidanceStatus } from './guidance.state.js';

export const GUIDANCE_EVENT_TYPES = [
  'CREATED',
  'CONFIRMED',
  'REJECTED',
  'RESCHEDULE_PROPOSED',
  'RESCHEDULE_ACCEPTED',
  'RESCHEDULE_DECLINED',
  'CANCELLED',
  'COMPLETED',
] as const;

export type GuidanceEventType =
  (typeof GUIDANCE_EVENT_TYPES)[number];

export type GuidanceEventInput = {
  scheduleId: string;
  actorId: string;
  eventType: GuidanceEventType;
  previousStatus: GuidanceStatus | null;
  newStatus: GuidanceStatus | null;
  reason?: string;
  oldTime?: Date;
  proposedTime?: Date;
  createdAt?: Date;
};

export type GuidanceScheduleEvent = {
  scheduleId: string;
  actorId: string;
  eventType: GuidanceEventType;
  previousStatus: GuidanceStatus | null;
  newStatus: GuidanceStatus | null;
  reason: string | null;
  oldTime: Date | null;
  proposedTime: Date | null;
  createdAt: Date;
};

function isValidDate(value: Date): boolean {
  return (
    value instanceof Date &&
    Number.isFinite(value.getTime())
  );
}

function hasValidEventStatus(
  input: GuidanceEventInput,
): boolean {
  const { eventType, previousStatus, newStatus } = input;

  switch (eventType) {
    case 'CREATED':
      return previousStatus === null && newStatus === 'PENDING';

    case 'CONFIRMED':
      return previousStatus === 'PENDING' && newStatus === 'CONFIRMED';

    case 'REJECTED':
      return previousStatus === 'PENDING' && newStatus === 'REJECTED';

    case 'RESCHEDULE_PROPOSED':
      return (
        (previousStatus === 'PENDING' ||
          previousStatus === 'CONFIRMED') &&
        newStatus === 'RESCHEDULE_PROPOSED'
      );

    case 'RESCHEDULE_ACCEPTED':
      return (
        previousStatus === 'RESCHEDULE_PROPOSED' &&
        newStatus === 'CONFIRMED'
      );

    case 'RESCHEDULE_DECLINED':
      return (
        previousStatus === 'RESCHEDULE_PROPOSED' &&
        (newStatus === 'PENDING' || newStatus === 'CONFIRMED')
      );

    case 'CANCELLED':
      return (
        (previousStatus === 'PENDING' ||
          previousStatus === 'CONFIRMED') &&
        newStatus === 'CANCELLED'
      );

    case 'COMPLETED':
      return previousStatus === 'CONFIRMED' && newStatus === 'COMPLETED';
  }
}

export function createGuidanceEvent(
  input: GuidanceEventInput,
): GuidanceScheduleEvent {
  if (!input.scheduleId.trim()) {
    throw new Error('ID jadwal wajib diisi');
  }

  if (!input.actorId.trim()) {
    throw new Error('ID pelaku perubahan wajib diisi');
  }

  if (
    input.eventType === 'CANCELLED' &&
    !input.reason?.trim()
  ) {
    throw new Error('Alasan pembatalan wajib diisi');
  }

  if (!hasValidEventStatus(input)) {
    throw new Error('Jenis event tidak sesuai dengan perubahan status');
  }

  const createdAt = input.createdAt ?? new Date();

  if (!isValidDate(createdAt)) {
    throw new Error('Waktu event tidak valid');
  }

  for (const date of [input.oldTime, input.proposedTime]) {
    if (date !== undefined && !isValidDate(date)) {
      throw new Error('Tanggal atau waktu jadwal tidak valid');
    }
  }

  return {
    scheduleId: input.scheduleId,
    actorId: input.actorId,
    eventType: input.eventType,
    previousStatus: input.previousStatus,
    newStatus: input.newStatus,
    reason: input.reason?.trim() || null,
    oldTime: input.oldTime ?? null,
    proposedTime: input.proposedTime ?? null,
    createdAt,
  };
}