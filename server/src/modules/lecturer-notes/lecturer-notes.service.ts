import type { PrismaClient } from '../../generated/prisma/client.js';
import type { ThesisStatus } from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/appError.js';
import { thesisScope } from '../../utils/scope.js';
import { assertThesisWritable } from '../../utils/thesisGuard.js';
import { listMeta, type ListQuery } from '../../utils/query.js';

export type LecturerNotesActor = {
  id: string;
  role: 'MAHASISWA' | 'DOSEN' | 'ADMIN';
};

export type LecturerNotesListInput = Pick<
  ListQuery,
  'page' | 'pageSize' | 'skip' | 'take'
> & {
  from?: Date;
  to?: Date;
};

export class LecturerNotesService {
  constructor(private readonly db: PrismaClient) {}

  async list(
    actor: LecturerNotesActor,
    thesisId: string,
    input: LecturerNotesListInput,
  ) {
    if (input.from && input.to && input.from > input.to) {
      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Tanggal awal tidak boleh melewati tanggal akhir',
      );
    }

    const thesis = await this.db.thesis.findFirst({
      where: {
        AND: [
          { id: thesisId },
          thesisScope(actor),
        ],
      },
      select: { id: true },
    });

    if (!thesis) {
      throw new AppError(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');
    }

    const where = {
      thesisId,
      ...(input.from || input.to
        ? {
            createdAt: {
              ...(input.from ? { gte: input.from } : {}),
              ...(input.to ? { lte: input.to } : {}),
            },
          }
        : {}),
    };

    const [notes, totalItems] = await Promise.all([
      this.db.lecturerNote.findMany({
        where,
        orderBy: [
          { createdAt: 'desc' },
          { id: 'asc' },
        ],
        skip: input.skip,
        take: input.take,
        select: {
          id: true,
          thesisId: true,
          authorId: true,
          content: true,
          revisionId: true,
          scheduleId: true,
          correctsNoteId: true,
          createdAt: true,
          author: {
            select: { name: true },
          },
          revision: {
            select: {
              id: true,
              versionNumber: true,
              originalFileName: true,
            },
          },
          schedule: {
            select: {
              id: true,
              topic: true,
              scheduledAt: true,
            },
          },
          correctsNote: {
            select: {
              id: true,
              content: true,
              createdAt: true,
            },
          },
        },
      }),
      this.db.lecturerNote.count({ where }),
    ]);

    return {
      data: notes,
      meta: listMeta(input, totalItems),
    };
  }

  async create(
    actor: LecturerNotesActor,
    thesisId: string,
    input: {
      content: string;
      revisionId?: string;
      scheduleId?: string;
      correctsNoteId?: string;
    },
  ) {
    if (actor.role !== 'DOSEN') {
      throw new AppError(403, 'FORBIDDEN', 'Hanya dosen yang dapat menulis catatan');
    }

    return this.db.$transaction(async (tx) => {
      const thesis = await tx.thesis.findFirst({
        where: {
          AND: [
            { id: thesisId },
            thesisScope(actor),
          ],
        },
        select: {
          id: true,
          status: true,
        },
      });

      if (!thesis) {
        throw new AppError(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');
      }

      assertThesisWritable({ status: thesis.status as ThesisStatus });

      if (input.revisionId) {
        const revision = await tx.revision.findFirst({
          where: {
            id: input.revisionId,
            thesisId,
          },
          select: { id: true },
        });

        if (!revision) {
          throw new AppError(404, 'NOT_FOUND', 'Revisi tidak ditemukan pada skripsi ini');
        }
      }

      if (input.scheduleId) {
        const schedule = await tx.guidanceSchedule.findFirst({
          where: {
            id: input.scheduleId,
            thesisId,
          },
          select: { id: true },
        });

        if (!schedule) {
          throw new AppError(404, 'NOT_FOUND', 'Jadwal tidak ditemukan pada skripsi ini');
        }
      }

      if (input.correctsNoteId) {
        const original = await tx.lecturerNote.findFirst({
          where: {
            id: input.correctsNoteId,
            thesisId,
          },
          select: { id: true },
        });

        if (!original) {
          throw new AppError(404, 'NOT_FOUND', 'Catatan yang dikoreksi tidak ditemukan pada skripsi ini');
        }
      }

      return tx.lecturerNote.create({
        data: {
          thesisId,
          authorId: actor.id,
          content: input.content,
          ...(input.revisionId ? { revisionId: input.revisionId } : {}),
          ...(input.scheduleId ? { scheduleId: input.scheduleId } : {}),
          ...(input.correctsNoteId ? { correctsNoteId: input.correctsNoteId } : {}),
        },
        select: {
          id: true,
          thesisId: true,
          authorId: true,
          content: true,
          revisionId: true,
          scheduleId: true,
          correctsNoteId: true,
          createdAt: true,
          author: {
            select: { name: true },
          },
        },
      });
    });
  }
}
