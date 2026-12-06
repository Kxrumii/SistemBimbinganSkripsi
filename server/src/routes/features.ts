
import { Router } from 'express';
import type { AppEnv } from '../config/env.js';
import { createAuthMiddlewares } from '../middlewares/auth.js';
import { createAuthRouter } from '../modules/auth/auth.route.js';
import { createMonitoringRouter } from '../modules/monitoring/route.js';
import { createSubmissionRouter } from '../modules/submission/submission.route.js';
import * as submissionService from '../modules/submission/submission.service.js';

export function createFeatureRouter(config: AppEnv): Router {
  const router = Router();
  const auth = createAuthMiddlewares(config);

  router.use('/auth', createAuthRouter(config));

  // SBS-11: /theses dan /dashboard (monitoring progres)
  router.use(createMonitoringRouter(config));

  router.use(
    '/title-submissions',
    createSubmissionRouter({
      ...auth,
      getActor: (request) => {
        if (!request.auth) return null;

        return {
          id: request.auth.user.id,
          role: request.auth.user.role,
        };
      },
      service: submissionService,
    }),
  );

  // SBS-06 menambah /users dan /supervisors di sini
  return router;
}