
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import { env } from './config/env.js';
import { createApiRouter } from './routes/index.js';
import { errorHandler, notFoundHandler } from './middleware/errorHandler.js';

const LOCAL_ORIGINS = new Set([
  'http://localhost:5173',
  'http://localhost:5174',
  'http://localhost:5175',
  'http://127.0.0.1:5173',
  'http://127.0.0.1:5174',
  'http://127.0.0.1:5175',
]);

export function createApp({
  authMiddleware,
  provisionOrganization,
  hindsightClient,
} = {}) {
  const app = express();

  app.use(helmet());

  app.use(
    cors({
      origin(origin, callback) {
        if (!origin) {
          return callback(null, true);
        }

        const allowed =
          origin === env.clientOrigin ||
          (env.nodeEnv !== 'production' && LOCAL_ORIGINS.has(origin));

        if (allowed) {
          return callback(null, true);
        }

        return callback(new Error('Origin not allowed by CORS'));
      },
      credentials: true,
    })
  );

  app.use(express.json({ limit: '1mb' }));

  app.use((req, _res, next) => {
    if (env.nodeEnv !== 'test') {
      console.log(
        `[${new Date().toISOString()}] ${req.method} ${req.originalUrl}`
      );
    }
    next();
  });

  app.get('/', (_req, res) => {
    res.status(200).json({
      ok: true,
      name: 'FixLoop AI API',
      phase: 'Phase 1 Foundation',
      healthEndpoint: '/api/v1/health',
    });
  });

  app.use(
    '/api/v1',
    createApiRouter({
      authMiddleware,
      provisionOrganization,
       hindsightClient,
    })
  );

  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
