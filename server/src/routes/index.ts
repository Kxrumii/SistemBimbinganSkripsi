import { Router } from 'express';
import type { AppEnv } from '../config/env.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { createRevisionRouter } from '../modules/revisions/revision.routes.js';
import { healthRouter } from './health.route.js';

// Router health dan revisi dipasang di sini. Router fitur lain (auth, monitoring,
// pengajuan judul, dst.) dipasang lewat createFeatureRouter di routes/features.ts,
// di bawah prefix /api/v1 yang sama.
export function createApiRouter(
  uploadDir: string,
  config: AppEnv,
  prismaClient?: PrismaClient,
): Router {
  const router = Router();

  router.use('/health', healthRouter);
  router.use('/', createRevisionRouter(prismaClient, uploadDir, config));

  return router;
}
