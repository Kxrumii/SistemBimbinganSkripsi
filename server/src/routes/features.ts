import { Router } from 'express';
import type { AppEnv } from '../config/env.js';
import { createAuthRouter } from '../modules/auth/auth.route.js';
import { createMonitoringRouter } from '../modules/monitoring/route.js';
import { createSubmissionRouter } from '../modules/submission/submission.route.js';
import { createSupervisorsRouter } from '../modules/supervisors/supervisors.route.js';
import { createUsersRouter } from '../modules/users/users.route.js';

export function createFeatureRouter(config: AppEnv): Router {
  const router = Router();
  router.use('/auth', createAuthRouter(config));
  // SBS-11: /theses dan /dashboard (monitoring progres)
  router.use(createMonitoringRouter(config));
  // SBS-07: /title-submissions (pengajuan dan persetujuan judul)
  router.use(createSubmissionRouter(config));
  router.use(createUsersRouter(config));
  router.use(createSupervisorsRouter(config));
  return router;
}
