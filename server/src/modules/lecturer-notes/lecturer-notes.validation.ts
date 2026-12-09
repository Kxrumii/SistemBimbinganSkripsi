import { z } from 'zod';

export const lecturerNotesThesisIdParamSchema = z.object({
  thesisId: z.uuid({ error: 'Harus berupa UUID' }),
});

export const createLecturerNoteBodySchema = z.object({
  content: z.string().trim().min(1).max(5000),
  revisionId: z.uuid().optional(),
  scheduleId: z.uuid().optional(),
  correctsNoteId: z.uuid().optional(),
});
