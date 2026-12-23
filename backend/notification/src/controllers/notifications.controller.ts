import type { Request, Response } from 'express';
import type { NotificationsService } from '../services/notifications.service.js';

export interface NotificationsController {
  list(req: Request, res: Response): Promise<void>;
  markRead(req: Request, res: Response): Promise<void>;
  broadcast(req: Request, res: Response): Promise<void>;
}

export function createNotificationsController(
  service: NotificationsService,
): NotificationsController {
  return {
    async list(req, res) {
      res.status(200).json(await service.list(req.auth!));
    },

    async markRead(req, res) {
      const notification = await service.markRead(req.auth!, req.params.id!, req.body);
      res.status(200).json(notification);
    },

    async broadcast(req, res) {
      res.status(201).json(await service.broadcast(req.auth!, req.body));
    },
  };
}
