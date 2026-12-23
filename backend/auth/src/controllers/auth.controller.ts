import type { Request, Response } from 'express';
import type { AuthService } from '../services/auth.service.js';

export interface AuthController {
  login(req: Request, res: Response): Promise<void>;
  me(req: Request, res: Response): Promise<void>;
  logout(req: Request, res: Response): Promise<void>;
  registrarPing(req: Request, res: Response): void;
  listUsers(req: Request, res: Response): Promise<void>;
  createUser(req: Request, res: Response): Promise<void>;
  updateUserRole(req: Request, res: Response): Promise<void>;
  updateUserStatus(req: Request, res: Response): Promise<void>;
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

    registrarPing(_req, res) {
      res.status(200).json({ ok: true, scope: 'registrar' });
    },

    async listUsers(_req, res) {
      res.status(200).json(await service.listUsers());
    },

    async createUser(req, res) {
      const created = await service.createUser(req.body);
      res.status(201).json(created);
    },

    async updateUserRole(req, res) {
      const updated = await service.updateUserRole(req.auth!.id, req.params.id ?? '', req.body);
      res.status(200).json(updated);
    },

    async updateUserStatus(req, res) {
      const updated = await service.setUserActive(req.auth!.id, req.params.id ?? '', req.body);
      res.status(200).json(updated);
    },
  };
}
