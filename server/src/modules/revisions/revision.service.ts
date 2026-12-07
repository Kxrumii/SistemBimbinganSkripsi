import type { PrismaClient, UserRole } from '../../generated/prisma/client.js';
import { AppError } from '../../utils/appError.js';
import { listMeta, type ListQuery } from '../../utils/query.js';
import { isUniqueViolationOn } from '../../utils/prismaErrors.js';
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
  assertValidUuid,
  parseSummaryOfChanges,
  validateRevisionFile,
} from './revision.validation.js';

export interface ActorContext {
  userId: string;
  role: UserRole;
}

async function assertThesisAccess(
  prisma: PrismaClient,
  thesisId: string,
  actor: ActorContext,
): Promise<{ id: string; studentId: string }> {
  const thesis = await prisma.thesis.findUnique({
    where: { id: thesisId },
    select: {
      id: true,
      studentId: true,
      supervisorAssignments: {
        where: { endedAt: null },
        select: { supervisorId: true },
      },
    },
  });

  if (!thesis) {
    throw new AppError(404, 'NOT_FOUND', 'Data skripsi tidak ditemukan');
  }

  if (actor.role === 'ADMIN') {
    return { id: thesis.id, studentId: thesis.studentId };
  }

  const isStudentOwner =
    actor.role === 'MAHASISWA' && thesis.studentId === actor.userId;
  const isActiveSupervisor =
    actor.role === 'DOSEN' &&
    thesis.supervisorAssignments.some((item) => item.supervisorId === actor.userId);

  if (!isStudentOwner && !isActiveSupervisor) {
    throw new AppError(404, 'NOT_FOUND', 'Data skripsi tidak ditemukan');
  }

  return { id: thesis.id, studentId: thesis.studentId };
}

export async function listRevisionsByThesis(
  prisma: PrismaClient,
  rawThesisId: string,
  query: ListQuery,
  actor: ActorContext,
) {
  const thesisId = assertValidUuid(rawThesisId, 'thesisId');

  // Akses baca tetap diizinkan untuk skripsi COMPLETED maupun CANCELLED.
  await assertThesisAccess(prisma, thesisId, actor);

  const from = query.dates.from;
  const to = query.dates.to;

  if (from && to && from > to) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Parameter from tidak boleh lebih besar dari to',
    );
  }

  const uploadedAtFilter: { gte?: Date; lte?: Date } = {};
  if (from) uploadedAtFilter.gte = from;
  if (to) uploadedAtFilter.lte = to;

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
      select: {
        id: true,
        thesisId: true,
        uploadedById: true,
        versionNumber: true,
        originalFileName: true,
        mimeType: true,
        fileSizeBytes: true,
        summaryOfChanges: true,
        uploadedAt: true,
      },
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
  rawThesisId: string,
  rawSummaryOfChanges: unknown,
  file: RevisionUploadInputFile | undefined,
  actor: ActorContext,
): Promise<RevisionListItem> {
  const thesisId = assertValidUuid(rawThesisId, 'thesisId');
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

      const thesis = await tx.thesis.findUnique({
        where: { id: thesisId },
        select: {
          id: true,
          studentId: true,
          status: true,
          currentStage: true,
          supervisorAssignments: {
            where: { endedAt: null },
            select: { id: true },
          },
        },
      });

      if (!thesis) {
        throw new AppError(404, 'NOT_FOUND', 'Data skripsi tidak ditemukan');
      }

      if (actor.role !== 'MAHASISWA' || thesis.studentId !== actor.userId) {
        throw new AppError(404, 'NOT_FOUND', 'Data skripsi tidak ditemukan');
      }

      // Jangan menulis berkas jika skripsi sudah final.
      assertThesisWritable(thesis);

      // Upload revisi hanya boleh dilakukan jika ada pembimbing aktif.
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

      const isFirstRevision = latest === null;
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
        select: {
          id: true,
          thesisId: true,
          uploadedById: true,
          versionNumber: true,
          originalFileName: true,
          mimeType: true,
          fileSizeBytes: true,
          summaryOfChanges: true,
          uploadedAt: true,
        },
      });

      // Hanya upload pertama yang mencatat perpindahan tahap.
      // Pembuatan revisi dan riwayat tahap berada dalam transaksi yang sama.
      if (isFirstRevision) {
        if (thesis.currentStage !== 'REVISION_IN_PROGRESS') {
          await tx.thesis.update({
            where: { id: thesisId },
            data: { currentStage: 'REVISION_IN_PROGRESS' },
          });
        }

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
  rawRevisionId: string,
  actor: ActorContext,
): Promise<RevisionDownloadMeta> {
  const revisionId = assertValidUuid(rawRevisionId, 'revisionId');

  const revision = await prisma.revision.findUnique({
    where: { id: revisionId },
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

  // Unduhan tetap diizinkan untuk skripsi final jika pengguna berhak mengakses.
  await assertThesisAccess(prisma, revision.thesisId, actor);

  return revision;
}
