import { Router } from 'express';
import type { Request, RequestHandler } from 'express';
import { asyncHandler, requireRole } from '../../middlewares/auth.js';
import { AppError } from '../../utils/appError.js';
import { sendList, sendOk } from '../../utils/response.js';
import { parseInput } from '../../utils/validate.js';
import {
  createLecturerNoteBodySchema,
  lecturerNotesThesisIdParamSchema,
  parseLecturerNoteListQuery,
} from './lecturer-notes.validation.js';
import type {
  LecturerNotesActor,
  LecturerNotesService,
} from './lecturer-notes.service.js';

type RouterOptions = {
  service: LecturerNotesService | (() => LecturerNotesService);
  authenticate: RequestHandler;
  originCheck: RequestHandler;
  csrfProtect: RequestHandler;
  getActor: (request: Request) => LecturerNotesActor | null;
};

/**
 * Catatan dosen bersifat append-only (ADR-010): hanya `GET` dan `POST`,
 * tanpa route `PATCH`/`PUT`/`DELETE`. Koreksi dibuat sebagai catatan baru
 * dengan `correctsNoteId`.
 */
export function createLecturerNotesRouter(options: RouterOptions): Router {
  const router = Router();

  let resolvedService: LecturerNotesService | undefined;
  const getService = (): LecturerNotesService => {
    resolvedService ??=
      typeof options.service === 'function' ? options.service() : options.service;
    return resolvedService;
  };

  const getActor = (request: Request): LecturerNotesActor => {
    const actor = options.getActor(request);
    if (!actor) {
      throw new AppError(401, 'UNAUTHENTICATED', 'Autentikasi diperlukan');
    }
    return actor;
  };

  const getThesisId = (request: Request): string =>
    parseInput(lecturerNotesThesisIdParamSchema, request.params).thesisId;

  router.get(
    '/theses/:thesisId/notes',
    options.authenticate,
    requireRole('MAHASISWA', 'DOSEN', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const actor = getActor(req);
      const thesisId = getThesisId(req);
      const query = parseLecturerNoteListQuery(req.query);

      const result = await getService().list(actor, thesisId, query);
      sendList(res, result.data, result.meta, 'Daftar catatan bimbingan berhasil diambil');
    }),
  );

  router.post(
    '/theses/:thesisId/notes',
    options.originCheck,
    options.authenticate,
    options.csrfProtect,
    requireRole('DOSEN'),
    asyncHandler(async (req, res) => {
      const actor = getActor(req);
      const thesisId = getThesisId(req);
      const body = parseInput(createLecturerNoteBodySchema, req.body);

      const data = await getService().create(actor, thesisId, body);
      sendOk(res, data, 'Catatan bimbingan berhasil disimpan', 201);
    }),
  );

  return router;
}
