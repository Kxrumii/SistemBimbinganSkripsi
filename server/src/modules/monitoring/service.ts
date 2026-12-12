import { getPrismaClient } from '../../database/prisma.js';
import { Prisma } from '../../generated/prisma/client.js';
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

/** CLR-009 (juknis C.6.b): skripsi ACTIVE tanpa aktivitas mahasiswa selama 30 hari ditandai. */
export const INACTIVITY_DAYS = 30;
/** CLR-009 / CLR-010 (juknis D.4): bimbingan minimal 8 kali. Indikator, bukan aturan pemblokiran. */
export const MIN_GUIDANCE_SESSIONS = 8;
/** CLR-010: batas pengaman jumlah sesi yang dimuat ke satu kartu bimbingan. */
export const GUIDANCE_CARD_LIMIT = 100;

const DAY_MS = 86_400_000;

export function inactivityCutoff(now: Date = new Date()): Date {
  return new Date(now.getTime() - INACTIVITY_DAYS * DAY_MS);
}

/**
 * Skripsi ACTIVE tanpa satu pun aktivitas sejak `cutoff` (CLR-009). Aktivitas =
 * pembuatan skripsi, riwayat tahap, event jadwal, dan upload revisi; catatan
 * dosen tidak dihitung. Setara dengan `lastActivityAt < cutoff` di `loadActivity`.
 */
function inactiveWhere(cutoff: Date): Prisma.ThesisWhereInput {
  return {
    status: 'ACTIVE',
    createdAt: { lt: cutoff },
    stageHistories: { none: { changedAt: { gte: cutoff } } },
    guidanceSchedules: { none: { events: { some: { createdAt: { gte: cutoff } } } } },
    revisions: { none: { uploadedAt: { gte: cutoff } } },
  };
}

interface ActivityInfo {
  lastActivityAt: Date;
  completedGuidanceSchedules: number;
}

/**
 * Aktivitas terakhir dan jumlah sesi selesai untuk sekumpulan skripsi (satu
 * halaman daftar). Satu query agregat ter-parameterisasi + satu groupBy.
 */
async function loadActivity(ids: string[]): Promise<Map<string, ActivityInfo>> {
  const result = new Map<string, ActivityInfo>();
  if (ids.length === 0) return result;
  const prisma = getPrismaClient();
  const idList = Prisma.join(ids.map((id) => Prisma.sql`${id}::uuid`));
  const [activityRows, completedRows] = await Promise.all([
    prisma.$queryRaw<Array<{ id: string; lastActivityAt: Date }>>`
      SELECT t."id"::text AS "id",
        GREATEST(
          t."createdAt",
          (SELECT MAX(h."changedAt") FROM "ThesisStageHistory" h WHERE h."thesisId" = t."id"),
          (SELECT MAX(e."createdAt") FROM "GuidanceScheduleEvent" e
             JOIN "GuidanceSchedule" s ON s."id" = e."scheduleId" WHERE s."thesisId" = t."id"),
          (SELECT MAX(r."uploadedAt") FROM "Revision" r WHERE r."thesisId" = t."id")
        ) AS "lastActivityAt"
      FROM "Thesis" t
      WHERE t."id" IN (${idList})`,
    prisma.guidanceSchedule.groupBy({
      by: ['thesisId'],
      where: { thesisId: { in: ids }, status: 'COMPLETED' },
      _count: { _all: true },
    }),
  ]);
  const completed = new Map(completedRows.map((row) => [row.thesisId, row._count._all]));
  for (const row of activityRows) {
    result.set(row.id, { lastActivityAt: row.lastActivityAt, completedGuidanceSchedules: completed.get(row.id) ?? 0 });
  }
  return result;
}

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
  /** CLR-009: aktivitas mahasiswa terakhir; `isInactive` hanya untuk skripsi ACTIVE. */
  lastActivityAt: Date;
  isInactive: boolean;
  /** CLR-009: jumlah jadwal COMPLETED, ditampilkan terhadap MIN_GUIDANCE_SESSIONS. */
  completedGuidanceSchedules: number;
}

function toListItem(row: ThesisListRow, info: ActivityInfo | undefined, cutoff: Date): ThesisListItem {
  const lastActivityAt = info?.lastActivityAt ?? row.createdAt;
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
    lastActivityAt,
    isInactive: row.status === 'ACTIVE' && lastActivityAt < cutoff,
    completedGuidanceSchedules: info?.completedGuidanceSchedules ?? 0,
  };
}

async function toListItems(rows: ThesisListRow[], cutoff: Date): Promise<ThesisListItem[]> {
  const info = await loadActivity(rows.map((row) => row.id));
  return rows.map((row) => toListItem(row, info.get(row.id), cutoff));
}

function toDetail(row: ThesisDetailRow, user: AuthUser, info: ActivityInfo | undefined, cutoff: Date) {
  const assignment = row.supervisorAssignments[0];
  const { decisions: _decisions, ...sourceSubmission } = row.sourceSubmission;
  const listItem = toListItem(row, info, cutoff);
  return {
    ...listItem,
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
      completedGuidanceSchedules: listItem.completedGuidanceSchedules,
      lecturerNotes: row._count.lecturerNotes,
    },
  };
}

/** Scope + filter; scope selalu menjadi bagian WHERE (diterapkan sebelum filter). */
function buildThesisWhere(user: AuthUser, query: ListQuery, cutoff: Date): Prisma.ThesisWhereInput {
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

  // CLR-009: allowlist parser hanya menerima `true`.
  if (query.filters.inactive === 'true') clauses.push(inactiveWhere(cutoff));

  return { AND: clauses };
}

export async function listTheses(user: AuthUser, query: ListQuery) {
  const prisma = getPrismaClient();
  const cutoff = inactivityCutoff();
  const where = buildThesisWhere(user, query, cutoff);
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
  return { items: await toListItems(rows, cutoff), meta: listMeta(query, totalItems) };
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
  const info = await loadActivity([row.id]);
  return toDetail(row, user, info.get(row.id), inactivityCutoff());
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
  const cutoff = inactivityCutoff();

  if (user.role === 'ADMIN') {
    const [submissionRows, stageRows, statusRows, inactiveTheses, schedules] = await Promise.all([
      prisma.titleSubmission.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.thesis.groupBy({ by: ['currentStage'], _count: { _all: true } }),
      prisma.thesis.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.thesis.count({ where: inactiveWhere(cutoff) }),
      findUpcomingSchedules({}),
    ]);
    return {
      role: 'ADMIN' as const,
      titleSubmissions: fillSubmissionCounts(submissionRows),
      theses: fillStageCounts(stageRows),
      thesisStatuses: fillStatusCounts(statusRows),
      inactiveTheses,
      upcomingSchedules: schedules,
    };
  }

  if (user.role === 'DOSEN') {
    const [activeStudents, inactiveStudents, stageRows, schedules] = await Promise.all([
      // Skripsi COMPLETED tetap terlihat di `theses`, tapi tidak dihitung sebagai bimbingan aktif.
      prisma.thesis.count({ where: { AND: [scope, { status: 'ACTIVE' }] } }),
      prisma.thesis.count({ where: { AND: [scope, inactiveWhere(cutoff)] } }),
      prisma.thesis.groupBy({ by: ['currentStage'], where: scope, _count: { _all: true } }),
      findUpcomingSchedules({ thesis: scope }),
    ]);
    return {
      role: 'DOSEN' as const,
      activeStudents,
      inactiveStudents,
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
    thesis: thesisRow ? (await toListItems([thesisRow], cutoff))[0] : null,
    upcomingSchedules: schedules,
  };
}

// ---------------------------------------------------------------------------
// Kartu bimbingan (CLR-010, juknis C.6.a dan D.4)
// ---------------------------------------------------------------------------

const guidanceCardNoteSelect = {
  id: true,
  content: true,
  createdAt: true,
  correctsNoteId: true,
  author: { select: { id: true, name: true } },
} satisfies Prisma.LecturerNoteSelect;

type GuidanceCardNote = Prisma.LecturerNoteGetPayload<{ select: typeof guidanceCardNoteSelect }>;

/**
 * Catatan per sesi untuk kartu: catatan yang tertaut ke sesi, ditambah koreksi atas
 * catatan tersebut walaupun koreksinya tidak menautkan sesi (koreksi berantai ikut).
 * Koreksi yang menautkan sesi lain tetap berada di sesi yang ditautkannya.
 */
function attachCorrectionsToSessions(
  sessions: { id: string; notes: GuidanceCardNote[] }[],
  corrections: (GuidanceCardNote & { scheduleId: string | null })[],
): Map<string, GuidanceCardNote[]> {
  const result = new Map<string, GuidanceCardNote[]>();
  const sessionOfNote = new Map<string, string>();
  for (const session of sessions) {
    result.set(session.id, [...session.notes]);
    for (const note of session.notes) sessionOfNote.set(note.id, session.id);
  }
  // Urut waktu, sehingga koreksi atas koreksi menemukan sesi koreksi sebelumnya.
  for (const { scheduleId, ...correction } of corrections) {
    if (scheduleId !== null || sessionOfNote.has(correction.id)) continue;
    const sessionId = correction.correctsNoteId ? sessionOfNote.get(correction.correctsNoteId) : undefined;
    if (!sessionId) continue;
    result.get(sessionId)!.push(correction);
    sessionOfNote.set(correction.id, sessionId);
  }
  for (const notes of result.values()) {
    notes.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime() || a.id.localeCompare(b.id));
  }
  return result;
}

/**
 * Rekap sesi bimbingan COMPLETED untuk dicetak. Scope sama dengan detail
 * skripsi (di luar scope → 404). Pembimbing yang ditampilkan adalah yang
 * aktif, atau yang terakhir bila skripsi tidak lagi punya pembimbing aktif.
 */
export async function getGuidanceCard(user: AuthUser, id: string) {
  const prisma = getPrismaClient();
  const row = await prisma.thesis.findFirst({
    where: { id, ...thesisScope(user) },
    select: {
      id: true,
      title: true,
      status: true,
      currentStage: true,
      student: { select: { id: true, name: true, identityNumber: true } },
      supervisorAssignments: {
        orderBy: [{ endedAt: { sort: 'desc', nulls: 'first' } }, { assignedAt: 'desc' }],
        take: 1,
        select: {
          assignedAt: true,
          endedAt: true,
          supervisor: { select: { id: true, name: true, identityNumber: true } },
        },
      },
      guidanceSchedules: {
        where: { status: 'COMPLETED' },
        orderBy: [{ scheduledAt: 'asc' }, { id: 'asc' }],
        take: GUIDANCE_CARD_LIMIT,
        select: {
          id: true,
          scheduledAt: true,
          topic: true,
          locationOrLink: true,
          events: {
            where: { eventType: 'COMPLETED' },
            orderBy: { createdAt: 'desc' },
            take: 1,
            select: { createdAt: true, actor: { select: { id: true, name: true } } },
          },
          lecturerNotes: {
            orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
            select: guidanceCardNoteSelect,
          },
        },
      },
      _count: { select: { guidanceSchedules: { where: { status: 'COMPLETED' } } } },
    },
  });
  if (!row) throw new AppError(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');

  const corrections = await prisma.lecturerNote.findMany({
    where: { thesisId: row.id, correctsNoteId: { not: null } },
    orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
    select: { ...guidanceCardNoteSelect, scheduleId: true },
  });
  const notesBySession = attachCorrectionsToSessions(
    row.guidanceSchedules.map((schedule) => ({ id: schedule.id, notes: schedule.lecturerNotes })),
    corrections,
  );

  const assignment = row.supervisorAssignments[0];
  const completed = row._count.guidanceSchedules;
  return {
    thesis: { id: row.id, title: row.title, status: row.status, currentStage: row.currentStage },
    student: row.student,
    supervisor: assignment
      ? {
          ...assignment.supervisor,
          assignedAt: assignment.assignedAt,
          endedAt: assignment.endedAt,
          isActive: assignment.endedAt === null,
        }
      : null,
    sessions: row.guidanceSchedules.map((schedule, index) => {
      const completion = schedule.events[0];
      return {
        number: index + 1,
        id: schedule.id,
        scheduledAt: schedule.scheduledAt,
        topic: schedule.topic,
        locationOrLink: schedule.locationOrLink,
        completedAt: completion?.createdAt ?? null,
        completedBy: completion?.actor ?? null,
        notes: notesBySession.get(schedule.id) ?? [],
      };
    }),
    summary: { completed, minimum: MIN_GUIDANCE_SESSIONS, fulfilled: completed >= MIN_GUIDANCE_SESSIONS },
    truncated: completed > row.guidanceSchedules.length,
    generatedAt: new Date(),
  };
}
