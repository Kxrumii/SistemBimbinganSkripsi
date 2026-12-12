import {
  AppError,
  type ErrorCode,
  type ErrorStatus,
} from '../../utils/appError.js';
import type { ThesisStatus } from '../../generated/prisma/enums.js';
import { assertThesisWritable } from '../../utils/thesisGuard.js';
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
  isGuidanceScheduleOverdue,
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
import {
  listMeta,
  type ListMeta,
  type ListQuery,
} from '../../utils/query.js';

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

export type GuidanceScheduleListQuery = Pick<
  ListQuery,
  'page' | 'pageSize' | 'skip' | 'take'
> & {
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

export type GuidanceScheduleListResult = {
  items: GuidanceScheduleListRecord[];
  totalItems: number;
};

export type GuidanceScheduleListResponse =
  GuidanceScheduleListRecord & {
    isOverdue: boolean;
  };

export type GuidanceScheduleResponse =
  GuidanceScheduleRecord & {
    isOverdue: boolean;
  };

export type GuidanceScheduleDetailResponse =
  GuidanceScheduleDetailRecord & {
    isOverdue: boolean;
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

  /** Dengan `actor`, jadwal di luar scope role tersebut dianggap tidak ada. */
  findScheduleById(
    scheduleId: string,
    actor?: GuidanceActor,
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
    expectedStatus: GuidanceStatus,
    patch: GuidanceSchedulePatch,
  ): Promise<GuidanceScheduleRecord | null>;

  createEvent(
    event: ReturnType<typeof createGuidanceEvent>,
  ): Promise<unknown>;

  isStudentOwner(
    thesisId: string,
    studentId: string,
  ): Promise<boolean>;

  getThesisStatus(
    thesisId: string,
  ): Promise<ThesisStatus | null>;

  isThesisInScope(
    thesisId: string,
    actor: GuidanceActor,
  ): Promise<boolean>;

  isActiveSupervisor(
    thesisId: string,
    lecturerId: string,
  ): Promise<boolean>;

  getActiveSupervisorId(
    thesisId: string,
  ): Promise<string | null>;

  lockLecturerSchedule(lecturerId: string): Promise<void>;

  findReservedSlotsByLecturer(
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
  ): Promise<GuidanceScheduleListResult>;

  findScheduleDetail(
    scheduleId: string,
    actor: GuidanceActor,
  ): Promise<GuidanceScheduleDetailRecord | null>;

  advanceThesisToGuidanceStageIfNeeded(
    thesisId: string,
    actorId: string,
  ): Promise<boolean>;
};

function fail<C extends ErrorCode>(
  statusCode: ErrorStatus<C>,
  code: C,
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

// Scope diperiksa paling awal: jadwal di luar scope dibalas 404 sebelum
// aturan role atau status apa pun, agar keberadaannya tidak bocor.
async function getSchedule(
  tx: GuidanceRepository,
  scheduleId: string,
  actor: GuidanceActor,
): Promise<GuidanceScheduleRecord> {
  const schedule = await tx.findScheduleById(scheduleId, actor);

  if (!schedule) {
    fail(404, 'NOT_FOUND', 'Jadwal bimbingan tidak ditemukan');
  }

  return schedule;
}

async function updateScheduleOrFail(
  tx: GuidanceRepository,
  scheduleId: string,
  expectedStatus: GuidanceStatus,
  patch: GuidanceSchedulePatch,
): Promise<GuidanceScheduleRecord> {
  const updated = await tx.updateSchedule(
    scheduleId,
    expectedStatus,
    patch,
  );

  if (!updated) {
    fail(
      409,
      'INVALID_STATE_TRANSITION',
      'Status jadwal sudah berubah. Muat ulang data sebelum mencoba lagi',
    );
  }

  return updated;
}
async function requireWritableActiveThesis(
  tx: GuidanceRepository,
  thesisId: string,
): Promise<void> {
  const status = await tx.getThesisStatus(thesisId);

  if (status === null) {
    fail(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');
  }

  assertThesisWritable({ status });

  if (status !== 'ACTIVE') {
    fail(
      409,
      'INVALID_STATE_TRANSITION',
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
    fail(404, 'NOT_FOUND', 'Jadwal bimbingan tidak ditemukan');
  }

  await requireWritableActiveThesis(tx, schedule.thesisId);
}

async function requireActiveSupervisor(
  tx: GuidanceRepository,
  schedule: GuidanceScheduleRecord,
  actor: GuidanceActor,
): Promise<void> {
  requireRole(actor, 'DOSEN');

  if (!(await tx.isActiveSupervisor(schedule.thesisId, actor.id))) {
    fail(404, 'NOT_FOUND', 'Jadwal bimbingan tidak ditemukan');
  }

  await requireWritableActiveThesis(tx, schedule.thesisId);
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
  now: Date,
): Promise<void> {
  const lecturerId = await tx.getActiveSupervisorId(schedule.thesisId);

  if (!lecturerId) {
    fail(409, 'SUPERVISOR_REQUIRED', 'Dosen pembimbing aktif tidak ditemukan');
  }

  await tx.lockLecturerSchedule(lecturerId);

  const existing = await tx.findReservedSlotsByLecturer(
    lecturerId,
    schedule.id,
  );

  const candidate: GuidanceScheduleSlot = {
    id: schedule.id,
    lecturerId,
    scheduledAt,
    status: 'CONFIRMED',
  };

  if (hasScheduleOverlap(candidate, existing, now)) {
    fail(
      409,
      'SCHEDULE_CONFLICT',
      'Jadwal dosen bertabrakan dengan jadwal bimbingan lain',
    );
  }
}

export class GuidanceService {
  constructor(
    private readonly repository: GuidanceRepository,
    private readonly clock: () => Date = () => new Date(),
  ) {}

  private toScheduleResponse<T extends GuidanceScheduleRecord>(
    schedule: T,
  ): T & { isOverdue: boolean } {
    return {
      ...schedule,
      isOverdue: isGuidanceScheduleOverdue(schedule, this.clock()),
    };
  }

  async list(
    actor: GuidanceActor,
    filters: {
      page: number;
      pageSize: number;
      skip: number;
      take: number;
      thesisId?: string;
      status?: GuidanceStatus;
      from?: Date;
      to?: Date;
      q?: string;
    },
  ): Promise<{
    data: GuidanceScheduleListResponse[];
    meta: ListMeta;
  }> {
    if (filters.from && Number.isNaN(filters.from.getTime())) {
      fail(400, 'VALIDATION_ERROR', 'Filter tanggal mulai tidak valid');
    }

    if (filters.to && Number.isNaN(filters.to.getTime())) {
      fail(400, 'VALIDATION_ERROR', 'Filter tanggal akhir tidak valid');
    }

    if (
      filters.from &&
      filters.to &&
      filters.from.getTime() > filters.to.getTime()
    ) {
      fail(
        400,
        'VALIDATION_ERROR',
        'Tanggal mulai tidak boleh melewati tanggal akhir',
      );
    }

    if (
      filters.thesisId &&
      !(await this.repository.isThesisInScope(filters.thesisId, actor))
    ) {
      fail(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');
    }

    const result = await this.repository.listSchedules({
      actor,
      ...filters,
    });

    return {
      data: result.items.map((schedule) =>
        this.toScheduleResponse(schedule),
      ),
      meta: listMeta(filters, result.totalItems),
    };
  }

  async getDetail(
    actor: GuidanceActor,
    scheduleId: string,
  ): Promise<GuidanceScheduleDetailResponse> {
    if (!scheduleId.trim()) {
      fail(400, 'VALIDATION_ERROR', 'ID jadwal tidak valid');
    }

    const detail = await this.repository.findScheduleDetail(
      scheduleId,
      actor,
    );

    if (!detail) {
      fail(404, 'NOT_FOUND', 'Jadwal bimbingan tidak ditemukan');
    }

    return this.toScheduleResponse(detail);
  }

  async request(
    actor: GuidanceActor,
    thesisId: string,
    rawInput: unknown,
  ): Promise<GuidanceScheduleResponse> {
    requireRole(actor, 'MAHASISWA');

    const input = validateGuidanceScheduleInput(rawInput);

    return this.repository.transaction(async (tx) => {
      if (!(await tx.isStudentOwner(thesisId, actor.id))) {
        fail(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');
      }

      await requireWritableActiveThesis(tx, thesisId);

      const schedule = await tx.createSchedule({
        thesisId,
        createdById: actor.id,
        topic: input.topic,
        scheduledAt: input.scheduledAt,
        locationOrLink: input.locationOrLink,
        status: 'PENDING',
      });

      await ensureNoLecturerCollision(
        tx,
        schedule,
        input.scheduledAt,
        this.clock(),
      );

      await recordEvent(tx, {
        scheduleId: schedule.id,
        actorId: actor.id,
        eventType: 'CREATED',
        previousStatus: null,
        newStatus: 'PENDING',
      });

      return this.toScheduleResponse(schedule);
    });
  }

  async confirm(
    actor: GuidanceActor,
    scheduleId: string,
  ): Promise<GuidanceScheduleResponse> {
    requireRole(actor, 'DOSEN');

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId, actor);
      await requireActiveSupervisor(tx, schedule, actor);

      if (
        schedule.status === 'PENDING' &&
        isGuidanceScheduleOverdue(schedule, this.clock())
      ) {
        fail(
          409,
          'INVALID_STATE_TRANSITION',
          'Jadwal yang sudah lewat tidak dapat dikonfirmasi',
        );
      }

      if (!canTransitionGuidanceStatus(schedule.status, 'CONFIRMED')) {
        fail(
          409,
          'INVALID_STATE_TRANSITION',
          'Jadwal tidak dapat dikonfirmasi dari status saat ini',
        );
      }

      await ensureNoLecturerCollision(
        tx,
        schedule,
        schedule.scheduledAt,
        this.clock(),
      );

      const updated = await updateScheduleOrFail(tx, schedule.id, schedule.status, {
        status: 'CONFIRMED',
      });

      await recordEvent(tx, {
        scheduleId,
        actorId: actor.id,
        eventType: 'CONFIRMED',
        previousStatus: schedule.status,
        newStatus: 'CONFIRMED',
      });

      return this.toScheduleResponse(updated);
    });
  }

  async reject(
    actor: GuidanceActor,
    scheduleId: string,
    reason?: string,
  ): Promise<GuidanceScheduleResponse> {
    requireRole(actor, 'DOSEN');

    const validatedReason =
      reason === undefined
        ? undefined
        : validateGuidanceReason(reason, 'Alasan penolakan');

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId, actor);
      await requireActiveSupervisor(tx, schedule, actor);


      if (!canTransitionGuidanceStatus(schedule.status, 'REJECTED')) {
        fail(
          409,
          'INVALID_STATE_TRANSITION',
          'Jadwal tidak dapat ditolak dari status saat ini',
        );
      }

      const updated = await updateScheduleOrFail(tx, schedule.id, schedule.status, {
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

      return this.toScheduleResponse(updated);
    });
  }

  async proposeReschedule(
    actor: GuidanceActor,
    scheduleId: string,
    rawInput: unknown,
  ): Promise<GuidanceScheduleResponse> {
    if (actor.role !== 'MAHASISWA' && actor.role !== 'DOSEN') {
      fail(403, 'FORBIDDEN', 'Kamu tidak memiliki akses untuk tindakan ini');
    }

    const input = validateGuidanceRescheduleInput(rawInput);

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId, actor);

      if (actor.role === 'MAHASISWA') {
        await requireStudentOwner(tx, schedule, actor);
      } else {
        await requireActiveSupervisor(tx, schedule, actor);
      }

      const result = proposeGuidanceReschedule(
        schedule,
        input.proposedAt,
      );

      // CLR-004: cek bentrok saat usulan diajukan, dari PENDING maupun CONFIRMED.
      // Slot lama jadwal ini dikecualikan; slot itu tetap dipesan bagi jadwal
      // lain selama usulan belum dijawab (CLR-014).
      await ensureNoLecturerCollision(
        tx,
        schedule,
        input.proposedAt,
        this.clock(),
      );

      const updated = await updateScheduleOrFail(tx, schedule.id, schedule.status, {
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

      return this.toScheduleResponse(updated);
    });
  }

  async resolveReschedule(
    actor: GuidanceActor,
    scheduleId: string,
    decision: 'ACCEPTED' | 'REJECTED',
  ): Promise<GuidanceScheduleResponse> {
    if (decision !== 'ACCEPTED' && decision !== 'REJECTED') {
      fail(
        400,
        'VALIDATION_ERROR',
        'Keputusan reschedule tidak valid',
      );
    }

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId, actor);

      if (schedule.status !== 'RESCHEDULE_PROPOSED') {
        fail(
          409,
          'INVALID_STATE_TRANSITION',
          'Tidak ada usulan reschedule yang menunggu keputusan',
        );
      }

      if (
        decision === 'ACCEPTED' &&
        isGuidanceScheduleOverdue(schedule, this.clock())
      ) {
        fail(
          409,
          'INVALID_STATE_TRANSITION',
          'Usulan jadwal yang sudah lewat tidak dapat diterima',
        );
      }

      const proposal = await tx.findLatestRescheduleProposalEvent(scheduleId);

      if (
        !proposal ||
        (proposal.previousStatus !== 'PENDING' &&
          proposal.previousStatus !== 'CONFIRMED')
      ) {
        fail(409, 'INVALID_STATE_TRANSITION', 'Riwayat usulan reschedule tidak valid');
      }

      // Penerima adalah pihak lawan pengusul. Usulan dari mahasiswa pemilik
      // dijawab dosen pembimbing aktif saat ini; usulan dari dosen (termasuk
      // dosen yang sudah diganti) dijawab mahasiswa pemilik.
      const proposerIsStudent = await tx.isStudentOwner(
        schedule.thesisId,
        proposal.actorId,
      );

      if (proposerIsStudent && actor.role === 'DOSEN') {
        await requireActiveSupervisor(tx, schedule, actor);
      } else if (!proposerIsStudent && actor.role === 'MAHASISWA') {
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
        await ensureNoLecturerCollision(
          tx,
          schedule,
          result.scheduledAt,
          this.clock(),
        );
      }

      const updated = await updateScheduleOrFail(tx, schedule.id, schedule.status, {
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

      return this.toScheduleResponse(updated);
    });
  }

  async cancel(
    actor: GuidanceActor,
    scheduleId: string,
    reason: string,
  ): Promise<GuidanceScheduleResponse> {
    if (actor.role !== 'MAHASISWA' && actor.role !== 'DOSEN') {
      fail(403, 'FORBIDDEN', 'Kamu tidak memiliki akses untuk tindakan ini');
    }

    const validatedReason = validateGuidanceReason(
      reason,
      'Alasan pembatalan',
    );

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId, actor);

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
          'INVALID_STATE_TRANSITION',
          'Jadwal tidak dapat dibatalkan dari status saat ini',
        );
      }

      const updated = await updateScheduleOrFail(tx, schedule.id, schedule.status, {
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

      return this.toScheduleResponse(updated);
    });
  }

  async complete(
    actor: GuidanceActor,
    scheduleId: string,
  ): Promise<GuidanceScheduleResponse> {
    requireRole(actor, 'DOSEN');

    return this.repository.transaction(async (tx) => {
      const schedule = await getSchedule(tx, scheduleId, actor);
      await requireActiveSupervisor(tx, schedule, actor);

      if (!canTransitionGuidanceStatus(schedule.status, 'COMPLETED')) {
        fail(
          409,
          'INVALID_STATE_TRANSITION',
          'Hanya jadwal CONFIRMED yang dapat diselesaikan',
        );
      }

      const updated = await updateScheduleOrFail(tx, schedule.id, schedule.status, {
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

      return this.toScheduleResponse(updated);
    });
  }
}

