// Express app factory. Dependencies are injected so API tests can run against
// an in-memory repository without PostgreSQL.
import express, { type Express } from 'express';
import type { UsersRepository } from './repositories/users.repository.js';
import { AuthService } from './services/auth.service.js';
import { createAuthController } from './controllers/auth.controller.js';
import { createAuthRouter } from './routes/auth.routes.js';
import { createRateLimiter } from './lib/rateLimit.js';
import { errorHandler } from './middleware/errorHandler.js';

export interface AppDependencies {
  users: UsersRepository;
  jwtSecret: string;
  jwtExpiresIn?: string | number;
  /** Maximum login attempts per window (default 5, Requirement 1.6). */
  rateLimitMax?: number;
  rateLimitWindowMs?: number;
  /** Injectable clock for deterministic rate-limit tests. */
  now?: () => number;
}

export function createApp(deps: AppDependencies): Express {
  const service = new AuthService(deps.users, deps.jwtSecret, deps.jwtExpiresIn ?? '8h');

  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1); // rate limit by the real client IP behind nginx
  app.use(express.json({ limit: '100kb' }));

  app.get('/healthz', (_req, res) => {
    res.status(200).json({ service: 'auth', status: 'ok' });
  });

  const loginRateLimiter = createRateLimiter({
    windowMs: deps.rateLimitWindowMs ?? 15 * 60 * 1000,
    max: deps.rateLimitMax ?? 5,
    now: deps.now,
  });

  app.use(
    '/api/auth',
    createAuthRouter({
      controller: createAuthController(service),
      jwtSecret: deps.jwtSecret,
      loadPrincipal: (id) => service.loadPrincipal(id),
      loginRateLimiter,
    }),
  );

  app.use((_req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Route not found' } });
  });
  app.use(errorHandler);

  return app;
}
