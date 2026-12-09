import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { AppError, type AppErrorDetail } from '../../utils/appError.js';
import { listMeta } from '../../utils/query.js';
import { thesisScope } from '../../utils/scope.js';
import { assertThesisWritable } from '../../utils/thesisGuard.js';
import type {
  CreateLecturerNoteInput,
  LecturerNoteListQuery,
} from './lecturer-notes.validation.js';

export type LecturerNotesActor = {
  id: string;
  role: 'MAHASISWA' | 'DOSEN' | 'ADMIN';
};

/** Bentuk satu catatan, sama untuk item daftar dan respons `POST`. */
const noteSelect = {
  id: true,
  thesisId: true,
  authorId: true,
  content: true,
  revisionId: true,
  scheduleId: true,
  correctsNoteId: true,
  createdAt: true,
  author: { select: { name: true } },
  revision: {
    select: { id: true, versionNumber: true, originalFileName: true },
  },
  schedule: {
    select: { id: true, topic: true, scheduledAt: true },
  },
  correctsNote: {
    select: { id: true, content: true, createdAt: true },
  },
} satisfies Prisma.LecturerNoteSelect;

/** Pesan sama untuk tautan yang tidak ada maupun milik skripsi lain (api-contract §7). */
const FOREIGN_REFERENCE_MESSAGE = 'Tidak ditemukan pada skripsi ini';

export class LecturerNotesService {
  constructor(private readonly db: PrismaClient) {}

  async list(
    actor: LecturerNotesActor,
    thesisId: string,
    query: Pick<LecturerNoteListQuery, 'page' | 'pageSize' | 'skip' | 'take' | 'createdAt'>,
  ) {
    const thesis = await this.db.thesis.findFirst({
      where: { AND: [{ id: thesisId }, thesisScope(actor)] },
      select: { id: true },
    });

    if (!thesis) {
      throw new AppError(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');
    }

    const where: Prisma.LecturerNoteWhereInput = {
      thesisId,
      ...(query.createdAt ? { createdAt: query.createdAt } : {}),
    };

    const [notes, totalItems] = await Promise.all([
      this.db.lecturerNote.findMany({
        where,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
        skip: query.skip,
        take: query.take,
        select: noteSelect,
      }),
      this.db.lecturerNote.count({ where }),
    ]);

    return { data: notes, meta: listMeta(query, totalItems) };
  }

  async create(actor: LecturerNotesActor, thesisId: string, input: CreateLecturerNoteInput) {
    if (actor.role !== 'DOSEN') {
      throw new AppError(403, 'FORBIDDEN', 'Hanya dosen yang dapat menulis catatan');
    }

    const created = await this.db.$transaction(async (tx) => {
      // Kunci baris skripsi agar penggantian pembimbing atau penyelesaian skripsi
      // yang berjalan bersamaan menunggu sampai catatan selesai ditulis.
      await tx.$queryRaw`SELECT "id" FROM "Thesis" WHERE "id" = ${thesisId}::uuid FOR SHARE`;

      const thesis = await tx.thesis.findFirst({
        where: { AND: [{ id: thesisId }, thesisScope(actor)] },
        select: { id: true, status: true },
      });

      if (!thesis) {
        throw new AppError(404, 'NOT_FOUND', 'Skripsi tidak ditemukan');
      }

      assertThesisWritable(thesis);

      // Berurutan: query dalam satu transaksi memakai satu koneksi.
      const revision = input.revisionId
        ? await tx.revision.findFirst({ where: { id: input.revisionId, thesisId }, select: { id: true } })
        : null;
      const schedule = input.scheduleId
        ? await tx.guidanceSchedule.findFirst({ where: { id: input.scheduleId, thesisId }, select: { id: true } })
        : null;
      const original = input.correctsNoteId
        ? await tx.lecturerNote.findFirst({ where: { id: input.correctsNoteId, thesisId }, select: { id: true } })
        : null;

      const details: AppErrorDetail[] = [];
      if (input.revisionId && !revision) details.push({ field: 'revisionId', message: FOREIGN_REFERENCE_MESSAGE });
      if (input.scheduleId && !schedule) details.push({ field: 'scheduleId', message: FOREIGN_REFERENCE_MESSAGE });
      if (input.correctsNoteId && !original) {
        details.push({ field: 'correctsNoteId', message: FOREIGN_REFERENCE_MESSAGE });
      }

      if (details.length > 0) {
        throw new AppError(400, 'VALIDATION_ERROR', 'Tautan catatan tidak valid', details);
      }

      return tx.lecturerNote.create({
        data: {
          thesisId,
          authorId: actor.id,
          content: input.content,
          revisionId: input.revisionId ?? null,
          scheduleId: input.scheduleId ?? null,
          correctsNoteId: input.correctsNoteId ?? null,
        },
        select: { id: true },
      });
    });

    // Relasi dibaca setelah commit: di dalam transaksi Prisma menjalankan
    // query relasi secara paralel pada satu koneksi.
    return this.db.lecturerNote.findUniqueOrThrow({ where: { id: created.id }, select: noteSelect });
  }
}
