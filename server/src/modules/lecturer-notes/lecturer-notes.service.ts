import type { Prisma, PrismaClient } from '../../generated/prisma/client.js';
import { AppError, type AppErrorDetail } from '../../utils/appError.js';
import { isUniqueViolationOn } from '../../utils/prismaErrors.js';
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

const ALREADY_CORRECTED_MESSAGE = 'Catatan ini sudah dikoreksi. Buat ralat atas koreksi terbarunya.';

type NoteRow = Prisma.LecturerNoteGetPayload<{ select: typeof noteSelect }>;

/** Ujung rantai koreksi (DCR-002): cukup untuk menampilkan penanda dan membuka form ralat. */
type LatestCorrection = Pick<NoteRow, 'id' | 'content' | 'createdAt' | 'revisionId' | 'scheduleId'>;

/**
 * Tambahkan `latestCorrection` pada setiap catatan: koreksi paling akhir di rantai
 * A -> B -> C (untuk A dan B nilainya C), atau `null` bila catatan belum dikoreksi.
 * Satu query rekursif untuk seluruh catatan di halaman, bukan satu query per catatan.
 */
async function withLatestCorrections(
  db: Pick<PrismaClient, '$queryRaw' | 'lecturerNote'>,
  notes: NoteRow[],
): Promise<(NoteRow & { latestCorrection: LatestCorrection | null })[]> {
  if (notes.length === 0) return [];
  const ids = notes.map((note) => note.id);
  const heads = await db.$queryRaw<{ root: string; id: string }[]>`
    WITH RECURSIVE chain AS (
      SELECT c."correctsNoteId" AS root, c."id", 1 AS depth
      FROM "LecturerNote" c
      WHERE c."correctsNoteId" = ANY(${ids}::uuid[])
      UNION ALL
      SELECT chain.root, c."id", chain.depth + 1
      FROM chain JOIN "LecturerNote" c ON c."correctsNoteId" = chain."id"
    )
    SELECT DISTINCT ON (root) root::text AS root, "id"::text AS id
    FROM chain
    ORDER BY root, depth DESC`;
  if (heads.length === 0) return notes.map((note) => ({ ...note, latestCorrection: null }));

  const latest = await db.lecturerNote.findMany({
    where: { id: { in: [...new Set(heads.map((head) => head.id))] } },
    select: { id: true, content: true, createdAt: true, revisionId: true, scheduleId: true },
  });
  const byId = new Map(latest.map((note) => [note.id, note]));
  const headOf = new Map(heads.map((head) => [head.root, byId.get(head.id) ?? null]));
  return notes.map((note) => ({ ...note, latestCorrection: headOf.get(note.id) ?? null }));
}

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

    return { data: await withLatestCorrections(this.db, notes), meta: listMeta(query, totalItems) };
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
        ? await tx.lecturerNote.findFirst({
            where: { id: input.correctsNoteId, thesisId },
            select: { id: true, correction: { select: { id: true } } },
          })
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

      // DCR-002: satu koreksi per catatan. Index unik menjaga request yang bersamaan.
      if (original?.correction) {
        throw new AppError(409, 'NOTE_ALREADY_CORRECTED', ALREADY_CORRECTED_MESSAGE);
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
    }).catch((err: unknown) => {
      if (isUniqueViolationOn(err, 'LecturerNote_correctsNoteId_key')) {
        throw new AppError(409, 'NOTE_ALREADY_CORRECTED', ALREADY_CORRECTED_MESSAGE);
      }
      throw err;
    });

    // Relasi dibaca setelah commit: di dalam transaksi Prisma menjalankan
    // query relasi secara paralel pada satu koneksi.
    const note = await this.db.lecturerNote.findUniqueOrThrow({ where: { id: created.id }, select: noteSelect });
    return { ...note, latestCorrection: null };
  }
}
