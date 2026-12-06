import type { PrismaClient, UserRole } from '../../generated/prisma/client.js';
import { AppError } from '../../utils/appError.js';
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
  parseDateRangeFilter,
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
  query: { from?: unknown; to?: unknown },
  actor: ActorContext,
): Promise<RevisionListItem[]> {
  const thesisId = assertValidUuid(rawThesisId, 'thesisId');
  const { from, to } = parseDateRangeFilter(query);

  // Akses baca tetap diizinkan untuk skripsi COMPLETED maupun CANCELLED.
  await assertThesisAccess(prisma, thesisId, actor);

  const uploadedAtFilter: { gte?: Date; lte?: Date } = {};
  if (from) {
    uploadedAtFilter.gte = from;
  }
  if (to) {
    uploadedAtFilter.lte = to;
  }

  return prisma.revision.findMany({
    where: {
      thesisId,
      ...(Object.keys(uploadedAtFilter).length > 0
        ? { uploadedAt: uploadedAtFilter }
        : {}),
    },
    orderBy: { versionNumber: 'desc' },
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
      // Baca status skripsi dalam transaksi agar pemeriksaan dan penulisan
      // menggunakan status yang konsisten.
      const thesis = await tx.thesis.findUnique({
        where: { id: thesisId },
        select: {
          id: true,
          studentId: true,
          status: true,
        },
      });

      if (!thesis) {
        throw new AppError(404, 'NOT_FOUND', 'Data skripsi tidak ditemukan');
      }

      if (actor.role !== 'MAHASISWA' || thesis.studentId !== actor.userId) {
        throw new AppError(404, 'NOT_FOUND', 'Data skripsi tidak ditemukan');
      }

      // Skripsi COMPLETED dan CANCELLED tidak boleh menerima penulisan.
      // Pemeriksaan ini harus terjadi sebelum berkas ditulis ke penyimpanan.
      assertThesisWritable(thesis);

      await savePrivateRevisionFile(uploadDir, storedFileName, file!.buffer);

      const latest = await tx.revision.findFirst({
        where: { thesisId },
        orderBy: { versionNumber: 'desc' },
        select: { versionNumber: true },
      });

      const nextVersionNumber = (latest?.versionNumber ?? 0) + 1;

      return tx.revision.create({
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
    });
  } catch (transactionError) {
    // Aman dipanggil juga jika guard menolak sebelum berkas ditulis.
    // Fungsi penghapusan menggunakan force sehingga file yang belum ada
    // tidak menyebabkan error.
    try {
      await deletePrivateRevisionFile(uploadDir, storedFileName);
    } catch (cleanupError) {
      throw new AggregateError(
        [transactionError, cleanupError],
        'Transaksi revisi gagal dan berkas sementara tidak berhasil dibersihkan.',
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

  // Unduhan tetap diizinkan untuk skripsi yang sudah final,
  // selama pengguna memiliki hak akses ke skripsi tersebut.
  await assertThesisAccess(prisma, revision.thesisId, actor);

  return revision;
}