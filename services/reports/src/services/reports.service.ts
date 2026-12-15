import { z } from 'zod';
import type { AuthenticatedUser } from '@uniflow/auth-middleware';
import { forbidden } from '../lib/httpError.js';
import {
  REPORT_STATUSES,
  type ReportFilters,
  type ReportsRepository,
} from '../repositories/reports.repository.js';
import { exportReport, type ReportExport, type ReportFormat } from './reportExporter.js';

const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'must be YYYY-MM-DD')
  .refine((value) => {
    const [y, m, d] = value.split('-').map(Number);
    const date = new Date(Date.UTC(y, m - 1, d));
    return (
      date.getUTCFullYear() === y &&
      date.getUTCMonth() === m - 1 &&
      date.getUTCDate() === d
    );
  }, 'must be a real calendar date');

const filtersSchema = z
  .object({
    status: z.enum(REPORT_STATUSES).optional(),
    department: z.string().trim().min(1).max(120).optional(),
    from: dateString.optional(),
    to: dateString.optional(),
    format: z.enum(['pdf', 'xlsx']).optional().default('pdf'),
  })
  .refine((value) => !value.from || !value.to || value.from <= value.to, {
    message: 'from must be on or before to',
    path: ['from'],
  });

export class ReportsService {
  constructor(private readonly reports: ReportsRepository) {}

  /** Registrar-only filtered report (Requirements 8.1-8.5). */
  async generateApplicationReport(
    principal: AuthenticatedUser,
    input: unknown,
  ): Promise<ReportExport & { rowCount: number; filters: ReportFilters; format: ReportFormat }> {
    if (principal.role !== 'registrar') {
      throw forbidden();
    }
    const parsed = filtersSchema.parse(input);
    const filters: ReportFilters = {
      status: parsed.status,
      department: parsed.department,
      from: parsed.from,
      to: parsed.to,
    };
    const rows = await this.reports.listApplicationReport(filters);
    const exported = await exportReport(rows, parsed.format);
    return { ...exported, rowCount: rows.length, filters, format: parsed.format };
  }
}

