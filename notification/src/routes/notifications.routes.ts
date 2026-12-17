import { Router } from 'express';
import { requireAuth } from '../middleware/auth.js';
import type { NotificationsController } from '../controllers/notifications.controller.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export interface NotificationsRouterOptions {
  controller: NotificationsController;
  jwtSecret: string;
}

/** `/api/notifications`: both roles read and mark only their own rows. */
export function createNotificationsRouter(options: NotificationsRouterOptions): Router {
  const { controller, jwtSecret } = options;
  const router = Router();
  router.use(requireAuth({ secret: jwtSecret }));

  router.get('/', asyncHandler(controller.list));
  router.patch('/:id', asyncHandler(controller.markRead));

  return router;
}

