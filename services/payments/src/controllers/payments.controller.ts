import type { Request, Response } from 'express';
import type { PaymentsService } from '../services/payments.service.js';

export interface PaymentsController {
  createFee(req: Request, res: Response): Promise<void>;
  createFeeInternal(req: Request, res: Response): Promise<void>;
  listMyFees(req: Request, res: Response): Promise<void>;
  checkout(req: Request, res: Response): Promise<void>;
  callback(req: Request, res: Response): Promise<void>;
}

export function createPaymentsController(service: PaymentsService): PaymentsController {
  return {
    async createFee(req, res) {
      const fee = await service.createFee(req.auth!, req.body);
      res.status(201).json(fee);
    },

    async createFeeInternal(req, res) {
      const fee = await service.createFeeForApproval(req.body);
      res.status(200).json(fee);
    },

    async listMyFees(req, res) {
      res.status(200).json(await service.listMyFees(req.auth!));
    },

    async checkout(req, res) {
      res.status(200).json(await service.checkout(req.auth!, req.body));
    },

    async callback(req, res) {
      res.status(200).json(await service.callback(req.body));
    },
  };
}
