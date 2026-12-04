import { AppError } from '../../utils/appError.js';
import {
  createGuidanceEvent,
  type GuidanceEventInput,
} from './guidance.event.js';
import {
  proposeGuidanceReschedule,
  resolveGuidanceReschedule,
} from './guidance.reschedule.js';
import {
  hasScheduleOverlap,
  type GuidanceScheduleSlot,
} from './guidance.schedule.js';
import {
  validateGuidanceReason,
  validateGuidanceRescheduleInput,
  validateGuidanceScheduleInput,
} from './guidance.validation.js';
import {
  canTransitionGuidanceStatus,
  type GuidanceStatus,
} from './guidance.state.js';

export type GuidanceActor = {
  id: string;
  role: 'MAHASISWA' | 'DOSEN' | 'ADMIN';
};

export type GuidanceScheduleRecord = {
  id: string;
  thesisId: string;
  createdById: string;
  topic: string;
  scheduledAt: Date;
  proposedAt: Date | null;
  locationOrLink: string | null;
  status: GuidanceStatus;
};

export type GuidanceScheduleListQuery = {
  actor: GuidanceActor;
  thesisId?: string;
  status?: GuidanceStatus;
  from?: Date;
  to?: Date;
  q?: string;
};

export type GuidanceScheduleListRecord =
  GuidanceScheduleRecord & {
    student: {
      id: string;
      name: string;
    };
  };

export type GuidanceScheduleDetailRecord =
  GuidanceScheduleListRecord & {
    events: Array<{
      id: string;
      actorId: string;
      actorName: string;
      eventType: string;
      previousStatus: string | null;
      newStatus: string | null;
      reason: string | null;
      oldTime: Date | null;
      proposedTime: Date | null;
      createdAt: Date;
    }>;
  };

export type GuidanceSchedulePatch = Partial<
  Pick<
    GuidanceScheduleRecord,
    'scheduledAt' | 'proposedAt' | 'status'
  >
>;

export type GuidanceRepository = {
  transaction<T>(
    work: (tx: GuidanceRepository) => Promise<T>,
  ): Promise<T>;

  findScheduleById(
    scheduleId: string,
  ): Promise<GuidanceScheduleRecord | null>;

  createSchedule(input: {
    thesisId: string;
    createdById: string;
    topic: string;
    scheduledAt: Date;
    locationOrLink: string | null;
    status: 'PENDING';
  }): Promise<GuidanceScheduleRecord>;

  updateSchedule(
    scheduleId: string,
    patch: GuidanceSchedulePatch,
  ): Promise<GuidanceScheduleRecord>;

  createEvent(
    event: ReturnType<typeof createGuidanceEvent>,
  ): Promise<unknown>;

  isStudentOwner(
    thesisId: string,
    studentId: string,
  ): Promise<boolean>;

  isThesisActive(
    thesisId: string,
  ): Promise<boolean>;

  isActiveSupervisor(
    thesisId: string,
    lecturerId: string,
  ): Promise<boolean>;

  getActiveSupervisorId(
    thesisId: string,
  ): Promise<string | null>;

  findConfirmedSchedulesByLecturer(
    lecturerId: string,
    excludeScheduleId?: string,
  ): Promise<GuidanceScheduleSlot[]>;

  findLatestRescheduleProposalEvent(
    scheduleId: string,
  ): Promise<{
    actorId: string;
    previousStatus: GuidanceStatus | null;
  } | null>;

  listSchedules(
    query: GuidanceScheduleListQuery,
  ): Promise<GuidanceScheduleListRecord[]>;

  findScheduleDetail(
    scheduleId: string,
    actor: GuidanceActor,
  ): Promise<GuidanceScheduleDetailRecord | null>;

  advanceThesisToGuidanceStageIfNeeded(
    thesisId: string,
    actorId: string,
  ): Promise<boolean>;
};

function fail(
  statusCode: number,
  code: string,
  message: string,
): never {
  throw new AppError(statusCode, code, message);
}

function requireRole(
  actor: GuidanceActor,
  role: GuidanceActor['role'],
): void {
  if (actor.role !== role) {
    fail(403, 'FORBIDDEN', 'Kamu tidak memiliki akses untuk tindakan ini');
  }
}

async function getSchedule(
  tx: GuidanceRepository,
  scheduleId: string,
): Promise<GuidanceScheduleRecord> {
  const schedule = await tx.findScheduleById(scheduleId);

  if (!schedule) {
    fail(404, 'GUIDANCE_NOT_FOUND', 'Jadwal bimbingan tidak ditemukan');
  }

  return schedule;
}

async function requireActiveThesis(
  tx: GuidanceRepository,
  thesisId: string,
): Promise<void> {
  if (!(await tx.isThesisActive(thesisId))) {
    fail(
      409,
      'THESIS_NOT_ACTIVE',
      'Jadwal bimbingan hanya dapat dikelola untuk skripsi yang masih aktif',
    );
  }
}

async function requireStudentOwner(
  tx: GuidanceRepository,
  schedule: GuidanceScheduleRecord,
  actor: GuidanceActor,
): Promise<void> {
  requireRole(actor, 'MAHASISWA');

  if (!(await tx.isStudentOwner(schedule.thesisId, actor.id))) {
    fail(403, 'FORBIDDEN', 'Jadwal bukan milik skripsimu');
  }

  await requireActiveThesis(tx, schedule.thesisId);
}

async function requireActiveSupervisor(
  tx: GuidanceRepository,
  schedule: GuidanceScheduleRecord,
  actor: GuidanceActor,
): Promise<void> {
  requireRole(actor, 'DOSEN');

  if (!(await tx.isActiveSupervisor(schedule.thesisId, actor.id))) {
    fail(403, 'FORBIDDEN', 'Kamu bukan dosen pembimbing aktif');
  }

  await requireActiveThesis(tx, schedule.thesisId);
}

async function recordEvent(
  tx: GuidanceRepository,
  input: GuidanceEventInput,
): Promise<void> {
  await tx.createEvent(createGuidanceEvent(input));
}

async function ensureNoLecturerCollision(
  tx: GuidanceRepository,
  schedule: GuidanceScheduleRecord,
  scheduledAt: Date,
): Promise<void> {
  const lecturerId = await tx.getActiveSupervisorId(schedule.thesisId);

  if (!lecturerId) {
    fail(409, 'SUPERVISOR_NOT_FOUND', 'Dosen pembimbing aktif tidak ditemukan');
  }

  const existing = await tx.findConfirmedSchedulesByLecturer(
    lecturerId,
    schedule.id,
  );

  const candidate: GuidanceScheduleSlot = {
    id: schedule.id,
    lecturerId,
    scheduledAt,
    status: 'CONFIRMED',
  };

  if (hasScheduleOverlap(candidate, existing)) {
    fail(
      409,
      'GUIDANCE_SCHEDULE_CONFLICT',
      'Jadwal dosen bertabrakan dengan jadwal bimbingan lain',
    );
  }
}

export class GuidanceService {
  constructor(private readonly repository: GuidanceRepository) {}

  async list(
    actor: GuidanceActor,
    filters: {
      thesisId?: string;
      status?: GuidanceStatus;
      from?: Date;
      to?: Date;
      q?: string;
    } = {},
  ): Promise<GuidanceScheduleListRecord[]> {
    if (filters.from && Number.isNaN(filters.from.getTime())) {
      fail(400, 'INVALID_GUIDANCE_INPUT', 'Filter tanggal mulai tidak valid');
    }

    if (filters.to && Number.isNaN(filters.to.getTime())) {
      fail(400, 'INVALID_GUIDANCE_INPUT', 'Filter tanggal akhir tidak valid');
    }

    if (
      filters.from &&
      filters.to &&
      filters.from.getTime() > filters.to.getTime()
    ) {
      fail(
        400,
        'INVALID_GUIDANCE_INPUT',
        'Tanggal mulai tidak boleh melewati tanggal akhir',
      );
    }

    return this.repository.listSchedules({
      actor,
      ...filters,
    });
  }

  async getDetail(
    actor: GuidanceActor,
    scheduleId: string,
  ): Promise<GuidanceScheduleDetailRecord> {
    if (!scheduleId.trim()) {
      fail(400, 'INVALID_GUIDANCE_INPUT', 'ID jadwal tidak valid');
    }

    const detail = await this.repository.findScheduleDetail(
      scheduleId,
      actor,
    );

    if (!detail) {
      fail(404, 'GUIDANCE_NOT_FOUND', 'Jadwal bimbingan tidak ditemukan');
    }

    return detail;
  }

  async request(
    actor: GuidanceActor,
    thesisId: string,
    rawInput: unknown,
  ): Promise<GuidanceScheduleRecord> {
    requireRole(actor, 'MAHASISWA');

    const input = validateGuidanceScheduleInput(rawInput);

    return this.repository.transaction(async (tx) => {
      if (!(await tx.isStudentOwner(thesisId, actor.id))) {
        fail(
          403,
          'FORBIDDEN',
          'Kamu hanya dapat mengajukan jadwal untuk skripsimu sendiri',
        );
      }

      await requireActiveThesis(tx, thesisId);

      const schedule = await tx.createSchedule({
        thesisId,
        createdById: actor.id,
        topic: input.topic,
        scheduledAt: input.scheduledAt,
        locationOrLink: input.locationOrLink,
        status: 'PENDING',
      });

      await recordEvent(tx, {
        scheduleId: schedule.id,
        actorId: actor.id,
        eventType: 'CREATED',
        previousStatus: null,
        newStatus: 'PENDING',
      });

      return schedule;
    });
  }

  async confirm(
    actor: GuidanceActor,
    scheduleId: string,
  ): Promise<GuidanceScheduleRecord> {
    requireRole(actor, 'DOSEN');

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId);
      await requireActiveSupervisor(tx, schedule, actor);

      if (!canTransitionGuidanceStatus(schedule.status, 'CONFIRMED')) {
        fail(
          409,
          'INVALID_GUIDANCE_TRANSITION',
          'Jadwal tidak dapat dikonfirmasi dari status saat ini',
        );
      }

      await ensureNoLecturerCollision(tx, schedule, schedule.scheduledAt);

      const updated = await tx.updateSchedule(schedule.id, {
        status: 'CONFIRMED',
      });

      await recordEvent(tx, {
        scheduleId,
        actorId: actor.id,
        eventType: 'CONFIRMED',
        previousStatus: schedule.status,
        newStatus: 'CONFIRMED',
      });

      return updated;
    });
  }

  async reject(
    actor: GuidanceActor,
    scheduleId: string,
    reason?: string,
  ): Promise<GuidanceScheduleRecord> {
    requireRole(actor, 'DOSEN');

    const validatedReason =
      reason === undefined
        ? undefined
        : validateGuidanceReason(reason, 'Alasan penolakan');

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId);
      await requireActiveSupervisor(tx, schedule, actor);

      if (!canTransitionGuidanceStatus(schedule.status, 'REJECTED')) {
        fail(
          409,
          'INVALID_GUIDANCE_TRANSITION',
          'Jadwal tidak dapat ditolak dari status saat ini',
        );
      }

      const updated = await tx.updateSchedule(schedule.id, {
        status: 'REJECTED',
      });

      await recordEvent(tx, {
        scheduleId,
        actorId: actor.id,
        eventType: 'REJECTED',
        previousStatus: schedule.status,
        newStatus: 'REJECTED',
        reason: validatedReason,
      });

      return updated;
    });
  }

  async proposeReschedule(
    actor: GuidanceActor,
    scheduleId: string,
    rawInput: unknown,
  ): Promise<GuidanceScheduleRecord> {
    if (actor.role !== 'MAHASISWA' && actor.role !== 'DOSEN') {
      fail(403, 'FORBIDDEN', 'Kamu tidak memiliki akses untuk tindakan ini');
    }

    const input = validateGuidanceRescheduleInput(rawInput);

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId);

      if (actor.role === 'MAHASISWA') {
        await requireStudentOwner(tx, schedule, actor);
      } else {
        await requireActiveSupervisor(tx, schedule, actor);
      }

      const result = proposeGuidanceReschedule(
        schedule,
        input.proposedAt,
      );

      const updated = await tx.updateSchedule(schedule.id, {
        status: result.status,
        proposedAt: result.proposedAt,
      });

      await recordEvent(tx, {
        scheduleId,
        actorId: actor.id,
        eventType: 'RESCHEDULE_PROPOSED',
        previousStatus: schedule.status,
        newStatus: 'RESCHEDULE_PROPOSED',
        oldTime: schedule.scheduledAt,
        proposedTime: input.proposedAt,
        reason: input.reason,
      });

      return updated;
    });
  }

  async resolveReschedule(
    actor: GuidanceActor,
    scheduleId: string,
    decision: 'ACCEPTED' | 'REJECTED',
  ): Promise<GuidanceScheduleRecord> {
    if (decision !== 'ACCEPTED' && decision !== 'REJECTED') {
      fail(
        400,
        'INVALID_GUIDANCE_INPUT',
        'Keputusan reschedule tidak valid',
      );
    }

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId);

      if (schedule.status !== 'RESCHEDULE_PROPOSED') {
        fail(
          409,
          'INVALID_GUIDANCE_TRANSITION',
          'Tidak ada usulan reschedule yang menunggu keputusan',
        );
      }

      const proposal = await tx.findLatestRescheduleProposalEvent(scheduleId);

      if (
        !proposal ||
        (proposal.previousStatus !== 'PENDING' &&
          proposal.previousStatus !== 'CONFIRMED')
      ) {
        fail(409, 'INVALID_RESCHEDULE_STATE', 'Riwayat usulan reschedule tidak valid');
      }

      const proposerIsStudent = await tx.isStudentOwner(
        schedule.thesisId,
        proposal.actorId,
      );

      const proposerIsLecturer = await tx.isActiveSupervisor(
        schedule.thesisId,
        proposal.actorId,
      );

      if (proposerIsStudent && actor.role === 'DOSEN') {
        await requireActiveSupervisor(tx, schedule, actor);
      } else if (proposerIsLecturer && actor.role === 'MAHASISWA') {
        await requireStudentOwner(tx, schedule, actor);
      } else {
        fail(
          403,
          'FORBIDDEN',
          'Hanya penerima usulan yang dapat mengambil keputusan',
        );
      }

      const result = resolveGuidanceReschedule(
        schedule,
        proposal.previousStatus,
        decision,
      );

      if (decision === 'ACCEPTED') {
        await ensureNoLecturerCollision(tx, schedule, result.scheduledAt);
      }

      const updated = await tx.updateSchedule(schedule.id, {
        status: result.status,
        scheduledAt: result.scheduledAt,
        proposedAt: null,
      });

      await recordEvent(tx, {
        scheduleId,
        actorId: actor.id,
        eventType: decision === 'ACCEPTED'
          ? 'RESCHEDULE_ACCEPTED'
          : 'RESCHEDULE_DECLINED',
        previousStatus: 'RESCHEDULE_PROPOSED',
        newStatus: result.status,
        oldTime: schedule.scheduledAt,
        proposedTime: schedule.proposedAt ?? undefined,
      });

      return updated;
    });
  }

  async cancel(
    actor: GuidanceActor,
    scheduleId: string,
    reason: string,
  ): Promise<GuidanceScheduleRecord> {
    if (actor.role !== 'MAHASISWA' && actor.role !== 'DOSEN') {
      fail(403, 'FORBIDDEN', 'Kamu tidak memiliki akses untuk tindakan ini');
    }

    const validatedReason = validateGuidanceReason(
      reason,
      'Alasan pembatalan',
    );

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId);

      if (schedule.status === 'PENDING' && actor.role !== 'MAHASISWA') {
        fail(
          403,
          'FORBIDDEN',
          'Hanya mahasiswa pemilik skripsi yang dapat membatalkan jadwal PENDING',
        );
      }

      if (actor.role === 'MAHASISWA') {
        await requireStudentOwner(tx, schedule, actor);
      } else {
        await requireActiveSupervisor(tx, schedule, actor);
      }

      if (!canTransitionGuidanceStatus(schedule.status, 'CANCELLED')) {
        fail(
          409,
          'INVALID_GUIDANCE_TRANSITION',
          'Jadwal tidak dapat dibatalkan dari status saat ini',
        );
      }

      const updated = await tx.updateSchedule(schedule.id, {
        status: 'CANCELLED',
        proposedAt: null,
      });

      await recordEvent(tx, {
        scheduleId,
        actorId: actor.id,
        eventType: 'CANCELLED',
        previousStatus: schedule.status,
        newStatus: 'CANCELLED',
        reason: validatedReason,
      });

      return updated;
    });
  }

  async complete(
    actor: GuidanceActor,
    scheduleId: string,
  ): Promise<GuidanceScheduleRecord> {
    requireRole(actor, 'DOSEN');

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId);
      await requireActiveSupervisor(tx, schedule, actor);

      if (!canTransitionGuidanceStatus(schedule.status, 'COMPLETED')) {
        fail(
          409,
          'INVALID_GUIDANCE_TRANSITION',
          'Hanya jadwal CONFIRMED yang dapat diselesaikan',
        );
      }

      const updated = await tx.updateSchedule(schedule.id, {
        status: 'COMPLETED',
      });

      await recordEvent(tx, {
        scheduleId,
        actorId: actor.id,
        eventType: 'COMPLETED',
        previousStatus: 'CONFIRMED',
        newStatus: 'COMPLETED',
      });

      await tx.advanceThesisToGuidanceStageIfNeeded(
        schedule.thesisId,
        actor.id,
      );

      return updated;
    });
  }
}