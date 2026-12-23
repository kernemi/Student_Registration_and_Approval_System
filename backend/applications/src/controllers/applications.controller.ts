import type { Request, Response } from 'express';
import type { ApplicationsService } from '../services/applications.service.js';

export interface ApplicationsController {
  create(req: Request, res: Response): Promise<void>;
  listMine(req: Request, res: Response): Promise<void>;
  listForRegistrar(req: Request, res: Response): Promise<void>;
  get(req: Request, res: Response): Promise<void>;
  update(req: Request, res: Response): Promise<void>;
  submit(req: Request, res: Response): Promise<void>;
  startReview(req: Request, res: Response): Promise<void>;
  review(req: Request, res: Response): Promise<void>;
  getSettings(req: Request, res: Response): Promise<void>;
  updateSettings(req: Request, res: Response): Promise<void>;
}

export function createApplicationsController(
  service: ApplicationsService,
): ApplicationsController {
  return {
    async create(req, res) {
      const application = await service.create(req.auth!, req.body);
      res.status(201).json(application);
    },

    async listMine(req, res) {
      res.status(200).json(await service.listMine(req.auth!));
    },

    async listForRegistrar(req, res) {
      res.status(200).json(await service.listForRegistrar(req.query));
    },

    async get(req, res) {
      res.status(200).json(await service.get(req.auth!, req.params.id));
    },

    async update(req, res) {
      res.status(200).json(await service.update(req.auth!, req.params.id, req.body));
    },

    async submit(req, res) {
      res.status(200).json(await service.submit(req.auth!, req.params.id));
    },

    async startReview(req, res) {
      const application = await service.startReview(req.auth!, req.params.id);
      res.status(200).json(application);
    },

    async review(req, res) {
      const application = await service.review(req.auth!, req.params.id, req.body);
      res.status(200).json(application);
    },

    async getSettings(_req, res) {
      res.status(200).json(await service.getSettings());
    },

    async updateSettings(req, res) {
      res.status(200).json(await service.updateSettings(req.body));
    },
  };
}
