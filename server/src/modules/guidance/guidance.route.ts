import { Router } from 'express';
import type {
  Request,
  RequestHandler,
  Response,
} from 'express';
import { requireRole } from '../../middlewares/auth.js';
import { AppError } from '../../utils/appError.js';
import { parseInput } from '../../utils/validate.js';
import { parseListQuery, type ListQuerySpec } from '../../utils/query.js';
import { sendList } from '../../utils/response.js';
import type {
  GuidanceActor,
  GuidanceService,
} from './guidance.service.js';
import type { GuidanceStatus } from './guidance.state.js';
import {
  guidanceScheduleIdParamSchema,
  guidanceThesisIdParamSchema,
} from './guidance.validation.js';

type GuidanceRouterOptions = {
  service: GuidanceService | (() => GuidanceService);
  authenticate: RequestHandler;
  originCheck: RequestHandler;
  csrfProtect: RequestHandler;
  getActor: (request: Request) => GuidanceActor | null;
};

const GUIDANCE_STATUSES = [
  'PENDING',
  'CONFIRMED',
  'RESCHEDULE_PROPOSED',
  'REJECTED',
  'CANCELLED',
  'COMPLETED',
] as const satisfies readonly GuidanceStatus[];
const GUIDANCE_LIST_QUERY_SPEC = {
  enums: {
    status: GUIDANCE_STATUSES,
  },
  dates: ['from', 'to'],
} satisfies ListQuerySpec;

function getActor(
  request: Request,
  extractor: GuidanceRouterOptions['getActor'],
): GuidanceActor {
  const actor = extractor(request);

  if (
    !actor ||
    typeof actor.id !== 'string' ||
    !actor.id.trim() ||
    !['MAHASISWA', 'DOSEN', 'ADMIN'].includes(actor.role)
  ) {
    throw new AppError(
      401,
      'UNAUTHENTICATED',
      'Autentikasi diperlukan',
    );
  }

  return actor;
}

function requestBody(
  value: unknown,
): Record<string, unknown> {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Body request harus berupa object',
    );
  }

  return value as Record<string, unknown>;
}


function getThesisId(request: Request): string {
  return parseInput(
    guidanceThesisIdParamSchema,
    request.params,
  ).thesisId;
}

function getScheduleId(request: Request): string {
  return parseInput(
    guidanceScheduleIdParamSchema,
    request.params,
  ).id;
}
function asyncHandler(
  handler: (
    request: Request,
    response: Response,
  ) => Promise<void>,
): RequestHandler {
  return (request, response, next) => {
    void handler(request, response).catch(next);
  };
}

export function createGuidanceRouter(
  options: GuidanceRouterOptions,
): Router {
  const router = Router();
  const {
    authenticate,
    originCheck,
    csrfProtect,
  } = options;

  let resolvedService: GuidanceService | undefined;

  const getService = (): GuidanceService => {
    resolvedService ??=
      typeof options.service === 'function'
        ? options.service()
        : options.service;

    return resolvedService;
  };

  router.get(
    '/theses/:thesisId/schedules',
    authenticate,
    requireRole('MAHASISWA', 'DOSEN'),
asyncHandler(async (req, res) => {
        const actor = getActor(req, options.getActor);

        const query = parseListQuery(req.query, GUIDANCE_LIST_QUERY_SPEC);

      const result = await getService().list(actor, {
        thesisId: getThesisId(req),
        status: query.filters['status'] as GuidanceStatus | undefined,
        from: query.dates['from'],
        to: query.dates['to'],
        q: query.q,
        page: query.page,
        pageSize: query.pageSize,
        skip: query.skip,
        take: query.take,
      });

      sendList(
        res,
        result.data,
        result.meta,
        'Daftar jadwal bimbingan berhasil diambil',
      );
    }),
  );

  router.get(
    '/schedules',
    authenticate,
    requireRole('MAHASISWA', 'DOSEN'),
    asyncHandler(async (req, res) => {

      const actor = getActor(req, options.getActor);

      const query = parseListQuery(req.query, GUIDANCE_LIST_QUERY_SPEC);

      const result = await getService().list(actor, {
        status: query.filters['status'] as GuidanceStatus | undefined,
        from: query.dates['from'],
        to: query.dates['to'],
        q: query.q,
        page: query.page,
        pageSize: query.pageSize,
        skip: query.skip,
        take: query.take,
      });

      sendList(
        res,
        result.data,
        result.meta,
        'Daftar jadwal bimbingan berhasil diambil',
      );
    }),
  );

  router.post(
    '/theses/:thesisId/schedules',
    originCheck,
    authenticate,
    csrfProtect,
    requireRole('MAHASISWA'),
    asyncHandler(async (req, res) => {

      const actor = getActor(req, options.getActor);

      const data = await getService().request(
        actor,
        getThesisId(req),
        req.body,
      );

      res.status(201).json({
        success: true,
        message: 'Pengajuan jadwal bimbingan berhasil',
        data,
      });
    }),
  );

  router.get(
    '/schedules/:id',
    authenticate,
    requireRole('MAHASISWA', 'DOSEN'),
    asyncHandler(async (req, res) => {

      const actor = getActor(req, options.getActor);

      const data = await getService().getDetail(
        actor,
        getScheduleId(req),
      );

      res.status(200).json({
        success: true,
        message: 'Detail jadwal bimbingan berhasil diambil',
        data,
      });
    }),
  );

  router.post(
    '/schedules/:id/decision',
    originCheck,
    authenticate,
    csrfProtect,
    requireRole('DOSEN'),
    asyncHandler(async (req, res) => {

      const actor = getActor(req, options.getActor);
      const body = requestBody(req.body);

      if (body.action === 'CONFIRM') {
        const data = await getService().confirm(actor, getScheduleId(req));

        res.status(200).json({
          success: true,
          message: 'Jadwal bimbingan berhasil dikonfirmasi',
          data,
        });
        return;
      }

      if (body.action === 'REJECT') {
        const data = await getService().reject(
          actor,
          getScheduleId(req),
          body.reason as string | undefined,
        );

        res.status(200).json({
          success: true,
          message: 'Pengajuan jadwal bimbingan berhasil ditolak',
          data,
        });
        return;
      }

      throw new AppError(
        400,
        'VALIDATION_ERROR',
        'Action harus CONFIRM atau REJECT',
      );
    }),
  );

  router.post(
    '/schedules/:id/reschedule',
    originCheck,
    authenticate,
    csrfProtect,
    requireRole('MAHASISWA', 'DOSEN'),
    asyncHandler(async (req, res) => {

      const actor = getActor(req, options.getActor);
      const body = requestBody(req.body);

      // Kontrak API memakai proposedTime.
      // Service internal tetap memakai proposedAt.
      const data = await getService().proposeReschedule(
        actor,
        getScheduleId(req),
        {
          proposedAt: body.proposedTime,
          ...(body.reason !== undefined
            ? { reason: body.reason }
            : {}),
        },
      );

      res.status(200).json({
        success: true,
        message: 'Usulan perubahan jadwal berhasil dikirim',
        data,
      });
    }),
  );

  router.post(
    '/schedules/:id/reschedule-response',
    originCheck,
    authenticate,
    csrfProtect,
    requireRole('MAHASISWA', 'DOSEN'),
    asyncHandler(async (req, res) => {

      const actor = getActor(req, options.getActor);
      const body = requestBody(req.body);

      let decision: 'ACCEPTED' | 'REJECTED';

      if (body.action === 'ACCEPT') {
        decision = 'ACCEPTED';
      } else if (body.action === 'DECLINE') {
        decision = 'REJECTED';
      } else {
        throw new AppError(
          400,
          'VALIDATION_ERROR',
          'Action harus ACCEPT atau DECLINE',
        );
      }

      const data = await getService().resolveReschedule(
        actor,
        getScheduleId(req),
        decision,
      );

      res.status(200).json({
        success: true,
        message: 'Respons perubahan jadwal berhasil disimpan',
        data,
      });
    }),
  );

  router.post(
    '/schedules/:id/cancel',
    originCheck,
    authenticate,
    csrfProtect,
    requireRole('MAHASISWA', 'DOSEN'),
    asyncHandler(async (req, res) => {

      const actor = getActor(req, options.getActor);
      const body = requestBody(req.body);

      const data = await getService().cancel(
        actor,
        getScheduleId(req),
        body.reason as string,
      );

      res.status(200).json({
        success: true,
        message: 'Jadwal bimbingan berhasil dibatalkan',
        data,
      });
    }),
  );

  router.post(
    '/schedules/:id/complete',
    originCheck,
    authenticate,
    csrfProtect,
    requireRole('DOSEN'),
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);

      const data = await getService().complete(
        actor,
        getScheduleId(req),
      );

      res.status(200).json({
        success: true,
        message: 'Bimbingan berhasil diselesaikan',
        data,
      });
    }),
  );

  return router;
}

