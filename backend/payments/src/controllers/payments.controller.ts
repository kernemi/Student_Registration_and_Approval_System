import type { Request, Response } from 'express';
import type { PaymentsService } from '../services/payments.service.js';

type RequestWithRawBody = Request & { rawBody?: Buffer };

export interface PaymentsController {
  createFee(req: Request, res: Response): Promise<void>;
  createFeeInternal(req: Request, res: Response): Promise<void>;
  listMyFees(req: Request, res: Response): Promise<void>;
  checkout(req: Request, res: Response): Promise<void>;
  callback(req: Request, res: Response): Promise<void>;
  chapaWebhook(req: Request, res: Response): Promise<void>;
  chapaVerify(req: Request, res: Response): Promise<void>;
  getFeeReceipt(req: Request, res: Response): Promise<void>;
  adminOverview(req: Request, res: Response): Promise<void>;
  adminVerify(req: Request, res: Response): Promise<void>;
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

    async chapaWebhook(req, res) {
      const rawBody = (req as RequestWithRawBody).rawBody;
      const signature =
        req.header('x-chapa-signature') ?? req.header('chapa-signature') ?? undefined;
      res.status(200).json(await service.handleChapaWebhook(req.body, rawBody, signature));
    },

    async chapaVerify(req, res) {
      res.status(200).json(await service.verifyChapaForStudent(req.auth!, req.query.tx_ref));
    },

    async getFeeReceipt(req, res) {
      res.status(200).json(await service.getFeeReceipt(req.auth!, req.params.feeId ?? ''));
    },

    async adminOverview(_req, res) {
      res.status(200).json(await service.listFeesOverview());
    },

    async adminVerify(req, res) {
      const ref = (req.body as { reference?: unknown } | undefined)?.reference;
      res.status(200).json(await service.verifyChapaForAdmin(ref));
    },
  };
}
