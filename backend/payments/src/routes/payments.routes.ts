import { Router } from 'express';
import { requireAuth, requireRole } from '@uniflow/auth-middleware';
import type { PaymentsController } from '../controllers/payments.controller.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export interface PaymentsRouterOptions {
  controller: PaymentsController;
  jwtSecret: string;
}

/** `/api/fees`: registrar creation + the student's own fee list. */
export function createFeesRouter(options: PaymentsRouterOptions): Router {
  const { controller, jwtSecret } = options;
  const router = Router();
  router.use(requireAuth({ secret: jwtSecret }));

  router.post('/', requireRole('registrar'), asyncHandler(controller.createFee));
  router.get('/me', requireRole('student'), asyncHandler(controller.listMyFees));

  return router;
}

/** `/api/payments`: student checkout + the public provider callback. */
export function createPaymentsRouter(options: PaymentsRouterOptions): Router {
  const { controller, jwtSecret } = options;
  const router = Router();

  // Provider-facing, verified by signature rather than a user token.
  router.post('/callback', asyncHandler(controller.callback));

  router.post(
    '/checkout',
    requireAuth({ secret: jwtSecret }),
    requireRole('student'),
    asyncHandler(controller.checkout),
  );

  return router;
}

