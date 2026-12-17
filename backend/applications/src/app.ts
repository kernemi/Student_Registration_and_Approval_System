// Express app factory. Dependencies are injected so API tests can run against
// an in-memory repository without PostgreSQL.
import express, { type Express } from 'express';
import type { ApplicationsRepository } from './repositories/applications.repository.js';
import { ApplicationsService } from './services/applications.service.js';
import { createApplicationsController } from './controllers/applications.controller.js';
import { createApplicationsRouter } from './routes/applications.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import type { EventPublisher } from './events/applicationReviewedEvent.js';
import type { FeeCreateClient } from './clients/feeClient.js';

export interface AppDependencies {
  applications: ApplicationsRepository;
  jwtSecret: string;
  /** Injectable clock for deterministic submitted_at assertions. */
  now?: () => Date;
  /** Publishes application.reviewed events (no-op when omitted). */
  eventPublisher?: EventPublisher;
  /** Creates the pending fee on approval (no-op when omitted). */
  feeClient?: FeeCreateClient;
  feeAmount?: number;
  feeDescription?: string;
}

export function createApp(deps: AppDependencies): Express {
  const service = new ApplicationsService(deps.applications, {
    now: deps.now,
    eventPublisher: deps.eventPublisher,
    feeClient: deps.feeClient,
    feeAmount: deps.feeAmount,
    feeDescription: deps.feeDescription,
  });

  const app = express();
  app.locals.applicationsService = service;
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ service: 'applications', status: 'ok' });
  });

  app.use(
    '/api/applications',
    createApplicationsRouter({
      controller: createApplicationsController(service),
      jwtSecret: deps.jwtSecret,
    }),
  );

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });
  app.use(errorHandler);

  return app;
}
