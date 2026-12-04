import { Router } from 'express';
import type {
  Request,
  RequestHandler,
  Response,
} from 'express';

import { AppError } from '../../utils/appError.js';
import * as submissionService from './submission.service.js';

import type {
  ListAdminSubmissionsInput,
  ListStudentSubmissionsInput,
  ReviewSubmissionInput,
  UpdateSubmissionInput,
  WithdrawSubmissionInput,
} from './submission.service.js';

import { SUBMISSION_STATUSES } from './submission.state.js';
import type { SubmissionStatus } from './submission.state.js';
import type { CreateSubmissionInput } from './submission.validation.js';

type SubmissionService = Pick<
  typeof submissionService,
  | 'createSubmission'
  | 'getAdminSubmission'
  | 'getStudentSubmission'
  | 'listAdminSubmissions'
  | 'listStudentSubmissions'
  | 'reviewSubmission'
  | 'startReviewSubmission'
  | 'submitSubmission'
  | 'updateSubmission'
  | 'withdrawSubmission'
>;

type SubmissionActor = {
  id: string;
  role: 'ADMIN' | 'DOSEN' | 'MAHASISWA';
};

type SubmissionRouterOptions = {
  authenticate: RequestHandler;
  originCheck: RequestHandler;
  csrfProtect: RequestHandler;
  getActor: (request: Request) => SubmissionActor | null;
  service: SubmissionService;
};

function getActor(
  request: Request,
  extractor: SubmissionRouterOptions['getActor'],
): SubmissionActor {
  const actor = extractor(request);

  if (
    !actor ||
    typeof actor.id !== 'string' ||
    !actor.id.trim() ||
    !['ADMIN', 'DOSEN', 'MAHASISWA'].includes(actor.role)
  ) {
    throw new AppError(
      401,
      'UNAUTHENTICATED',
      'Autentikasi diperlukan.',
    );
  }

  return actor;
}

function requireRole(
  actor: SubmissionActor,
  role: 'ADMIN' | 'MAHASISWA',
): void {
  if (actor.role !== role) {
    throw new AppError(
      403,
      'FORBIDDEN',
      'Anda tidak memiliki akses untuk melakukan tindakan ini.',
    );
  }
}

function requestBody(value: unknown): Record<string, unknown> {
  if (
    typeof value !== 'object' ||
    value === null ||
    Array.isArray(value)
  ) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Body request harus berupa object.',
    );
  }

  return value as Record<string, unknown>;
}

function queryString(
  value: unknown,
  field: string,
): string | undefined {
  if (value === undefined) return undefined;

  if (typeof value !== 'string') {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Filter ${field} tidak valid.`,
    );
  }

  return value;
}

function queryNumber(
  value: unknown,
  field: string,
): number | undefined {
  const text = queryString(value, field);

  if (text === undefined) return undefined;

  if (!/^\d+$/.test(text)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Parameter ${field} harus berupa bilangan bulat.`,
    );
  }

  return Number(text);
}

function queryStatus(value: unknown): SubmissionStatus | undefined {
  const status = queryString(value, 'status');

  if (status === undefined) return undefined;

  if (!SUBMISSION_STATUSES.includes(status as SubmissionStatus)) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      'Filter status tidak valid.',
    );
  }

  return status as SubmissionStatus;
}

function routeParam(
  request: Request,
  name: string,
): string {
  const value = request.params[name];

  if (typeof value !== 'string' || !value.trim()) {
    throw new AppError(
      400,
      'VALIDATION_ERROR',
      `Parameter ${name} tidak valid.`,
    );
  }

  return value;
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

export function createSubmissionRouter(
  options: SubmissionRouterOptions,
): Router {
  const router = Router();

  router.use(
    options.originCheck,
    options.authenticate,
    options.csrfProtect,
  );

  // GET /title-submissions
  // ADMIN melihat seluruh pengajuan, mahasiswa hanya miliknya.
  router.get(
    '/',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);

      const filters = {
        status: queryStatus(req.query['status']),
        search: queryString(req.query['q'], 'q'),
        from: queryString(req.query['from'], 'from'),
        to: queryString(req.query['to'], 'to'),
        page: queryNumber(req.query['page'], 'page'),
        pageSize: queryNumber(req.query['pageSize'], 'pageSize'),
      };

      const data =
        actor.role === 'ADMIN'
          ? await options.service.listAdminSubmissions(
              actor.id,
              filters satisfies ListAdminSubmissionsInput,
            )
          : actor.role === 'MAHASISWA'
            ? await options.service.listStudentSubmissions(
                actor.id,
                filters satisfies ListStudentSubmissionsInput,
              )
            : (() => {
                throw new AppError(
                  403,
                  'FORBIDDEN',
                  'Akses hanya untuk admin atau mahasiswa.',
                );
              })();

      res.status(200).json({
        success: true,
        message: 'Daftar pengajuan judul berhasil diambil.',
        data,
      });
    }),
  );

  // POST /title-submissions
  router.post(
    '/',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      requireRole(actor, 'MAHASISWA');

      const body = requestBody(req.body);
      const data = await options.service.createSubmission(
        actor.id,
        body as unknown as CreateSubmissionInput,
      );

      res.status(201).json({
        success: true,
        message: 'Pengajuan judul berhasil dibuat.',
        data,
      });
    }),
  );

  // GET /title-submissions/:id
  router.get(
    '/:id',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      const id = routeParam(req, 'id');

      let data;

      if (actor.role === 'ADMIN') {
        data = await options.service.getAdminSubmission(actor.id, id);
      } else if (actor.role === 'MAHASISWA') {
        data = await options.service.getStudentSubmission(actor.id, id);
      } else {
        throw new AppError(
          403,
          'FORBIDDEN',
          'Akses hanya untuk admin atau mahasiswa.',
        );
      }

      res.status(200).json({
        success: true,
        message: 'Detail pengajuan judul berhasil diambil.',
        data,
      });
    }),
  );

  // PATCH /title-submissions/:id
  router.patch(
    '/:id',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      requireRole(actor, 'MAHASISWA');

      const body = requestBody(req.body);
      const data = await options.service.updateSubmission(
        actor.id,
        routeParam(req, 'id'),
        body as UpdateSubmissionInput,
      );

      res.status(200).json({
        success: true,
        message: 'Pengajuan judul berhasil diperbarui.',
        data,
      });
    }),
  );

  // POST /title-submissions/:id/submit
  router.post(
    '/:id/submit',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      requireRole(actor, 'MAHASISWA');

      const data = await options.service.submitSubmission(
        actor.id,
        routeParam(req, 'id'),
      );

      res.status(200).json({
        success: true,
        message: 'Pengajuan judul berhasil diajukan.',
        data,
      });
    }),
  );

  // POST /title-submissions/:id/withdraw
  router.post(
    '/:id/withdraw',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      requireRole(actor, 'MAHASISWA');

      const body = requestBody(req.body ?? {});
      const data = await options.service.withdrawSubmission(
        actor.id,
        routeParam(req, 'id'),
        body as WithdrawSubmissionInput,
      );

      res.status(200).json({
        success: true,
        message: 'Pengajuan judul berhasil ditarik.',
        data,
      });
    }),
  );

  // POST /title-submissions/:id/start-review
  router.post(
    '/:id/start-review',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      requireRole(actor, 'ADMIN');

      const data = await options.service.startReviewSubmission(
        actor.id,
        routeParam(req, 'id'),
      );

      res.status(200).json({
        success: true,
        message: 'Peninjauan pengajuan judul dimulai.',
        data,
      });
    }),
  );

  // PATCH /title-submissions/:id/review
  router.patch(
    '/:id/review',
    asyncHandler(async (req, res) => {
      const actor = getActor(req, options.getActor);
      requireRole(actor, 'ADMIN');

      const body = requestBody(req.body);
      const data = await options.service.reviewSubmission(
        actor.id,
        routeParam(req, 'id'),
        body as unknown as ReviewSubmissionInput,
      );

      res.status(200).json({
        success: true,
        message: 'Keputusan pengajuan judul berhasil disimpan.',
        data,
      });
    }),
  );

  return router;
}
