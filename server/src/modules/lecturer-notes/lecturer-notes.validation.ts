import { z } from 'zod';
import { dateRangeFilter, parseListQuery, type DateRange, type ListQuery } from '../../utils/query.js';

export const lecturerNotesThesisIdParamSchema = z.object({
  thesisId: z.uuid({ error: 'Harus berupa UUID' }),
});

const optionalUuid = z.uuid({ error: 'Harus berupa UUID' }).optional();

/**
 * Body `POST /theses/:id/notes` (api-contract §7). Field lain seperti
 * `authorId` atau `thesisId` dibuang: penulis selalu diambil dari sesi (RBAC-06).
 */
export const createLecturerNoteBodySchema = z.object({
  content: z
    .string({ error: 'Wajib diisi' })
    .trim()
    .min(1, { error: 'Wajib diisi' })
    .max(5000, { error: 'Maksimal 5.000 karakter' }),
  revisionId: optionalUuid,
  scheduleId: optionalUuid,
  correctsNoteId: optionalUuid,
});

export type CreateLecturerNoteInput = z.infer<typeof createLecturerNoteBodySchema>;

export interface LecturerNoteListQuery extends ListQuery {
  createdAt?: DateRange;
}

/** Query daftar catatan; `from`/`to` menyaring `createdAt` lewat `dateRangeFilter`. */
export function parseLecturerNoteListQuery(raw: unknown): LecturerNoteListQuery {
  const query: LecturerNoteListQuery = parseListQuery(raw, { dates: ['from', 'to'] });
  const createdAt = dateRangeFilter(raw, query);
  if (createdAt) query.createdAt = createdAt;
  return query;
}
