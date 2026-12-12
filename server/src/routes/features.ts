import { Router, type Request } from 'express';
import type { AppEnv } from '../config/env.js';
import { getPrismaClient } from '../database/prisma.js';
import { createAuthMiddlewares } from '../middlewares/auth.js';
import { createAuthRouter } from '../modules/auth/auth.route.js';
import { PrismaGuidanceRepository } from '../modules/guidance/guidance.repository.js';
import { createGuidanceRouter } from '../modules/guidance/guidance.route.js';
import { GuidanceService } from '../modules/guidance/guidance.service.js';
import { createMonitoringRouter } from '../modules/monitoring/route.js';
import { createSubmissionRouter } from '../modules/submission/submission.route.js';
import { createRevisionRouter } from '../modules/revisions/revision.routes.js';
import { LecturerNotesService } from '../modules/lecturer-notes/lecturer-notes.service.js';
import { createLecturerNotesRouter } from '../modules/lecturer-notes/lecturer-notes.route.js';
import { createSupervisorsRouter } from '../modules/supervisors/supervisors.route.js';
import { createUsersRouter } from '../modules/users/users.route.js';

/** Actor dari sesi untuk router SBS-08 dan SBS-10; `null` bila belum login. */
function sessionActor(request: Request) {
  const user = request.auth?.user;
  return user ? { id: user.id, role: user.role } : null;
}

export function createFeatureRouter(config: AppEnv): Router {
  const router = Router();

  // Authentication
  router.use('/auth', createAuthRouter(config));

  // SBS-11: monitoring progres
  router.use(createMonitoringRouter(config));

  // SBS-07: pengajuan dan persetujuan judul
  router.use(createSubmissionRouter(config));

  // SBS-08: jadwal bimbingan
  const auth = createAuthMiddlewares(config);
  router.use(
    createGuidanceRouter({
      service: () =>
        new GuidanceService(
          new PrismaGuidanceRepository(getPrismaClient()),
        ),
      authenticate: auth.authenticate,
      originCheck: auth.originCheck,
      csrfProtect: auth.csrfProtect,
      getActor: sessionActor,
    }),
  );

  // SBS-09: /theses/:id/revisions dan /revisions/:id/download
  router.use(createRevisionRouter(undefined, config.uploadDir, config));

  // SBS-10: catatan bimbingan dosen (append-only)
  router.use(
    createLecturerNotesRouter({
      service: () => new LecturerNotesService(getPrismaClient()),
      authenticate: auth.authenticate,
      originCheck: auth.originCheck,
      csrfProtect: auth.csrfProtect,
      getActor: sessionActor,
    }),
  );

  // SBS-06: /users, PATCH /theses/:id/supervisor-assignment, GET /theses/:id/supervisor-assignments
  router.use(createUsersRouter(config));
  router.use(createSupervisorsRouter(config));

  return router;
}
