// Express app factory. API tests inject an in-memory repository; the Redis
// consumer lives beside the app (see index.ts and the processor tests).
import express, { type Express } from 'express';
import type { NotificationsRepository } from './repositories/notifications.repository.js';
import { NotificationsService } from './services/notifications.service.js';
import { createNotificationsController } from './controllers/notifications.controller.js';
import { createNotificationsRouter } from './routes/notifications.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

export interface AppDependencies {
  notifications: NotificationsRepository;
  jwtSecret: string;
}

export function createApp(deps: AppDependencies): Express {
  const service = new NotificationsService(deps.notifications);
  const controller = createNotificationsController(service);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ service: 'notifications', status: 'ok' });
  });

  app.use(
    '/api/notifications',
    createNotificationsRouter({ controller, jwtSecret: deps.jwtSecret }),
  );

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });
  app.use(errorHandler);

  return app;
}
