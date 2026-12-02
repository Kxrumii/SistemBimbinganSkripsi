import { AppError } from '../../utils/appError.js';
import type { GuidanceStatus } from './guidance.state.js';

export type GuidanceRescheduleState = {
  status: GuidanceStatus;
  scheduledAt: Date;
  proposedAt: Date | null;
};

export type GuidanceRescheduleDecision = 'ACCEPTED' | 'REJECTED';

export type GuidanceRescheduleResult = GuidanceRescheduleState & {
  originalStatus: 'PENDING' | 'CONFIRMED';
};

function invalidTransition(message: string): never {
  throw new AppError(409, 'INVALID_GUIDANCE_TRANSITION', message);
}

function validDate(value: Date): boolean {
  return (
    value instanceof Date &&
    Number.isFinite(value.getTime())
  );
}

export function proposeGuidanceReschedule(
  current: GuidanceRescheduleState,
  proposedAt: Date,
): GuidanceRescheduleResult {
  if (current.status !== 'PENDING' && current.status !== 'CONFIRMED') {
    invalidTransition('Reschedule hanya dapat diajukan untuk jadwal PENDING atau CONFIRMED');
  }

  if (!validDate(current.scheduledAt) || !validDate(proposedAt)) {
    throw new AppError(400, 'INVALID_GUIDANCE_INPUT', 'Tanggal jadwal tidak valid');
  }

  if (current.scheduledAt.getTime() === proposedAt.getTime()) {
    throw new AppError(400, 'INVALID_GUIDANCE_INPUT', 'Waktu usulan harus berbeda dari jadwal saat ini');
  }

  return {
    status: 'RESCHEDULE_PROPOSED',
    scheduledAt: current.scheduledAt,
    proposedAt,
    originalStatus: current.status,
  };
}

export function resolveGuidanceReschedule(
  current: GuidanceRescheduleState,
  originalStatus: 'PENDING' | 'CONFIRMED',
  decision: GuidanceRescheduleDecision,
): GuidanceRescheduleState {
  if (current.status !== 'RESCHEDULE_PROPOSED') {
    invalidTransition('Tidak ada usulan reschedule yang menunggu keputusan');
  }

  if (
    !validDate(current.scheduledAt) ||
    current.proposedAt === null ||
    !validDate(current.proposedAt)
  ) {
    throw new AppError(409, 'INVALID_RESCHEDULE_STATE', 'Data usulan reschedule tidak valid');
  }

  if (decision === 'ACCEPTED') {
    return {
      status: 'CONFIRMED',
      scheduledAt: current.proposedAt,
      proposedAt: null,
    };
  }

  return {
    status: originalStatus,
    scheduledAt: current.scheduledAt,
    proposedAt: null,
  };
}