import { Router } from 'express';
import { requireAnyRole, requireAuth, requireRole } from '@uniflow/auth-middleware';
import type { ApplicationsController } from '../controllers/applications.controller.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export interface ApplicationsRouterOptions {
  controller: ApplicationsController;
  jwtSecret: string;
}

export function createApplicationsRouter(options: ApplicationsRouterOptions): Router {
  const { controller, jwtSecret } = options;
  const authenticated = requireAuth({ secret: jwtSecret });

  const router = Router();
  router.use(authenticated);

  router.get('/settings', asyncHandler(controller.getSettings));
  router.put('/admin/settings', requireRole('admin'), asyncHandler(controller.updateSettings));

  router.post('/', requireRole('student'), asyncHandler(controller.create));
  router.get('/me', requireRole('student'), asyncHandler(controller.listMine));

  router.get('/', requireAnyRole('registrar', 'admin'), asyncHandler(controller.listForRegistrar));

  router.get('/:id', asyncHandler(controller.get));

  router.put('/:id', requireRole('student'), asyncHandler(controller.update));
  router.post('/:id/submit', requireRole('student'), asyncHandler(controller.submit));

  router.post('/:id/start-review', requireRole('registrar'), asyncHandler(controller.startReview));
  router.post('/:id/review', requireRole('registrar'), asyncHandler(controller.review));

  return router;
}
