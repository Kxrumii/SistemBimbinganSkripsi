import type { GuidanceStatus } from './guidance.state.js';

export const GUIDANCE_SLOT_DURATION_MINUTES = 60;

export type GuidanceScheduleSlot = {
  id: string;
  lecturerId: string;
  scheduledAt: Date;
  proposedAt?: Date | null;
  status: GuidanceStatus;
};

function getValidTimestamp(date: Date): number {
  if (
    !(date instanceof Date) ||
    !Number.isFinite(date.getTime())
  ) {
    throw new Error('Tanggal atau waktu jadwal tidak valid');
  }

  return date.getTime();
}

type GuidanceScheduleTime = Pick<
  GuidanceScheduleSlot,
  'scheduledAt' | 'proposedAt' | 'status'
>;

export function getEffectiveScheduleTime(
  schedule: GuidanceScheduleTime,
): Date {
  if (schedule.status === 'RESCHEDULE_PROPOSED') {
    if (schedule.proposedAt == null) {
      throw new Error(
        'Jadwal RESCHEDULE_PROPOSED harus memiliki proposedAt',
      );
    }

    return schedule.proposedAt;
  }

  return schedule.scheduledAt;
}

export function isGuidanceScheduleOverdue(
  schedule: GuidanceScheduleTime,
  now: Date = new Date(),
): boolean {
  const effectiveTime = getValidTimestamp(
    getEffectiveScheduleTime(schedule),
  );
  const currentTime = getValidTimestamp(now);

  return effectiveTime < currentTime;
}

export function hasScheduleOverlap(
  candidate: GuidanceScheduleSlot,
  existingSchedules: readonly GuidanceScheduleSlot[],
  now: Date = new Date(),
): boolean {
  const candidateStart = getValidTimestamp(
    getEffectiveScheduleTime(candidate),
  );
  const currentTime = getValidTimestamp(now);

  if (
    candidate.status !== 'CONFIRMED' ||
    candidateStart < currentTime
  ) {
    return false;
  }

  const slotDuration =
    GUIDANCE_SLOT_DURATION_MINUTES * 60 * 1000;

  const candidateEnd = candidateStart + slotDuration;

  return existingSchedules.some((schedule) => {
    if (
      schedule.id === candidate.id ||
      schedule.lecturerId !== candidate.lecturerId ||
      schedule.status !== 'CONFIRMED' ||
      isGuidanceScheduleOverdue(schedule, now)
    ) {
      return false;
    }

    const existingStart = getValidTimestamp(
      getEffectiveScheduleTime(schedule),
    );

    const existingEnd = existingStart + slotDuration;

    return (
      candidateStart < existingEnd &&
      candidateEnd > existingStart
    );
  });
}