import type { GuidanceStatus } from './guidance.state.js';

export const GUIDANCE_SLOT_DURATION_MINUTES = 60;

export type GuidanceScheduleSlot = {
  id: string;
  lecturerId: string;
  scheduledAt: Date;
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

export function hasScheduleOverlap(
  candidate: GuidanceScheduleSlot,
  existingSchedules: readonly GuidanceScheduleSlot[],
): boolean {
  const candidateStart = getValidTimestamp(
    candidate.scheduledAt,
  );

  if (candidate.status !== 'CONFIRMED') {
    return false;
  }

  const slotDuration =
    GUIDANCE_SLOT_DURATION_MINUTES * 60 * 1000;

  const candidateEnd = candidateStart + slotDuration;

  return existingSchedules.some((schedule) => {
    if (
      schedule.id === candidate.id ||
      schedule.lecturerId !== candidate.lecturerId ||
      schedule.status !== 'CONFIRMED'
    ) {
      return false;
    }

    const existingStart = getValidTimestamp(
      schedule.scheduledAt,
    );

    const existingEnd = existingStart + slotDuration;

    return (
      candidateStart < existingEnd &&
      candidateEnd > existingStart
    );
  });
}