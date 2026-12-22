import express, { type Express } from 'express';
import { createCorsMiddleware } from '@uniflow/auth-middleware';
import type { ReportsRepository } from './repositories/reports.repository.js';
import { ReportsService } from './services/reports.service.js';
import { createReportsRouter } from './routes/reports.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

export interface AppDependencies {
  reports: ReportsRepository;
  jwtSecret: string;
}

export function createApp(deps: AppDependencies): Express {
  const service = new ReportsService(deps.reports);

  const app = express();
  app.disable('x-powered-by');
  app.use(createCorsMiddleware());
  app.use(express.json({ limit: '100kb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ service: 'reports', status: 'ok' });
  });

  app.use('/api/reports', createReportsRouter({ service, jwtSecret: deps.jwtSecret }));

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });
  app.use(errorHandler);

  return app;
}
