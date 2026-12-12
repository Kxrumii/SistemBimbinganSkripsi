import { getPrismaClient } from '../../database/prisma.js';
import type { Prisma } from '../../generated/prisma/client.js';
import type { TitleSubmissionStatus, UserRole } from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/appError.js';
import { isUniqueViolationOn } from '../../utils/prismaErrors.js';
import { listMeta } from '../../utils/query.js';
import { ACTIVE_SUBMISSION_STATUSES, canTransitionSubmissionStatus } from './submission.state.js';
import type {
  CreateSubmissionBody,
  ReviewSubmissionBody,
  SubmissionListQuery,
  UpdateSubmissionBody,
  WithdrawSubmissionBody,
} from './submission.validation.js';

/**
 * Pengajuan dan persetujuan judul (SBS-07, UC-03, UC-11, UC-12).
 * Role sudah dibatasi `requireRole` di route. Scope: ADMIN melihat semua,
 * MAHASISWA hanya miliknya (`studentId` = user sesi), di luar scope dibalas 404.
 */

type AuthUser = { id: string; role: UserRole };
type Tx = Prisma.TransactionClient;

const OPEN_THESIS_STATUSES = ['ACTIVE', 'COMPLETED'] as const;

function scopeOf(user: AuthUser): Prisma.TitleSubmissionWhereInput {
  return user.role === 'ADMIN' ? {} : { studentId: user.id };
}

const listInclude = {
  student: { select: { id: true, name: true, email: true } },
  decisions: { orderBy: { createdAt: 'desc' } },
  thesis: { select: { id: true, currentStage: true, status: true } },
} satisfies Prisma.TitleSubmissionInclude;

/** Detail untuk ADMIN memuat aktor keputusan. Mahasiswa menerima keputusan tanpa data aktor. */
function detailInclude(user: AuthUser) {
  return {
    student: { select: { id: true, name: true, email: true } },
    decisions: {
      orderBy: { createdAt: 'desc' },
      ...(user.role === 'ADMIN' ? { include: { actor: { select: { id: true, name: true, role: true } } } } : {}),
    },
    thesis: { select: { id: true, currentStage: true, status: true } },
  } satisfies Prisma.TitleSubmissionInclude;
}

function notFound(): never {
  throw new AppError(404, 'NOT_FOUND', 'Pengajuan judul tidak ditemukan');
}

function invalidTransition(message: string): never {
  throw new AppError(409, 'INVALID_STATE_TRANSITION', message);
}

function thesisAlreadyExists(): never {
  throw new AppError(409, 'THESIS_ALREADY_EXISTS', 'Mahasiswa sudah memiliki skripsi yang aktif atau selesai');
}

/**
 * Kunci baris User mahasiswa agar pembuatan, pengiriman, dan persetujuan pengajuan
 * untuk mahasiswa yang sama berjalan bergantian, lalu tolak bila sudah punya skripsi
 * `ACTIVE`/`COMPLETED` (DCR-001). Index `Thesis_one_open_per_student` tetap jadi pengaman terakhir.
 */
async function lockStudentAndAssertNoOpenThesis(tx: Tx, studentId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${studentId}::uuid FOR UPDATE`;
  const openThesis = await tx.thesis.findFirst({
    where: { studentId, status: { in: [...OPEN_THESIS_STATUSES] } },
    select: { id: true },
  });
  if (openThesis) thesisAlreadyExists();
}

async function findDetail(user: AuthUser, id: string) {
  const row = await getPrismaClient().titleSubmission.findFirst({
    where: { id, ...scopeOf(user) },
    include: detailInclude(user),
  });
  if (!row) notFound();
  return row;
}

export async function listSubmissions(user: AuthUser, query: SubmissionListQuery) {
  const prisma = getPrismaClient();
  const where: Prisma.TitleSubmissionWhereInput = {
    ...scopeOf(user),
    ...(query.filters['status'] ? { status: query.filters['status'] as TitleSubmissionStatus } : {}),
    ...(query.createdAt ? { createdAt: query.createdAt } : {}),
    ...(query.q
      ? {
          OR: [
            { title: { contains: query.q, mode: 'insensitive' } },
            ...(user.role === 'ADMIN' ? [{ student: { name: { contains: query.q, mode: 'insensitive' as const } } }] : []),
          ],
        }
      : {}),
  };

  const [items, totalItems] = await Promise.all([
    prisma.titleSubmission.findMany({
      where,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: query.skip,
      take: query.take,
      include: listInclude,
    }),
    prisma.titleSubmission.count({ where }),
  ]);
  return { items, meta: listMeta(query, totalItems) };
}

export function getSubmission(user: AuthUser, id: string) {
  return findDetail(user, id);
}

/** UC-11: mahasiswa membuat pengajuan `DRAFT`. */
export async function createSubmission(user: AuthUser, body: CreateSubmissionBody) {
  const prisma = getPrismaClient();
  try {
    const created = await prisma.$transaction(async (tx) => {
      await lockStudentAndAssertNoOpenThesis(tx, user.id);
      return tx.titleSubmission.create({
        data: { studentId: user.id, title: body.title, abstract: body.abstract ?? null, status: 'DRAFT' },
        select: { id: true },
      });
    });
    return findDetail(user, created.id);
  } catch (err) {
    if (isUniqueViolationOn(err, 'TitleSubmission_one_active_per_student')) {
      throw new AppError(409, 'ACTIVE_SUBMISSION_EXISTS', 'Mahasiswa masih memiliki pengajuan judul yang aktif');
    }
    throw err;
  }
}

/** UC-11: ubah isi pengajuan, hanya selama `DRAFT`. */
export async function updateSubmission(user: AuthUser, id: string, body: UpdateSubmissionBody) {
  const prisma = getPrismaClient();
  const current = await prisma.titleSubmission.findFirst({
    where: { id, studentId: user.id },
    select: { status: true },
  });
  if (!current) notFound();
  if (current.status !== 'DRAFT') invalidTransition('Pengajuan hanya dapat diubah selama berstatus DRAFT');

  const updated = await prisma.titleSubmission.updateMany({
    where: { id, studentId: user.id, status: 'DRAFT' },
    data: {
      ...(body.title !== undefined ? { title: body.title } : {}),
      ...(body.abstract !== undefined ? { abstract: body.abstract } : {}),
    },
  });
  if (updated.count === 0) invalidTransition('Status pengajuan berubah sehingga isi tidak dapat diubah');
  return findDetail(user, id);
}

/** UC-11: `DRAFT → SUBMITTED`, mengisi `submittedAt`. */
export async function submitSubmission(user: AuthUser, id: string) {
  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    await lockStudentAndAssertNoOpenThesis(tx, user.id);
    const current = await tx.titleSubmission.findFirst({
      where: { id, studentId: user.id },
      select: { status: true },
    });
    if (!current) notFound();
    if (!canTransitionSubmissionStatus(current.status, 'SUBMITTED')) {
      invalidTransition('Hanya pengajuan berstatus DRAFT yang dapat dikirim');
    }
    const updated = await tx.titleSubmission.updateMany({
      where: { id, studentId: user.id, status: 'DRAFT' },
      data: { status: 'SUBMITTED', submittedAt: new Date() },
    });
    if (updated.count === 0) invalidTransition('Status pengajuan berubah sehingga tidak dapat dikirim');
  });
  return findDetail(user, id);
}

/** UC-11: status aktif → `WITHDRAWN` beserta satu `SubmissionDecision` (CLR-005). */
export async function withdrawSubmission(user: AuthUser, id: string, body: WithdrawSubmissionBody) {
  const prisma = getPrismaClient();
  await prisma.$transaction(async (tx) => {
    const current = await tx.titleSubmission.findFirst({
      where: { id, studentId: user.id },
      select: { status: true },
    });
    if (!current) notFound();
    if (!canTransitionSubmissionStatus(current.status, 'WITHDRAWN')) {
      invalidTransition('Pengajuan tidak dapat ditarik pada status saat ini');
    }
    const updated = await tx.titleSubmission.updateMany({
      where: { id, studentId: user.id, status: { in: [...ACTIVE_SUBMISSION_STATUSES] } },
      data: { status: 'WITHDRAWN' },
    });
    if (updated.count === 0) invalidTransition('Status pengajuan berubah sehingga tidak dapat ditarik');
    await tx.submissionDecision.create({
      data: { submissionId: id, actorId: user.id, decision: 'WITHDRAWN', note: body.note ?? null },
    });
  });
  return findDetail(user, id);
}

/** UC-03: admin menandai `SUBMITTED → UNDER_REVIEW`. */
export async function startReviewSubmission(user: AuthUser, id: string) {
  const prisma = getPrismaClient();
  const current = await prisma.titleSubmission.findUnique({ where: { id }, select: { status: true } });
  if (!current) notFound();
  if (!canTransitionSubmissionStatus(current.status, 'UNDER_REVIEW')) {
    invalidTransition('Hanya pengajuan berstatus SUBMITTED yang dapat mulai ditinjau');
  }
  const updated = await prisma.titleSubmission.updateMany({
    where: { id, status: 'SUBMITTED' },
    data: { status: 'UNDER_REVIEW' },
  });
  if (updated.count === 0) invalidTransition('Status pengajuan berubah sehingga peninjauan tidak dapat dimulai');
  return findDetail(user, id);
}

/**
 * UC-03: admin memutus pengajuan `UNDER_REVIEW` (CLR-012).
 * `APPROVED` membuat tepat satu Thesis + `ThesisStageHistory` (`TITLE_APPROVED`) dalam transaksi yang sama.
 */
export async function reviewSubmission(user: AuthUser, id: string, body: ReviewSubmissionBody) {
  const prisma = getPrismaClient();
  const current = await prisma.titleSubmission.findUnique({
    where: { id },
    select: { status: true, studentId: true, title: true },
  });
  if (!current) notFound();
  if (!canTransitionSubmissionStatus(current.status, body.decision)) {
    invalidTransition('Pengajuan harus berstatus UNDER_REVIEW sebelum diputuskan');
  }

  let thesisId: string | null = null;
  try {
    thesisId = await prisma.$transaction(async (tx) => {
      if (body.decision === 'APPROVED') {
        await lockStudentAndAssertNoOpenThesis(tx, current.studentId);
        // CLR-013: akun mahasiswa yang sudah dinonaktifkan tidak boleh mendapat skripsi ACTIVE.
        // Penolakan tetap boleh agar pengajuannya tidak menggantung.
        const student = await tx.user.findUniqueOrThrow({ where: { id: current.studentId }, select: { status: true } });
        if (student.status !== 'ACTIVE') invalidTransition('Akun mahasiswa sudah dinonaktifkan, pengajuan tidak dapat disetujui');
      }

      const updated = await tx.titleSubmission.updateMany({
        where: { id, status: 'UNDER_REVIEW' },
        data: { status: body.decision },
      });
      if (updated.count === 0) invalidTransition('Pengajuan sudah diproses atau statusnya telah berubah');

      await tx.submissionDecision.create({
        data: { submissionId: id, actorId: user.id, decision: body.decision, note: body.note ?? null },
      });
      if (body.decision !== 'APPROVED') return null;

      const thesis = await tx.thesis.create({
        data: {
          sourceSubmissionId: id,
          studentId: current.studentId,
          title: current.title,
          currentStage: 'TITLE_APPROVED',
          status: 'ACTIVE',
        },
        select: { id: true },
      });
      await tx.thesisStageHistory.create({
        data: {
          thesisId: thesis.id,
          actorId: user.id,
          stage: 'TITLE_APPROVED',
          sourceEvent: 'TITLE_APPROVED',
          note: body.note ?? null,
        },
      });
      return thesis.id;
    });
  } catch (err) {
    if (isUniqueViolationOn(err, 'Thesis_sourceSubmissionId_key')) invalidTransition('Pengajuan ini sudah diproses');
    if (isUniqueViolationOn(err, 'Thesis_one_open_per_student')) thesisAlreadyExists();
    throw err;
  }

  return { ...(await findDetail(user, id)), thesisId };
}
