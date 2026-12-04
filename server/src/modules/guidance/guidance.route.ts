import { Router } from 'express';
import type {
  Request,
  RequestHandler,
  Response,
} from 'express';

import { AppError } from '../../utils/appError.js';
import type {
  GuidanceActor,
  GuidanceService,
} from './guidance.service.js';
import type { GuidanceStatus } from './guidance.state.js';

type GuidanceRouterOptions = {
  service: GuidanceService;

  // Harus berasal dari middleware autentikasi tepercaya.
  authenticate: RequestHandler;

  // Mengambil identitas pengguna dari konteks autentikasi,
  // bukan dari body, query, atau parameter URL.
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

function queryString(
  value: unknown,
  field: string,
): string | undefined {
  if (value === undefined) return undefined;

  if (typeof value !== 'string') {
    throw new AppError(
      400,
      'INVALID_GUIDANCE_INPUT',
      `Filter ${field} tidak valid`,
    );
  }

  return value;
}

function queryDate(
  value: unknown,
  field: string,
): Date | undefined {
  const text = queryString(value, field);

  if (text === undefined) return undefined;

  const date = new Date(text);

  if (!Number.isFinite(date.getTime())) {
    throw new AppError(
      400,
      'INVALID_GUIDANCE_INPUT',
      `Filter ${field} tidak valid`,
    );
  }

  return date;
}

function queryStatus(
  value: unknown,
): GuidanceStatus | undefined {
  const status = queryString(value, 'status');

  if (status === undefined) return undefined;

  if (
    !GUIDANCE_STATUSES.includes(status as GuidanceStatus)
  ) {
    throw new AppError(
      400,
      'INVALID_GUIDANCE_INPUT',
      'Filter status tidak valid',
    );
  }

  return status as GuidanceStatus;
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
      'INVALID_GUIDANCE_INPUT',
      'Body request harus berupa object',
    );
  }

  return value as Record<string, unknown>;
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
  const { service, authenticate } = options;

  // Seluruh endpoint wajib melewati autentikasi.
  router.use(authenticate);

  router.get(
    '/theses/:thesisId/schedules',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);

      const data = await service.list(actor, {
        thesisId: req.params['thesisId'],
        status: queryStatus(req.query['status']),
        from: queryDate(req.query['from'], 'from'),
        to: queryDate(req.query['to'], 'to'),
        q: queryString(req.query['q'], 'q'),
      });

      res.status(200).json({
        success: true,
        message: 'Daftar jadwal bimbingan berhasil diambil',
        data,
      });
    }),
  );

  router.get(
    '/schedules',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);

      const data = await service.list(actor, {
        status: queryStatus(req.query['status']),
        from: queryDate(req.query['from'], 'from'),
        to: queryDate(req.query['to'], 'to'),
        q: queryString(req.query['q'], 'q'),
      });

      res.status(200).json({
        success: true,
        message: 'Daftar jadwal bimbingan berhasil diambil',
        data,
      });
    }),
  );

  router.post(
    '/theses/:thesisId/schedules',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);

      const data = await service.request(
        actor,
        req.params['thesisId'],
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
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);

      const data = await service.getDetail(
        actor,
        req.params['id'],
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
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      const body = requestBody(req.body);

      if (body.action === 'CONFIRM') {
        const data = await service.confirm(actor, req.params['id']);

        res.status(200).json({
          success: true,
          message: 'Jadwal bimbingan berhasil dikonfirmasi',
          data,
        });
        return;
      }

      if (body.action === 'REJECT') {
        const data = await service.reject(
          actor,
          req.params['id'],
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
        'INVALID_GUIDANCE_INPUT',
        'Action harus CONFIRM atau REJECT',
      );
    }),
  );

  router.post(
    '/schedules/:id/reschedule',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      const body = requestBody(req.body);

      // Kontrak API memakai proposedTime.
      // Service internal tetap memakai proposedAt.
      const data = await service.proposeReschedule(
        actor,
        req.params['id'],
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
          'INVALID_GUIDANCE_INPUT',
          'Action harus ACCEPT atau DECLINE',
        );
      }

      const data = await service.resolveReschedule(
        actor,
        req.params['id'],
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
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      const body = requestBody(req.body);

      const data = await service.cancel(
        actor,
        req.params['id'],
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
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);

      const data = await service.complete(
        actor,
        req.params['id'],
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