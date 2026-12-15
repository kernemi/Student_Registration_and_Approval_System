import { Router } from 'express';
import { requireAuth, requireRole } from '@uniflow/auth-middleware';
import type { ReportsService } from '../services/reports.service.js';
import { createReportsController } from '../controllers/reports.controller.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export interface ReportsRouterOptions {
  service: ReportsService;
  jwtSecret: string;
}

export function createReportsRouter(options: ReportsRouterOptions): Router {
  const { service, jwtSecret } = options;
  const controller = createReportsController(service);
  const router = Router();

  router.use(requireAuth({ secret: jwtSecret }));
  router.use(requireRole('registrar'));

  router.get('/applications', asyncHandler(controller.applicationsReport));

  return router;
}

