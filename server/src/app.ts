import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { AppEnv } from './config/env.js';
import { createErrorHandler } from './middlewares/errorHandler.js';
import { notFoundHandler } from './middlewares/notFound.js';
import { getPrismaClient } from './database/prisma.js';
import { createFeatureRouter } from './routes/features.js';
import { createApiRouter } from './routes/index.js';

/**
 * Creates the configured Express application without binding a network port.
 */
export function createApp(config: AppEnv): express.Express {
  const app = express();

  app.disable('x-powered-by');
  // Rantai proxy production berbeda dengan development; lihat TRUST_PROXY di docs/deployment.md.
  app.set('trust proxy', config.trustProxy);

  app.use(helmet());
  app.use(
    cors({
      origin: config.clientOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '1mb' }));
  app.use(cookieParser());

  app.use('/api/v1', createApiRouter(getPrismaClient(), config.uploadDir, config));
  app.use('/api/v1', createFeatureRouter(config));

  app.use(notFoundHandler);
  app.use(createErrorHandler(config.nodeEnv));

  return app;
}
