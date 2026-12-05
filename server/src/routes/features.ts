import { Router } from 'express';
import type { AppEnv } from '../config/env.js';
import { createAuthRouter } from '../modules/auth/auth.route.js';

export function createFeatureRouter(config: AppEnv): Router {
  const router = Router();
  router.use('/auth', createAuthRouter(config));
  // SBS-06 menambah /users dan /supervisors di sini
  return router;
}