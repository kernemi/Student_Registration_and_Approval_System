import { Router, type RequestHandler } from 'express';
import { requireAuth, requireRole, type Role } from '@uniflow/auth-middleware';
import type { AuthController } from '../controllers/auth.controller.js';
import { asyncHandler } from '../lib/asyncHandler.js';

export interface AuthRouterOptions {
  controller: AuthController;
  jwtSecret: string;
  loadPrincipal: (id: string) => Promise<{ id: string; role: Role; name?: string } | null>;
  loginRateLimiter: RequestHandler;
}

export function createAuthRouter(options: AuthRouterOptions): Router {
  const { controller, jwtSecret, loadPrincipal, loginRateLimiter } = options;
  const authenticated = requireAuth({ secret: jwtSecret, loadUser: loadPrincipal });
  const registrarOnly = requireRole('registrar');
  const adminOnly = requireRole('admin');

  const router = Router();

  router.post('/login', loginRateLimiter, asyncHandler(controller.login));
  router.get('/me', authenticated, asyncHandler(controller.me));
  router.post('/logout', authenticated, asyncHandler(controller.logout));
  router.get('/registrar/ping', authenticated, registrarOnly, controller.registrarPing);

  router.get('/admin/users', authenticated, adminOnly, asyncHandler(controller.listUsers));
  router.post('/admin/users', authenticated, adminOnly, asyncHandler(controller.createUser));
  router.patch('/admin/users/:id/role', authenticated, adminOnly, asyncHandler(controller.updateUserRole));
  router.patch('/admin/users/:id/status', authenticated, adminOnly, asyncHandler(controller.updateUserStatus));

  return router;
}
