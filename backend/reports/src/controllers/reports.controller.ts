import type { Request, Response } from 'express';
import type { AuthenticatedUser } from '@uniflow/auth-middleware';
import type { ReportsService } from '../services/reports.service.js';

export function createReportsController(service: ReportsService) {
  return {
    async applicationsReport(req: Request, res: Response): Promise<void> {
      const report = await service.generateApplicationReport(
        req.auth as AuthenticatedUser,
        req.query,
      );
      res.status(200);
      res.setHeader('Content-Type', report.contentType);
      res.setHeader('Content-Disposition', `attachment; filename="${report.filename}"`);
      res.setHeader('X-Report-Row-Count', String(report.rowCount));
      res.send(report.body);
    },
  };
}

