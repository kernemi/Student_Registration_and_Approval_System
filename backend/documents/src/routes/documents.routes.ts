import { Router } from 'express';
import multer from 'multer';
import { requireAuth, requireRole } from '@uniflow/auth-middleware';
import type { DocumentsController } from '../controllers/documents.controller.js';
import { MAX_FILE_SIZE } from '../documentValidation.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export interface DocumentsRouterOptions {
  controller: DocumentsController;
  jwtSecret: string;
}

export function createDocumentsRouter(options: DocumentsRouterOptions): Router {
  const { controller, jwtSecret } = options;
  const router = Router();

  const upload = multer({
    storage: multer.memoryStorage(),
    limits: { fileSize: MAX_FILE_SIZE, files: 1 },
  });

  router.use(requireAuth({ secret: jwtSecret }));

  router.post(
    '/',
    requireRole('student'),
    upload.single('file'),
    asyncHandler(controller.upload),
  );

  // Owner or registrar may list/download; the service enforces ownership.
  router.get('/', asyncHandler(controller.list));
  router.get('/:id', asyncHandler(controller.download));

  router.delete('/:id', requireRole('student'), asyncHandler(controller.remove));

  return router;
}

