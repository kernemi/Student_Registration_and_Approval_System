import { Router } from 'express';
import { requireAuth, requireRole } from '@uniflow/auth-middleware';
import type { PaymentsController } from '../controllers/payments.controller.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export interface PaymentsRouterOptions {
  controller: PaymentsController;
  jwtSecret: string;
}

export function createFeesRouter(options: PaymentsRouterOptions): Router {
  const { controller, jwtSecret } = options;
  const router = Router();
  router.use(requireAuth({ secret: jwtSecret }));

  router.post('/', requireRole('registrar'), asyncHandler(controller.createFee));
  router.get('/me', requireRole('student'), asyncHandler(controller.listMyFees));

  return router;
}

export function createPaymentsRouter(options: PaymentsRouterOptions): Router {
  const { controller, jwtSecret } = options;
  const router = Router();

  router.post('/callback', asyncHandler(controller.callback));
  router.post('/chapa/webhook', asyncHandler(controller.chapaWebhook));

  router.get(
    '/chapa/verify',
    requireAuth({ secret: jwtSecret }),
    requireRole('student'),
    asyncHandler(controller.chapaVerify),
  );

  router.get(
    '/fees/:feeId/receipt',
    requireAuth({ secret: jwtSecret }),
    asyncHandler(controller.getFeeReceipt),
  );

  router.get(
    '/admin/overview',
    requireAuth({ secret: jwtSecret }),
    requireRole('admin'),
    asyncHandler(controller.adminOverview),
  );

  router.post(
    '/admin/verify',
    requireAuth({ secret: jwtSecret }),
    requireRole('admin'),
    asyncHandler(controller.adminVerify),
  );

  router.post(
    '/checkout',
    requireAuth({ secret: jwtSecret }),
    requireRole('student'),
    asyncHandler(controller.checkout),
  );

  return router;
}

