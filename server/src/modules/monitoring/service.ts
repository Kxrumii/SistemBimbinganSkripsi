import { getPrismaClient } from '../../database/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import {
  GuidanceScheduleStatus,
  ThesisStage,
  ThesisStatus,
  TitleSubmissionStatus,
  UserRole,
} from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/appError.js';
import { listMeta, type ListQuery } from '../../utils/query.js';
import { thesisScope } from '../../utils/scope.js';
import { assertThesisWritable } from '../../utils/thesisGuard.js';
import type { CancelThesisBody, CompleteThesisBody } from './validation.js';

/**
 * Sisi-baca monitoring progres (SBS-11 / UC-05, UC-06, UC-10, UC-15).
 * Tahap hanya dibaca dari event bisnis (ThesisStageHistory + submittedAt);
 * tidak ada input persentase (ADR-009). Scope role selalu diterapkan
 * SEBELUM filter (api-contract §1).
 */

type AuthUser = { id: string; role: UserRole };

/**
 * Batas item per daftar turunan di detail skripsi. Detail hanya ringkasan;
 * daftar lengkap tersedia lewat endpoint modul masing-masing (SBS-08/09/10).
 * Jumlah totalnya dikirim di `counts`.
 */
export const DETAIL_LIST_LIMIT = 20;

const thesisListInclude = {
  student: { select: { id: true, name: true, email: true } },
  sourceSubmission: { select: { id: true, status: true, submittedAt: true } },
  supervisorAssignments: {
    where: { endedAt: null },
    take: 1,
    select: {
      id: true,
      assignedAt: true,
      supervisor: { select: { id: true, name: true, email: true } },
    },
  },
} satisfies Prisma.ThesisInclude;

type ThesisListRow = Prisma.ThesisGetPayload<{ include: typeof thesisListInclude }>;

const thesisDetailInclude = {
  student: { select: { id: true, name: true, email: true } },
  sourceSubmission: {
    select: {
      id: true,
      title: true,
      status: true,
      submittedAt: true,
      createdAt: true,
      decisions: {
        orderBy: { createdAt: 'desc' as const },
        select: {
          id: true,
          decision: true,
          note: true,
          createdAt: true,
          actor: { select: { id: true, name: true } },
        },
      },
    },
  },
  supervisorAssignments: {
    where: { endedAt: null },
    take: 1,
    select: {
      id: true,
      assignedAt: true,
      supervisor: { select: { id: true, name: true, email: true, identityNumber: true } },
    },
  },
  stageHistories: {
    orderBy: { changedAt: 'asc' as const },
    select: {
      id: true,
      stage: true,
      sourceEvent: true,
      note: true,
      changedAt: true,
      actor: { select: { id: true, name: true } },
    },
  },
  revisions: {
    orderBy: { versionNumber: 'desc' as const },
    take: DETAIL_LIST_LIMIT,
    select: {
      id: true,
      versionNumber: true,
      originalFileName: true,
      fileSizeBytes: true,
      summaryOfChanges: true,
      uploadedAt: true,
      uploadedBy: { select: { id: true, name: true } },
      lecturerNotes: {
        orderBy: { createdAt: 'asc' as const },
        select: { id: true, content: true, createdAt: true, author: { select: { id: true, name: true } } },
      },
    },
  },
  guidanceSchedules: {
    orderBy: { scheduledAt: 'desc' as const },
    take: DETAIL_LIST_LIMIT,
    select: {
      id: true,
      scheduledAt: true,
      topic: true,
      locationOrLink: true,
      status: true,
      createdAt: true,
    },
  },
  // Diambil yang terbaru (desc), lalu dibalik ke urutan kronologis di `toDetail`.
  lecturerNotes: {
    orderBy: [{ createdAt: 'desc' as const }, { id: 'desc' as const }],
    take: DETAIL_LIST_LIMIT,
    select: {
      id: true,
      content: true,
      createdAt: true,
      revisionId: true,
      scheduleId: true,
      author: { select: { id: true, name: true } },
    },
  },
  _count: { select: { revisions: true, guidanceSchedules: true, lecturerNotes: true } },
} satisfies Prisma.ThesisInclude;

type ThesisDetailRow = Prisma.ThesisGetPayload<{ include: typeof thesisDetailInclude }>;

function activeSupervisorOf(row: { supervisorAssignments: Array<{ id: string; assignedAt: Date; supervisor: { id: string; name: string; email: string } }> }) {
  const assignment = row.supervisorAssignments[0];
  if (!assignment) return null;
  return {
    id: assignment.supervisor.id,
    name: assignment.supervisor.name,
    email: assignment.supervisor.email,
    assignedAt: assignment.assignedAt,
    assignmentId: assignment.id,
  };
}

export interface ThesisListItem {
  id: string;
  title: string;
  currentStage: ThesisStage;
  status: ThesisStatus;
  createdAt: Date;
  updatedAt: Date;
  student: { id: string; name: string; email: string };
  sourceSubmission: { id: string; status: TitleSubmissionStatus; submittedAt: Date | null };
  supervisor: ReturnType<typeof activeSupervisorOf>;
}

function toListItem(row: ThesisListRow): ThesisListItem {
  return {
    id: row.id,
    title: row.title,
    currentStage: row.currentStage,
    status: row.status,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    student: row.student,
    sourceSubmission: row.sourceSubmission,
    supervisor: activeSupervisorOf(row),
  };
}

function toDetail(row: ThesisDetailRow, user: AuthUser, completedSchedules: number) {
  const assignment = row.supervisorAssignments[0];
  const { decisions: _decisions, ...sourceSubmission } = row.sourceSubmission;
  return {
    ...toListItem(row),
    supervisor: assignment
      ? {
          id: assignment.supervisor.id,
          name: assignment.supervisor.name,
          email: assignment.supervisor.email,
          identityNumber: assignment.supervisor.identityNumber,
          assignedAt: assignment.assignedAt,
          assignmentId: assignment.id,
        }
      : null,
    // UC-12: DOSEN tidak berhak melihat pengajuan judul & keputusannya (rbac-matrix),
    // jadi hanya `decisions` yang dibuang — objek sourceSubmission lain tetap utuh.
    sourceSubmission: user.role === 'DOSEN' ? sourceSubmission : row.sourceSubmission,
    stageHistories: row.stageHistories,
    // Maksimal DETAIL_LIST_LIMIT item terbaru per daftar; total lengkap ada di `counts`.
    revisions: row.revisions,
    guidanceSchedules: row.guidanceSchedules,
    lecturerNotes: [...row.lecturerNotes].reverse(),
    counts: {
      revisions: row._count.revisions,
      guidanceSchedules: row._count.guidanceSchedules,
      completedGuidanceSchedules: completedSchedules,
      lecturerNotes: row._count.lecturerNotes,
    },
  };
}

/** Scope + filter; scope selalu menjadi bagian WHERE (diterapkan sebelum filter). */
function buildThesisWhere(user: AuthUser, query: ListQuery): Prisma.ThesisWhereInput {
  const clauses: Prisma.ThesisWhereInput[] = [thesisScope(user)];

  if (query.q !== undefined) {
    clauses.push({
      OR: [
        { title: { contains: query.q, mode: 'insensitive' } },
        { student: { name: { contains: query.q, mode: 'insensitive' } } },
      ],
    });
  }

  const stage = query.filters.stage;
  if (stage !== undefined) clauses.push({ currentStage: stage as ThesisStage });

  const status = query.filters.status;
  if (status !== undefined) clauses.push({ status: status as ThesisStatus });

  // Format UUID sudah divalidasi parser (`uuids` di thesisListSpec).
  const supervisorId = query.filters.supervisorId;
  if (supervisorId !== undefined) {
    if (user.role !== 'ADMIN') {
      throw new AppError(403, 'FORBIDDEN', 'Filter supervisorId hanya untuk admin');
    }
    // Hanya pembimbing aktif; mantan pembimbing tidak ikut tercocokkan.
    clauses.push({ supervisorAssignments: { some: { supervisorId, endedAt: null } } });
  }

  return { AND: clauses };
}

export async function listTheses(user: AuthUser, query: ListQuery) {
  const prisma = getPrismaClient();
  const where = buildThesisWhere(user, query);
  const [rows, totalItems] = await Promise.all([
    prisma.thesis.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: query.skip,
      take: query.take,
      include: thesisListInclude,
    }),
    prisma.thesis.count({ where }),
  ]);
  return { items: rows.map(toListItem), meta: listMeta(query, totalItems) };
}

async function findThesisInScope(user: AuthUser, id: string) {
  return getPrismaClient().thesis.findFirst({
    where: { id, ...thesisScope(user) },
    include: thesisDetailInclude,
  });
}

export async function getThesisById(user: AuthUser, id: string) {
  const row = await findThesisInScope(user, id);
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');
  const completedSchedules = await getPrismaClient().guidanceSchedule.count({
    where: { thesisId: row.id, status: 'COMPLETED' },
  });
  return toDetail(row, user, completedSchedules);
}

export interface StageHistoryItem {
  stage: ThesisStage | 'TITLE_SUBMITTED';
  sourceEvent: string;
  note: string | null;
  changedAt: Date;
  actor: { id: string; name: string } | null;
}

/**
 * Timeline tahap: `TITLE_SUBMITTED` disintesis dari `submittedAt` pengajuan
 * asal, digabung dengan baris ThesisStageHistory lalu diurutkan waktu (UC-05).
 */
export async function getStageHistory(user: AuthUser, id: string) {
  const row = await getPrismaClient().thesis.findFirst({
    where: { id, ...thesisScope(user) },
    select: {
      id: true,
      currentStage: true,
      sourceSubmission: { select: { submittedAt: true } },
      stageHistories: {
        orderBy: { changedAt: 'asc' },
        select: {
          stage: true,
          sourceEvent: true,
          note: true,
          changedAt: true,
          actor: { select: { id: true, name: true } },
        },
      },
    },
  });
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');

  const history: StageHistoryItem[] = [];
  if (row.sourceSubmission.submittedAt !== null) {
    history.push({
      stage: 'TITLE_SUBMITTED',
      sourceEvent: 'TITLE_SUBMITTED',
      note: null,
      changedAt: row.sourceSubmission.submittedAt,
      actor: null,
    });
  }
  for (const entry of row.stageHistories) history.push(entry);
  history.sort((a, b) => a.changedAt.getTime() - b.changedAt.getTime());

  return { thesisId: row.id, currentStage: row.currentStage, history };
}

/**
 * CLR-001 / UC-10: DOSEN (pembimbing aktif) menandai skripsi selesai.
 * Hanya dari REVISION_IN_PROGRESS + status ACTIVE; transaksi atomik menulis
 * currentStage/status COMPLETED + satu baris ThesisStageHistory.
 */
export async function completeThesis(user: AuthUser, id: string, body: CompleteThesisBody) {
  const prisma = getPrismaClient();
  const scope = thesisScope(user);

  const completed = await prisma.$transaction(async (tx) => {
    const updated = await tx.thesis.updateMany({
      where: { id, ...scope, currentStage: 'REVISION_IN_PROGRESS', status: 'ACTIVE' },
      data: { currentStage: 'COMPLETED', status: 'COMPLETED' },
    });
    if (updated.count === 0) return false;
    await tx.thesisStageHistory.create({
      data: {
        thesisId: id,
        actorId: user.id,
        stage: 'COMPLETED',
        sourceEvent: 'THESIS_COMPLETED',
        note: body.note ?? null,
        changedAt: new Date(),
      },
    });
    return true;
  });

  if (!completed) {
    const existing = await prisma.thesis.findFirst({
      where: { id, ...scope },
      select: { currentStage: true, status: true },
    });
    // Di luar scope → 404 (bukan 403) agar tidak membocorkan keberadaan data.
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');
    assertThesisWritable(existing);
    throw new AppError(409, 'INVALID_STATE_TRANSITION', 'Penyelesaian hanya bisa dari tahap REVISION_IN_PROGRESS');
  }

  return getThesisById(user, id);
}

/** Jadwal yang masih bisa berlangsung; ikut dibatalkan saat skripsi dihentikan. */
const OPEN_SCHEDULE_STATUSES: GuidanceScheduleStatus[] = ['PENDING', 'RESCHEDULE_PROPOSED', 'CONFIRMED'];

/**
 * DCR-001 / ADR-019 / UC-05: ADMIN (prodi) menghentikan skripsi ACTIVE.
 * Satu transaksi: status CANCELLED (tahap tetap), satu baris ThesisStageHistory
 * THESIS_CANCELLED berisi alasan, dan jadwal terbuka dibatalkan beserta event-nya.
 * `updateMany` bersyarat `status: ACTIVE` membuat dua request bersamaan hanya
 * menghasilkan satu keberhasilan.
 */
export async function cancelThesis(user: AuthUser, id: string, body: CancelThesisBody) {
  const prisma = getPrismaClient();

  const cancelled = await prisma.$transaction(async (tx) => {
    const updated = await tx.thesis.updateMany({
      where: { id, status: 'ACTIVE' },
      data: { status: 'CANCELLED' },
    });
    if (updated.count === 0) return false;

    const now = new Date();
    const thesis = await tx.thesis.findUniqueOrThrow({ where: { id }, select: { currentStage: true } });
    await tx.thesisStageHistory.create({
      data: {
        thesisId: id,
        actorId: user.id,
        stage: thesis.currentStage,
        sourceEvent: 'THESIS_CANCELLED',
        note: body.reason,
        changedAt: now,
      },
    });

    const openSchedules = await tx.guidanceSchedule.findMany({
      where: { thesisId: id, status: { in: OPEN_SCHEDULE_STATUSES } },
      select: { id: true, status: true },
    });
    if (openSchedules.length > 0) {
      await tx.guidanceSchedule.updateMany({
        where: { id: { in: openSchedules.map((s) => s.id) } },
        data: { status: 'CANCELLED', proposedAt: null },
      });
      await tx.guidanceScheduleEvent.createMany({
        data: openSchedules.map((s) => ({
          scheduleId: s.id,
          actorId: user.id,
          eventType: 'CANCELLED',
          previousStatus: s.status,
          newStatus: 'CANCELLED',
          reason: `Skripsi dihentikan prodi: ${body.reason}`,
          createdAt: now,
        })),
      });
    }
    return true;
  });

  if (!cancelled) {
    const existing = await prisma.thesis.findUnique({ where: { id }, select: { status: true } });
    if (!existing) throw new AppError(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');
    assertThesisWritable(existing);
    // Tidak tercapai: status selain ACTIVE sudah ditolak di atas.
    throw new AppError(409, 'INVALID_STATE_TRANSITION', 'Skripsi tidak dapat dihentikan pada status ini');
  }

  return getThesisById(user, id);
}

// ---------------------------------------------------------------------------
// Dashboard peran (api-contract §4)
// ---------------------------------------------------------------------------

type StageCountRow = { currentStage: ThesisStage; _count: { _all: number } };
type SubmissionCountRow = { status: TitleSubmissionStatus; _count: { _all: number } };
type StatusCountRow = { status: ThesisStatus; _count: { _all: number } };

function fillStageCounts(rows: StageCountRow[]): Record<ThesisStage, number> {
  const counts = {} as Record<ThesisStage, number>;
  for (const stage of Object.values(ThesisStage)) counts[stage] = 0;
  for (const row of rows) counts[row.currentStage] = row._count._all;
  return counts;
}

function fillSubmissionCounts(rows: SubmissionCountRow[]): Record<TitleSubmissionStatus, number> {
  const counts = {} as Record<TitleSubmissionStatus, number>;
  for (const status of Object.values(TitleSubmissionStatus)) counts[status] = 0;
  for (const row of rows) counts[row.status] = row._count._all;
  return counts;
}

function fillStatusCounts(rows: StatusCountRow[]): Record<ThesisStatus, number> {
  const counts = {} as Record<ThesisStatus, number>;
  for (const status of Object.values(ThesisStatus)) counts[status] = 0;
  for (const row of rows) counts[row.status] = row._count._all;
  return counts;
}

/** Jadwal mendatang: status aktif + waktu belum lewat, maksimum 5 terdekat. */
const UPCOMING_STATUSES: GuidanceScheduleStatus[] = ['PENDING', 'RESCHEDULE_PROPOSED', 'CONFIRMED'];

async function findUpcomingSchedules(where: Prisma.GuidanceScheduleWhereInput) {
  return getPrismaClient().guidanceSchedule.findMany({
    where: { ...where, scheduledAt: { gte: new Date() }, status: { in: UPCOMING_STATUSES } },
    orderBy: { scheduledAt: 'asc' },
    take: 5,
    select: {
      id: true,
      scheduledAt: true,
      topic: true,
      status: true,
      thesis: { select: { id: true, title: true, student: { select: { id: true, name: true } } } },
    },
  });
}

export async function getDashboardSummary(user: AuthUser) {
  const prisma = getPrismaClient();
  const scope = thesisScope(user);

  if (user.role === 'ADMIN') {
    const [submissionRows, stageRows, statusRows, schedules] = await Promise.all([
      prisma.titleSubmission.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.thesis.groupBy({ by: ['currentStage'], _count: { _all: true } }),
      prisma.thesis.groupBy({ by: ['status'], _count: { _all: true } }),
      findUpcomingSchedules({}),
    ]);
    return {
      role: 'ADMIN' as const,
      titleSubmissions: fillSubmissionCounts(submissionRows),
      theses: fillStageCounts(stageRows),
      thesisStatuses: fillStatusCounts(statusRows),
      upcomingSchedules: schedules,
    };
  }

  if (user.role === 'DOSEN') {
    const [activeStudents, stageRows, schedules] = await Promise.all([
      // Skripsi COMPLETED tetap terlihat di `theses`, tapi tidak dihitung sebagai bimbingan aktif.
      prisma.thesis.count({ where: { AND: [scope, { status: 'ACTIVE' }] } }),
      prisma.thesis.groupBy({ by: ['currentStage'], where: scope, _count: { _all: true } }),
      findUpcomingSchedules({ thesis: scope }),
    ]);
    return {
      role: 'DOSEN' as const,
      activeStudents,
      theses: fillStageCounts(stageRows),
      upcomingSchedules: schedules,
    };
  }

  const [thesisRow, schedules] = await Promise.all([
    prisma.thesis.findFirst({
      where: scope,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: thesisListInclude,
    }),
    findUpcomingSchedules({ thesis: scope }),
  ]);
  return {
    role: 'MAHASISWA' as const,
    thesis: thesisRow ? toListItem(thesisRow) : null,
    upcomingSchedules: schedules,
  };
}
