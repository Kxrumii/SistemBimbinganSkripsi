import { z } from 'zod';

export const thesisIdParamSchema = z.object({ id: z.uuid({ error: 'Harus berupa UUID' }) });

/** null atau string kosong dianggap tidak dikirim. */
const endReasonSchema = z.preprocess(
  (value) => (value === null || (typeof value === 'string' && value.trim() === '') ? undefined : value),
  z
    .string({ error: 'Alasan harus berupa teks' })
    .trim()
    .min(3, 'Alasan minimal 3 karakter')
    .max(500, 'Alasan maksimal 500 karakter')
    .optional(),
);

/** Body PATCH /theses/:id/supervisor-assignment. endReason wajib saat mengganti (dicek di service). */
export const assignSupervisorBodySchema = z.object({
  supervisorId: z.uuid({ error: 'Harus berupa UUID' }),
  endReason: endReasonSchema,
});
export type AssignSupervisorBody = z.infer<typeof assignSupervisorBodySchema>;
