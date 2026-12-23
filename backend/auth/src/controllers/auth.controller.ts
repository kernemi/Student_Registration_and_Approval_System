import type { Request, Response } from 'express';
import type { AuthService } from '../services/auth.service.js';

export interface ServiceHealthStatus {
  name: string;
  url: string;
  status: 'up' | 'down' | 'unconfigured';
  latencyMs?: number;
}

const SERVICE_TARGETS: Array<{ name: string; envKey: string }> = [
  { name: 'auth', envKey: 'AUTH_URL' },
  { name: 'applications', envKey: 'APPLICATIONS_URL' },
  { name: 'documents', envKey: 'DOCUMENTS_URL' },
  { name: 'payments', envKey: 'PAYMENTS_URL' },
  { name: 'notifications', envKey: 'NOTIFICATIONS_URL' },
  { name: 'reports', envKey: 'REPORTS_URL' },
];

async function checkServicesHealth(): Promise<ServiceHealthStatus[]> {
  return Promise.all(
    SERVICE_TARGETS.map(async ({ name, envKey }): Promise<ServiceHealthStatus> => {
      if (name === 'auth') {
        return { name, url: 'self', status: 'up', latencyMs: 0 };
      }
      const rawUrl = process.env[envKey]?.trim().replace(/\/+$/, '');
      if (!rawUrl) {
        return { name, url: '', status: 'unconfigured' };
      }
      const started = Date.now();
      try {
        const res = await fetch(`${rawUrl}/healthz`, { signal: AbortSignal.timeout(5000) });
        return {
          name,
          url: rawUrl,
          status: res.ok ? 'up' : 'down',
          latencyMs: Date.now() - started,
        };
      } catch {
        return {
          name,
          url: rawUrl,
          status: 'down',
          latencyMs: Date.now() - started,
        };
      }
    }),
  );
}

export interface AuthController {
  login(req: Request, res: Response): Promise<void>;
  me(req: Request, res: Response): Promise<void>;
  logout(req: Request, res: Response): Promise<void>;
  registrarPing(req: Request, res: Response): void;
  listUsers(req: Request, res: Response): Promise<void>;
  createUser(req: Request, res: Response): Promise<void>;
  updateUserRole(req: Request, res: Response): Promise<void>;
  updateUserStatus(req: Request, res: Response): Promise<void>;
  resetUserPassword(req: Request, res: Response): Promise<void>;
  listAuditLogs(req: Request, res: Response): Promise<void>;
  createAuditLog(req: Request, res: Response): Promise<void>;
  systemHealth(req: Request, res: Response): Promise<void>;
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
      const created = await service.createUser(req.auth!, req.body);
      res.status(201).json(created);
    },

    async updateUserRole(req, res) {
      const updated = await service.updateUserRole(req.auth!, req.params.id ?? '', req.body);
      res.status(200).json(updated);
    },

    async updateUserStatus(req, res) {
      const updated = await service.setUserActive(req.auth!, req.params.id ?? '', req.body);
      res.status(200).json(updated);
    },

    async resetUserPassword(req, res) {
      const updated = await service.resetUserPassword(req.auth!, req.params.id ?? '', req.body);
      res.status(200).json(updated);
    },

    async listAuditLogs(req, res) {
      const limit = Number(req.query.limit ?? 100);
      res.status(200).json(await service.listAuditLogs(Number.isFinite(limit) ? limit : 100));
    },

    async createAuditLog(req, res) {
      await service.recordExternalAudit(req.auth!, req.body);
      res.status(201).json({ ok: true });
    },

    async systemHealth(_req, res) {
      const users = await service.listUsers();
      const services = await checkServicesHealth();
      res.status(200).json({
        checkedAt: new Date().toISOString(),
        users: {
          total: users.length,
          active: users.filter((u) => u.active).length,
          students: users.filter((u) => u.role === 'student').length,
          registrars: users.filter((u) => u.role === 'registrar').length,
          admins: users.filter((u) => u.role === 'admin').length,
          it: users.filter((u) => u.role === 'it').length,
        },
        services,
      });
    },
  };
}
