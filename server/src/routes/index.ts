import { Router } from 'express';
import { healthRouter } from './health.route.js';

export const apiRouter = Router();

apiRouter.use('/health', healthRouter);

// Router fitur (auth, monitoring, pengajuan judul, dst.) dipasang lewat
// createFeatureRouter di routes/features.ts, di bawah prefix /api/v1 yang sama.
