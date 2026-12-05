import { Router } from 'express';
import type { AppEnv } from '../config/env.js';
import { createAuthRouter } from '../modules/auth/auth.route.js';
import { createMonitoringRouter } from '../modules/monitoring/route.js';

export function createFeatureRouter(config: AppEnv): Router {
  const router = Router();
  router.use('/auth', createAuthRouter(config));
  // SBS-11: /theses dan /dashboard (monitoring progres)
  router.use(createMonitoringRouter(config));
  // SBS-06 menambah /users dan /supervisors di sini
  return router;
}
