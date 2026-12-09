import { Router } from 'express';
import { healthRouter } from './health.route.js';

// Router health dipasang di sini. Router fitur lain dipasang lewat createFeatureRouter.
export function createApiRouter(): Router {
  const router = Router();

  router.use('/health', healthRouter);

  return router;
}
