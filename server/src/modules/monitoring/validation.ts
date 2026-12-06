import { z } from 'zod';
import { ThesisStage, ThesisStatus } from '../../generated/prisma/enums.js';
import type { ListQuerySpec } from '../../utils/query.js';
import { parseListQuery, type ListQuery } from '../../utils/query.js';

/**
 * Filter enum daftar skripsi (api-contract §4: `stage`, `status`).
 * `supervisorId` divalidasi sebagai UUID di parser; pembatasan ke ADMIN
 * ada di service (`buildThesisWhere`).
 */
export const thesisListSpec: ListQuerySpec = {
  enums: {
    stage: Object.values(ThesisStage),
    status: Object.values(ThesisStatus),
    // CLR-009: hanya `true`; tanpa parameter berarti tanpa filter aktivitas.
    inactive: ['true'],
  },
  dates: [],
  uuids: ['supervisorId'],
  sorts: [],
};

/**
 * Query `GET /theses` — allowlist ketat (SBS-11 / ADR-009).
 * Hanya `page`, `pageSize`, `q`, `stage`, `status`, `supervisorId`, `inactive`;
 * `sort` selalu ditolak karena endpoint ini tidak menyatakan sorts.
 */
export function parseThesisListQuery(raw: unknown): ListQuery {
  return parseListQuery(raw, thesisListSpec);
}

/** Parameter path `:id` — UUID wajib (api-contract §1: ID tidak valid → 400). */
export const idParamSchema = z.object({ id: z.uuid() });

/** Body `POST /theses/:id/complete` — catatan bebas, opsional (CLR-001). */
export const completeThesisBodySchema = z.object({
  note: z
    .preprocess((v) => (typeof v === 'string' && v.trim() === '' ? undefined : v), z.string().trim().min(3).max(500))
    .optional(),
});

export type CompleteThesisBody = z.infer<typeof completeThesisBodySchema>;

/** Body `POST /theses/:id/cancel` — alasan wajib (DCR-001 / ADR-019). */
export const cancelThesisBodySchema = z.object({
  reason: z
    .string({ error: 'Alasan penghentian wajib diisi' })
    .trim()
    .min(10, 'Alasan penghentian minimal 10 karakter')
    .max(500, 'Alasan penghentian maksimal 500 karakter'),
});
export type CancelThesisBody = z.infer<typeof cancelThesisBodySchema>;
