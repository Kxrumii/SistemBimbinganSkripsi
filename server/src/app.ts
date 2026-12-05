import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import type { AppEnv } from './config/env.js';
import { createErrorHandler } from './middlewares/errorHandler.js';
import { notFoundHandler } from './middlewares/notFound.js';
import { apiRouter } from './routes/index.js';
import cookieParser from 'cookie-parser';
import { createFeatureRouter } from './routes/features.js';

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

  app.use('/api/v1', createFeatureRouter(config));
  app.use('/api/v1', apiRouter);

  app.use(notFoundHandler);
  app.use(createErrorHandler(config.nodeEnv));

  return app;
}
