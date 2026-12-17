// Express app factory. Dependencies are injected so API/property tests run
// against an in-memory repository and a real MockProvider without PostgreSQL or
// Redis.
import express, { type Express } from 'express';
import type { PaymentsRepository } from './repositories/payments.repository.js';
import type { PaymentProvider } from './providers/types.js';
import { PaymentsService } from './services/payments.service.js';
import { createPaymentsController } from './controllers/payments.controller.js';
import { createFeesRouter, createPaymentsRouter } from './routes/payments.routes.js';
import { errorHandler } from './middleware/errorHandler.js';
import { requireInternalKey } from './middleware/requireInternalKey.js';
import type { PaymentEventPublisher } from './events/paymentCompletedEvent.js';

export interface AppDependencies {
  payments: PaymentsRepository;
  provider: PaymentProvider;
  jwtSecret: string;
  /** Shared secret for POST /internal/fees (approval hook). */
  internalApiKey?: string;
  /** Injectable clock for deterministic paidAt assertions. */
  now?: () => Date;
  /** Publishes payment.completed events (no-op when omitted). */
  eventPublisher?: PaymentEventPublisher;
  callbackUrl?: string;
}

export function createApp(deps: AppDependencies): Express {
  const service = new PaymentsService(
    deps.payments,
    deps.provider,
    deps.now,
    deps.eventPublisher,
    deps.callbackUrl,
  );
  const controller = createPaymentsController(service);

  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '100kb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ service: 'payments', status: 'ok' });
  });

  app.use('/api/fees', createFeesRouter({ controller, jwtSecret: deps.jwtSecret }));
  app.use('/api/payments', createPaymentsRouter({ controller, jwtSecret: deps.jwtSecret }));

  // Internal approval hook: no gateway route, shared secret, idempotent.
  if (deps.internalApiKey) {
    app.post(
      '/internal/fees',
      requireInternalKey(deps.internalApiKey),
      (req, res, next) => {
        void controller.createFeeInternal(req, res).catch(next);
      },
    );
  }

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });
  app.use(errorHandler);

  return app;
}
