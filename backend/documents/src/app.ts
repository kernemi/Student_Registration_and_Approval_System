// Express app factory. Dependencies are injected so API tests can run against
// an in-memory repository and storage without PostgreSQL or MinIO.
import express, { type Express } from 'express';
import type { DocumentsRepository } from './repositories/documents.repository.js';
import type { DocumentStorage } from './storage.js';
import { DocumentsService } from './services/documents.service.js';
import { createDocumentsController } from './controllers/documents.controller.js';
import { createDocumentsRouter } from './routes/documents.routes.js';
import { errorHandler } from './middleware/errorHandler.js';

export interface AppDependencies {
  documents: DocumentsRepository;
  storage: DocumentStorage;
  jwtSecret: string;
}

export function createApp(deps: AppDependencies): Express {
  const service = new DocumentsService(deps.documents, deps.storage);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ service: 'documents', status: 'ok' });
  });

  app.use(
    '/api/documents',
    createDocumentsRouter({
      controller: createDocumentsController(service),
      jwtSecret: deps.jwtSecret,
    }),
  );

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });
  app.use(errorHandler);

  return app;
}
