import type { PrismaClient, ThesisStage, UserRole } from '../../generated/prisma/client.js';
import { AppError } from '../../utils/appError.js';
import { listMeta, type ListQuery } from '../../utils/query.js';
import { isUniqueViolationOn } from '../../utils/prismaErrors.js';
import { thesisScope } from '../../utils/scope.js';
import { assertThesisWritable } from '../../utils/thesisGuard.js';
import {
  deletePrivateRevisionFile,
  generateStoredRevisionFileName,
  savePrivateRevisionFile,
} from './revision.storage.js';
import type {
  RevisionDownloadMeta,
  RevisionListItem,
  RevisionUploadInputFile,
} from './revision.types.js';
import {
  parseSummaryOfChanges,
  validateRevisionFile,
} from './revision.validation.js';

export interface ActorContext {
  userId: string;
  role: UserRole;
}

// Tahap di bawah REVISION_IN_PROGRESS. Upload revisi hanya memajukan tahap,
// tidak pernah memundurkannya (CLR-002).
const STAGES_BEFORE_REVISION: ThesisStage[] = [
  'TITLE_APPROVED',
  'SUPERVISOR_ASSIGNED',
  'GUIDANCE_IN_PROGRESS',
];

const REVISION_METADATA_SELECT = {
  id: true,
  thesisId: true,
  uploadedById: true,
  versionNumber: true,
  originalFileName: true,
  mimeType: true,
  fileSizeBytes: true,
  summaryOfChanges: true,
  uploadedAt: true,
} as const;

function scopeOf(actor: ActorContext) {
  return thesisScope({ id: actor.userId, role: actor.role });
}

/**
 * Skripsi di luar scope pengguna dibalas 404, sama seperti skripsi yang tidak
 * ada (RBAC-07). Scope memakai helper bersama `thesisScope`.
 */
async function assertThesisInScope(
  prisma: PrismaClient,
  thesisId: string,
  actor: ActorContext,
): Promise<void> {
  const thesis = await prisma.thesis.findFirst({
    where: { id: thesisId, ...scopeOf(actor) },
    select: { id: true },
  });

  if (!thesis) {
    throw new AppError(404, 'NOT_FOUND', 'Data skripsi tidak ditemukan');
  }
}

export async function listRevisionsByThesis(
  prisma: PrismaClient,
  thesisId: string,
  query: ListQuery,
  actor: ActorContext,
) {
  // Akses baca tetap diizinkan untuk skripsi COMPLETED maupun CANCELLED.
  await assertThesisInScope(prisma, thesisId, actor);

  const uploadedAtFilter: { gte?: Date; lte?: Date } = {};
  if (query.dates.from) uploadedAtFilter.gte = query.dates.from;
  if (query.dates.to) uploadedAtFilter.lte = query.dates.to;

  const where = {
    thesisId,
    ...(Object.keys(uploadedAtFilter).length > 0
      ? { uploadedAt: uploadedAtFilter }
      : {}),
  };

  const [items, totalItems] = await Promise.all([
    prisma.revision.findMany({
      where,
      orderBy: { versionNumber: 'desc' },
      skip: query.skip,
      take: query.take,
      select: REVISION_METADATA_SELECT,
    }),
    prisma.revision.count({ where }),
  ]);

  return {
    items,
    meta: listMeta(query, totalItems),
  };
}

export async function uploadThesisRevision(
  prisma: PrismaClient,
  uploadDir: string,
  thesisId: string,
  rawSummaryOfChanges: unknown,
  file: RevisionUploadInputFile | undefined,
  actor: ActorContext,
): Promise<RevisionListItem> {
  if (actor.role !== 'MAHASISWA') {
    throw new AppError(403, 'FORBIDDEN', 'Hanya mahasiswa pemilik skripsi yang dapat mengunggah revisi');
  }

  // Scope diperiksa sebelum isi berkas, agar skripsi milik orang lain selalu
  // dibalas 404 apa pun berkas yang dikirim.
  await assertThesisInScope(prisma, thesisId, actor);

  const summaryOfChanges = parseSummaryOfChanges(rawSummaryOfChanges);
  const validatedFile = validateRevisionFile(file);
  const storedFileName = generateStoredRevisionFileName(validatedFile.ext);

  try {
    return await prisma.$transaction(async (tx) => {
      // Kunci baris skripsi agar upload bersamaan untuk skripsi yang sama
      // menunggu satu sama lain sebelum menghitung nomor versi.
      await tx.$queryRaw`
        SELECT "id"
        FROM "Thesis"
        WHERE "id" = ${thesisId}::uuid
        FOR UPDATE
      `;

      const thesis = await tx.thesis.findFirst({
        where: { id: thesisId, ...scopeOf(actor) },
        select: {
          id: true,
          status: true,
          supervisorAssignments: {
            where: { endedAt: null },
            select: { id: true },
          },
        },
      });

      if (!thesis) {
        throw new AppError(404, 'NOT_FOUND', 'Data skripsi tidak ditemukan');
      }

      // Jangan menulis berkas jika skripsi sudah final (DCR-001).
      assertThesisWritable(thesis);

      // Upload revisi hanya boleh dilakukan jika ada pembimbing aktif (CLR-002).
      if (thesis.supervisorAssignments.length === 0) {
        throw new AppError(
          409,
          'SUPERVISOR_REQUIRED',
          'Skripsi belum memiliki pembimbing aktif',
        );
      }

      // Perhitungan versi dilakukan setelah baris Thesis terkunci.
      const latest = await tx.revision.findFirst({
        where: { thesisId },
        orderBy: { versionNumber: 'desc' },
        select: { versionNumber: true },
      });

      const nextVersionNumber = (latest?.versionNumber ?? 0) + 1;

      // Berkas baru ditulis setelah seluruh pemeriksaan akses dan status lolos.
      await savePrivateRevisionFile(uploadDir, storedFileName, file!.buffer);

      const revision = await tx.revision.create({
        data: {
          thesisId,
          uploadedById: actor.userId,
          versionNumber: nextVersionNumber,
          originalFileName: validatedFile.sanitizedOriginalName,
          storedFileName,
          mimeType: validatedFile.mimeType,
          fileSizeBytes: file!.size,
          summaryOfChanges,
        },
        select: REVISION_METADATA_SELECT,
      });

      // Upload pertama memajukan tahap ke REVISION_IN_PROGRESS. Histori hanya
      // dicatat bila tahap benar-benar maju (CLR-002), dalam transaksi yang sama.
      if (latest === null) {
        const advanced = await tx.thesis.updateMany({
          where: { id: thesisId, currentStage: { in: STAGES_BEFORE_REVISION } },
          data: { currentStage: 'REVISION_IN_PROGRESS' },
        });

        if (advanced.count > 0) {
          await tx.thesisStageHistory.create({
            data: {
              thesisId,
              actorId: actor.userId,
              stage: 'REVISION_IN_PROGRESS',
              sourceEvent: 'FIRST_REVISION_UPLOADED',
              note: null,
            },
          });
        }
      }

      return revision;
    });
  } catch (transactionError) {
    // Jika transaksi gagal setelah file ditulis, hapus file sementara.
    try {
      await deletePrivateRevisionFile(uploadDir, storedFileName);
    } catch (cleanupError) {
      throw new AggregateError(
        [transactionError, cleanupError],
        'Transaksi revisi gagal dan berkas sementara tidak berhasil dibersihkan.',
      );
    }

    // Perlindungan tambahan jika terjadi benturan unique constraint versi.
    if (
      isUniqueViolationOn(
        transactionError,
        'Revision_thesisId_versionNumber_key',
      )
    ) {
      throw new AppError(
        409,
        'INVALID_STATE_TRANSITION',
        'Nomor versi revisi bertabrakan. Silakan ulangi upload.',
      );
    }

    throw transactionError;
  }
}

export async function getRevisionDownloadMeta(
  prisma: PrismaClient,
  revisionId: string,
  actor: ActorContext,
): Promise<RevisionDownloadMeta> {
  // Unduhan tetap diizinkan untuk skripsi final jika pengguna berhak mengakses.
  const revision = await prisma.revision.findFirst({
    where: { id: revisionId, thesis: scopeOf(actor) },
    select: {
      id: true,
      thesisId: true,
      originalFileName: true,
      storedFileName: true,
      mimeType: true,
      fileSizeBytes: true,
    },
  });

  if (!revision) {
    throw new AppError(404, 'NOT_FOUND', 'Berkas revisi tidak ditemukan');
  }

  return revision;
}
