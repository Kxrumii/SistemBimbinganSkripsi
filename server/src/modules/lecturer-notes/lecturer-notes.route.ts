import { Router } from 'express';
import type { Request, RequestHandler, Response } from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { AppError } from '../../utils/appError.js';
import { parseListQuery } from '../../utils/query.js';
import { sendList } from '../../utils/response.js';
import { parseInput } from '../../utils/validate.js';
import {
  createLecturerNoteBodySchema,
  lecturerNotesThesisIdParamSchema,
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

function getActor(
  request: Request,
  extractor: RouterOptions['getActor'],
): LecturerNotesActor {
  const actor = extractor(request);

  if (
    !actor ||
    typeof actor.id !== 'string' ||
    !actor.id.trim() ||
    !['MAHASISWA', 'DOSEN', 'ADMIN'].includes(actor.role)
  ) {
    throw new AppError(401, 'UNAUTHENTICATED', 'Autentikasi diperlukan');
  }

  return actor;
}

function getThesisId(request: Request): string {
  return parseInput(
    lecturerNotesThesisIdParamSchema,
    request.params,
  ).thesisId;
}

function asyncHandler(
  handler: (request: Request, response: Response) => Promise<void>,
): RequestHandler {
  return (request, response, next) => {
    void handler(request, response).catch(next);
  };
}

export function createLecturerNotesRouter(options: RouterOptions): Router {
  const router = Router();

  let resolvedService: LecturerNotesService | undefined;

  const getService = (): LecturerNotesService => {
    resolvedService ??=
      typeof options.service === 'function'
        ? options.service()
        : options.service;

    return resolvedService;
  };

  router.get(
    '/theses/:thesisId/notes',
    options.authenticate,
    requireRole('MAHASISWA', 'DOSEN', 'ADMIN'),
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      const query = parseListQuery(req.query, { dates: ['from', 'to'] });

      const result = await getService().list(
        actor,
        getThesisId(req),
        {
          page: query.page,
          pageSize: query.pageSize,
          skip: query.skip,
          take: query.take,
          from: query.dates['from'],
          to: query.dates['to'],
        },
      );

      sendList(
        res,
        result.data,
        result.meta,
        'Daftar catatan bimbingan berhasil diambil',
      );
    }),
  );

  router.post(
    '/theses/:thesisId/notes',
    options.originCheck,
    options.authenticate,
    options.csrfProtect,
    requireRole('DOSEN'),
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      const body = parseInput(createLecturerNoteBodySchema, req.body);

      const data = await getService().create(
        actor,
        getThesisId(req),
        body,
      );

      res.status(201).json({
        success: true,
        message: 'Catatan bimbingan berhasil disimpan',
        data,
      });
    }),
  );

  return router;
}
