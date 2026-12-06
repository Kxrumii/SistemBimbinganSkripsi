import { Router } from 'express';
import type { AppEnv } from '../config/env.js';
import type { PrismaClient } from '../generated/prisma/client.js';
import { createRevisionRouter } from '../modules/revisions/revision.routes.js';
import { healthRouter } from './health.route.js';

export function createApiRouter(
  prismaClient: PrismaClient,
  uploadDir: string,
  config: AppEnv,
): Router {
  const router = Router();

  router.use('/health', healthRouter);
  router.use('/', createRevisionRouter(prismaClient, uploadDir, config));

  return router;
}
