import { Router } from 'express';
import { requireAuth, requireRole } from '@uniflow/auth-middleware';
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

  // Student-only routes. `/me` is declared before `/:id` so it is never
  // interpreted as an application id.
  router.post('/', requireRole('student'), asyncHandler(controller.create));
  router.get('/me', requireRole('student'), asyncHandler(controller.listMine));

  // Registrar queue (Requirements 4.5).
  router.get('/', requireRole('registrar'), asyncHandler(controller.listForRegistrar));

  // Owner or registrar read; ownership is enforced in the service.
  router.get('/:id', asyncHandler(controller.get));

  router.put('/:id', requireRole('student'), asyncHandler(controller.update));
  router.post('/:id/submit', requireRole('student'), asyncHandler(controller.submit));

  // Registrar review workflow: pull SUBMITTED into review, then record a
  // decision (approve | reject | return) from UNDER_REVIEW.
  router.post('/:id/start-review', requireRole('registrar'), asyncHandler(controller.startReview));
  router.post('/:id/review', requireRole('registrar'), asyncHandler(controller.review));

  return router;
}

