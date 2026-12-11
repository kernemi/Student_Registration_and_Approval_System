import type { Request, Response } from 'express';
import type { AuthService } from '../services/auth.service.js';

export interface AuthController {
  login(req: Request, res: Response): Promise<void>;
  me(req: Request, res: Response): Promise<void>;
  logout(req: Request, res: Response): Promise<void>;
  registrarPing(req: Request, res: Response): void;
}

export function createAuthController(service: AuthService): AuthController {
  return {
    async login(req, res) {
      const result = await service.login(req.body);
      res.status(200).json(result);
    },

    async me(req, res) {
      const user = await service.me(req.auth!);
      res.status(200).json(user);
    },

    async logout(req, res) {
      await service.logout(req.auth!);
      res.status(204).end();
    },

    // Small registrar-only stub used to demonstrate 403 role enforcement
    // (Task 3 demo). Real registrar routes arrive with the Application service.
    registrarPing(_req, res) {
      res.status(200).json({ ok: true, scope: 'registrar' });
    },
  };
}
