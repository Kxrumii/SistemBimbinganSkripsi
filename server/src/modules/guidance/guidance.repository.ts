import {
  Prisma,
  type PrismaClient,
} from '../../generated/prisma/client.js';
import type {
  GuidanceActor,
  GuidanceRepository,
  GuidanceScheduleDetailRecord,
  GuidanceScheduleListQuery,
  GuidanceScheduleListRecord,
  GuidanceScheduleListResult,
  GuidanceSchedulePatch,
  GuidanceScheduleRecord,
} from './guidance.service.js';
import type { GuidanceStatus } from './guidance.state.js';
import type { GuidanceScheduleSlot } from './guidance.schedule.js';
import type { GuidanceScheduleEvent } from './guidance.event.js';
import type { ThesisStatus } from '../../generated/prisma/enums.js';
import { thesisScope } from '../../utils/scope.js';

type PrismaExecutor = PrismaClient | Prisma.TransactionClient;

// Scope per role memakai helper bersama (ADMIN semua, MAHASISWA skripsinya,
// DOSEN skripsi dengan assignment aktif atas namanya).
function buildScheduleAccessWhere(
  actor: GuidanceActor,
): Prisma.GuidanceScheduleWhereInput {
  return { thesis: thesisScope(actor) };
}

export class PrismaGuidanceRepository implements GuidanceRepository {
  constructor(private readonly db: PrismaExecutor) {}

  async transaction<T>(
    work: (tx: GuidanceRepository) => Promise<T>,
  ): Promise<T> {
    if (!('$transaction' in this.db)) {
      throw new Error('Nested transaction tidak didukung');
    }

    return this.db.$transaction(async (tx) => {
      return work(new PrismaGuidanceRepository(tx));
    });
  }

  async findScheduleById(
    scheduleId: string,
    actor?: GuidanceActor,
  ): Promise<GuidanceScheduleRecord | null> {
    const schedule = await this.db.guidanceSchedule.findFirst({
      where: actor
        ? { AND: [{ id: scheduleId }, buildScheduleAccessWhere(actor)] }
        : { id: scheduleId },
      select: {
        id: true,
        thesisId: true,
        createdById: true,
        topic: true,
        scheduledAt: true,
        proposedAt: true,
        locationOrLink: true,
        status: true,
      },
    });

    return schedule
      ? {
          ...schedule,
          status: schedule.status as GuidanceStatus,
        }
      : null;
  }

  async createSchedule(input: {
    thesisId: string;
    createdById: string;
    topic: string;
    scheduledAt: Date;
    locationOrLink: string | null;
    status: GuidanceStatus;
  }): Promise<GuidanceScheduleRecord> {
    const schedule = await this.db.guidanceSchedule.create({
      data: input,
      select: {
        id: true,
        thesisId: true,
        createdById: true,
        topic: true,
        scheduledAt: true,
        proposedAt: true,
        locationOrLink: true,
        status: true,
      },
    });

    return {
      ...schedule,
      status: schedule.status as GuidanceStatus,
    };
  }

  async updateSchedule(
    scheduleId: string,
    expectedStatus: GuidanceStatus,
    patch: GuidanceSchedulePatch,
  ): Promise<GuidanceScheduleRecord | null> {
    const result = await this.db.guidanceSchedule.updateMany({
      where: {
        id: scheduleId,
        status: expectedStatus,
      },
      data: patch,
    });

    if (result.count === 0) {
      return null;
    }

    return this.findScheduleById(scheduleId);
  }

  async createEvent(event: GuidanceScheduleEvent): Promise<unknown> {
    return this.db.guidanceScheduleEvent.create({
      data: event,
    });
  }

  async isStudentOwner(
    thesisId: string,
    studentId: string,
  ): Promise<boolean> {
    const thesis = await this.db.thesis.findFirst({
      where: {
        id: thesisId,
        studentId,
      },
      select: { id: true },
    });

    return thesis !== null;
  }

  async getThesisStatus(
    thesisId: string,
  ): Promise<ThesisStatus | null> {
    const thesis = await this.db.thesis.findUnique({
      where: { id: thesisId },
      select: { status: true },
    });

    return thesis?.status ?? null;
  }

  async isThesisInScope(
    thesisId: string,
    actor: GuidanceActor,
  ): Promise<boolean> {
    const thesis = await this.db.thesis.findFirst({
      where: { id: thesisId, ...thesisScope(actor) },
      select: { id: true },
    });

    return thesis !== null;
  }

  async advanceThesisToGuidanceStageIfNeeded(
    thesisId: string,
    actorId: string,
  ): Promise<boolean> {
    const result = await this.db.thesis.updateMany({
      where: {
        id: thesisId,
        currentStage: 'SUPERVISOR_ASSIGNED',
      },
      data: {
        currentStage: 'GUIDANCE_IN_PROGRESS',
      },
    });

    if (result.count === 0) {
      return false;
    }

    await this.db.thesisStageHistory.create({
      data: {
        thesisId,
        actorId,
        stage: 'GUIDANCE_IN_PROGRESS',
        sourceEvent: 'FIRST_GUIDANCE_COMPLETED',
      },
    });

    return true;
  }

  async isActiveSupervisor(
    thesisId: string,
    lecturerId: string,
  ): Promise<boolean> {
    const assignment = await this.db.supervisorAssignment.findFirst({
      where: {
        thesisId,
        supervisorId: lecturerId,
        endedAt: null,
        supervisor: {
          role: 'DOSEN',
          status: 'ACTIVE',
        },
      },
      select: { id: true },
    });

    return assignment !== null;
  }

  async getActiveSupervisorId(
    thesisId: string,
  ): Promise<string | null> {
    const assignment = await this.db.supervisorAssignment.findFirst({
      where: {
        thesisId,
        endedAt: null,
        supervisor: {
          role: 'DOSEN',
          status: 'ACTIVE',
        },
      },
      select: {
        supervisorId: true,
      },
    });

    return assignment?.supervisorId ?? null;
  }

  async lockLecturerSchedule(lecturerId: string): Promise<void> {
    await this.db.$queryRaw<Array<{ locked: number }>>`
      SELECT 1::int AS locked
      FROM (
        SELECT pg_advisory_xact_lock(
          hashtextextended(${`guidance-schedule:${lecturerId}`}, 0)
        )
      ) AS advisory_lock
    `;
  }

  // Slot yang dipesan dosen: jadwal CONFIRMED (CLR-004) dan jadwal
  // RESCHEDULE_PROPOSED yang berasal dari CONFIRMED (CLR-014), karena usulan
  // yang ditolak mengembalikannya ke waktu lama. Jadwal yang pernah CONFIRMED
  // tidak dapat kembali ke PENDING, sehingga satu event usulan dari CONFIRMED
  // sudah cukup menandai usulan yang sedang berjalan juga berasal dari sana.
  async findReservedSlotsByLecturer(
    lecturerId: string,
    excludeScheduleId?: string,
  ): Promise<GuidanceScheduleSlot[]> {
    const schedules = await this.db.guidanceSchedule.findMany({
      where: {
        OR: [
          { status: 'CONFIRMED' },
          {
            status: 'RESCHEDULE_PROPOSED',
            events: {
              some: {
                eventType: 'RESCHEDULE_PROPOSED',
                previousStatus: 'CONFIRMED',
              },
            },
          },
        ],
        ...(excludeScheduleId
          ? { id: { not: excludeScheduleId } }
          : {}),
        thesis: {
          supervisorAssignments: {
            some: {
              supervisorId: lecturerId,
              endedAt: null,
              supervisor: {
                role: 'DOSEN',
                status: 'ACTIVE',
              },
            },
          },
        },
      },
      select: {
        id: true,
        scheduledAt: true,
      },
    });

    // Slot dihitung pada scheduledAt (waktu lama, bukan proposedAt) dan
    // diperlakukan sebagai CONFIRMED agar aturan bentrok dan jadwal terlewat
    // (CLR-008) berlaku sama.
    return schedules.map((schedule) => ({
      id: schedule.id,
      lecturerId,
      scheduledAt: schedule.scheduledAt,
      status: 'CONFIRMED',
    }));
  }

  async findLatestRescheduleProposalEvent(
    scheduleId: string,
  ): Promise<{
    actorId: string;
    previousStatus: GuidanceStatus | null;
  } | null> {
    const event = await this.db.guidanceScheduleEvent.findFirst({
      where: {
        scheduleId,
        eventType: 'RESCHEDULE_PROPOSED',
      },
      orderBy: {
        createdAt: 'desc',
      },
      select: {
        actorId: true,
        previousStatus: true,
      },
    });

    if (!event) {
      return null;
    }

    return {
      actorId: event.actorId,
      previousStatus: event.previousStatus as GuidanceStatus | null,
    };
  }

  async listSchedules(
    query: GuidanceScheduleListQuery,
  ): Promise<GuidanceScheduleListResult> {
    const conditions: Prisma.GuidanceScheduleWhereInput[] = [
      buildScheduleAccessWhere(query.actor),
    ];

    if (query.thesisId) {
      conditions.push({
        thesisId: query.thesisId,
      });
    }

    if (query.status) {
      conditions.push({
        status: query.status,
      });
    }

    if (query.from || query.to) {
      conditions.push({
        scheduledAt: {
          ...(query.from ? { gte: query.from } : {}),
          ...(query.to ? { lte: query.to } : {}),
        },
      });
    }

    if (query.q) {
      conditions.push({
        OR: [
          {
            topic: {
              contains: query.q,
              mode: 'insensitive',
            },
          },
          {
            thesis: {
              student: {
                name: {
                  contains: query.q,
                  mode: 'insensitive',
                },
              },
            },
          },
        ],
      });
    }

    const where: Prisma.GuidanceScheduleWhereInput = {
      AND: conditions,
    };

    const [schedules, totalItems] = await Promise.all([
      this.db.guidanceSchedule.findMany({
        where,
        // Terbaru lebih dulu agar halaman pertama memuat jadwal yang relevan.
        orderBy: [
          { scheduledAt: 'desc' },
          { id: 'asc' },
        ],
        skip: query.skip,
        take: query.take,
        select: {
          id: true,
          thesisId: true,
          createdById: true,
          topic: true,
          scheduledAt: true,
          proposedAt: true,
          locationOrLink: true,
          status: true,
          thesis: {
            select: {
              student: {
                select: {
                  id: true,
                  name: true,
                },
              },
            },
          },
        },
      }),
      this.db.guidanceSchedule.count({ where }),
    ]);

    const items: GuidanceScheduleListRecord[] = schedules.map(
      (schedule) => ({
        id: schedule.id,
        thesisId: schedule.thesisId,
        createdById: schedule.createdById,
        topic: schedule.topic,
        scheduledAt: schedule.scheduledAt,
        proposedAt: schedule.proposedAt,
        locationOrLink: schedule.locationOrLink,
        status: schedule.status as GuidanceStatus,
        student: schedule.thesis.student,
      }),
    );

    return {
      items,
      totalItems,
    };
  }

  async findScheduleDetail(
    scheduleId: string,
    actor: GuidanceActor,
  ): Promise<GuidanceScheduleDetailRecord | null> {
    const schedule = await this.db.guidanceSchedule.findFirst({
      where: {
        AND: [
          { id: scheduleId },
          buildScheduleAccessWhere(actor),
        ],
      },
      select: {
        id: true,
        thesisId: true,
        createdById: true,
        topic: true,
        scheduledAt: true,
        proposedAt: true,
        locationOrLink: true,
        status: true,
        thesis: {
          select: {
            student: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
        events: {
          orderBy: {
            createdAt: 'asc',
          },
          select: {
            id: true,
            actorId: true,
            eventType: true,
            previousStatus: true,
            newStatus: true,
            reason: true,
            oldTime: true,
            proposedTime: true,
            createdAt: true,
            actor: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    if (!schedule) {
      return null;
    }

    return {
      id: schedule.id,
      thesisId: schedule.thesisId,
      createdById: schedule.createdById,
      topic: schedule.topic,
      scheduledAt: schedule.scheduledAt,
      proposedAt: schedule.proposedAt,
      locationOrLink: schedule.locationOrLink,
      status: schedule.status as GuidanceStatus,
      student: schedule.thesis.student,
      events: schedule.events.map((event) => ({
        id: event.id,
        actorId: event.actorId,
        actorName: event.actor.name,
        eventType: event.eventType,
        previousStatus: event.previousStatus,
        newStatus: event.newStatus,
        reason: event.reason,
        oldTime: event.oldTime,
        proposedTime: event.proposedTime,
        createdAt: event.createdAt,
      })),
    };
  }
}