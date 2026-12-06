import { z } from 'zod';
import { TitleSubmissionStatus } from '../../generated/prisma/enums.js';
import { AppError } from '../../utils/appError.js';
import { parseListQuery, type ListQuery, type ListQuerySpec } from '../../utils/query.js';

/** Parameter path `:id`: UUID wajib (api-contract §1: ID tidak valid → 400). */
export const idParamSchema = z.object({ id: z.uuid({ error: 'Harus berupa UUID' }) });

/** `null`, string kosong, atau berisi spasi dianggap tidak dikirim. */
const blankToUndefined = (value: unknown) =>
  value === null || (typeof value === 'string' && value.trim() === '') ? undefined : value;

/** `title` 10–255 karakter (api-contract §3). */
const titleSchema = z
  .string({ error: 'Judul wajib diisi' })
  .trim()
  .min(10, 'Judul minimal 10 karakter')
  .max(255, 'Judul maksimal 255 karakter');

/** `abstract` opsional, maks 5.000 karakter. String kosong atau `null` berarti abstrak dikosongkan. */
const abstractSchema = z.preprocess(
  (value) => (typeof value === 'string' && value.trim() === '' ? null : value),
  z.string({ error: 'Abstrak harus berupa teks' }).trim().max(5000, 'Abstrak maksimal 5.000 karakter').nullable(),
);

/** Catatan keputusan atau penarikan, maks 500 karakter (setara alasan penghentian DCR-001). */
const noteSchema = z.preprocess(
  blankToUndefined,
  z.string({ error: 'Catatan harus berupa teks' }).trim().max(500, 'Catatan maksimal 500 karakter').optional(),
);

/**
 * Body `POST /title-submissions`. Field lain (mis. `studentId`) dibuang oleh zod,
 * sehingga pengajuan selalu milik user sesi (RBAC-06).
 */
export const createSubmissionBodySchema = z.object({
  title: titleSchema,
  abstract: abstractSchema.optional(),
});
export type CreateSubmissionBody = z.infer<typeof createSubmissionBodySchema>;

/** Body `PATCH /title-submissions/:id`: ubah `title` dan/atau `abstract` selama `DRAFT`. */
export const updateSubmissionBodySchema = z
  .object({
    title: titleSchema.optional(),
    abstract: abstractSchema.optional(),
  })
  .refine((body) => body.title !== undefined || body.abstract !== undefined, {
    message: 'Kirim minimal satu field: title atau abstract',
    path: ['body'],
  });
export type UpdateSubmissionBody = z.infer<typeof updateSubmissionBodySchema>;

/** Body `POST /title-submissions/:id/withdraw` (`{ note? }`). */
export const withdrawSubmissionBodySchema = z.object({ note: noteSchema });
export type WithdrawSubmissionBody = z.infer<typeof withdrawSubmissionBodySchema>;

/** Body `PATCH /title-submissions/:id/review`. `note` wajib untuk `REJECTED` (CLR-005). */
export const reviewSubmissionBodySchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED'], { error: 'Keputusan harus APPROVED atau REJECTED' }),
    note: noteSchema,
  })
  .superRefine((body, ctx) => {
    if (body.decision === 'REJECTED' && body.note === undefined) {
      ctx.addIssue({ code: 'custom', path: ['note'], message: 'Catatan wajib diisi untuk penolakan' });
    }
  });
export type ReviewSubmissionBody = z.infer<typeof reviewSubmissionBodySchema>;

/** Allowlist query `GET /title-submissions` (api-contract §3): `q`, `status`, `from`, `to`. */
export const submissionListSpec: ListQuerySpec = {
  enums: { status: Object.values(TitleSubmissionStatus) },
  dates: ['from', 'to'],
  sorts: [],
};

export interface SubmissionListQuery extends ListQuery {
  /** Rentang `createdAt` hasil `from`/`to`. */
  createdAt?: { gte?: Date; lt?: Date; lte?: Date };
}

const DATE_ONLY = /^\d{4}-\d{2}-\d{2}$/;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Query daftar pengajuan. `from`/`to` berupa tanggal saja (`YYYY-MM-DD`) dihitung inklusif
 * satu hari penuh (UTC). Waktu lengkap ISO-8601 dipakai apa adanya.
 */
export function parseSubmissionListQuery(raw: unknown): SubmissionListQuery {
  const query: SubmissionListQuery = parseListQuery(raw, submissionListSpec);
  const { from, to } = query.dates;
  if (!from && !to) return query;

  const rawTo = (raw as Record<string, unknown>)['to'];
  const toIsDateOnly = typeof rawTo === 'string' && DATE_ONLY.test(rawTo.trim());

  if (from && to && from > to) {
    throw new AppError(400, 'VALIDATION_ERROR', 'Input tidak valid: to', [
      { field: 'to', message: 'Tidak boleh lebih awal dari from' },
    ]);
  }

  query.createdAt = {
    ...(from ? { gte: from } : {}),
    ...(to ? (toIsDateOnly ? { lt: new Date(to.getTime() + ONE_DAY_MS) } : { lte: to }) : {}),
  };
  return query;
}
