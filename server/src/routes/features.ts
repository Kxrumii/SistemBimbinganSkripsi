import { Router } from 'express';
import type { AppEnv } from '../config/env.js';
import { createAuthRouter } from '../modules/auth/auth.route.js';
import { createMonitoringRouter } from '../modules/monitoring/route.js';
import { createSubmissionRouter } from '../modules/submission/submission.route.js';
import { createRevisionRouter } from '../modules/revisions/revision.routes.js';

export function createFeatureRouter(config: AppEnv): Router {
  const router = Router();
  router.use('/auth', createAuthRouter(config));
  // SBS-11: /theses dan /dashboard (monitoring progres)
  router.use(createMonitoringRouter(config));
  // SBS-07: /title-submissions (pengajuan dan persetujuan judul)
  router.use(createSubmissionRouter(config));
  // SBS-09: /theses/:id/revisions dan /revisions/:id/download
  router.use(createRevisionRouter(undefined, config.uploadDir, config));
  // SBS-06 menambah /users dan PATCH /theses/:id/supervisor-assignment di sini
  return router;
}
