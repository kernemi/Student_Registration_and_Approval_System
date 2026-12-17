import type { Request, Response } from 'express';
import type { DocumentsService } from '../services/documents.service.js';
import { MIME_BY_TYPE } from '../documentValidation.js';

export interface DocumentsController {
  upload(req: Request, res: Response): Promise<void>;
  list(req: Request, res: Response): Promise<void>;
  download(req: Request, res: Response): Promise<void>;
  remove(req: Request, res: Response): Promise<void>;
}

export function createDocumentsController(service: DocumentsService): DocumentsController {
  return {
    async upload(req, res) {
      const document = await service.upload(req.auth!, {
        applicationId: req.body?.applicationId,
        docType: req.body?.docType ?? req.body?.doc_type,
        file: req.file,
      });
      res.status(201).json(document);
    },

    async list(req, res) {
      res.status(200).json(await service.list(req.auth!, req.query.applicationId));
    },

    async download(req, res) {
      const { document, stream, size } = await service.open(req.auth!, req.params.id);

      res.status(200);
      res.setHeader('Content-Type', MIME_BY_TYPE[document.fileType]);
      res.setHeader('Content-Length', String(size));
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${document.docType}-${document.id}.${document.fileType}"`,
      );
      stream.on('error', () => res.destroy());
      stream.pipe(res);
    },

    async remove(req, res) {
      await service.remove(req.auth!, req.params.id);
      res.status(204).end();
    },
  };
}
