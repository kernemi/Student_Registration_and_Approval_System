import type {
  ApplicationReportRow,
  ReportFilters,
  ReportsRepository,
} from '../../src/repositories/reports.repository.js';

function matchesDate(value: Date | null, from?: string, to?: string): boolean {
  if (!from && !to) return true;
  if (!value) return false;
  const day = value.toISOString().slice(0, 10);
  if (from && day < from) return false;
  if (to && day > to) return false;
  return true;
}

export class InMemoryReportsRepository implements ReportsRepository {
  constructor(public rows: ApplicationReportRow[] = []) {}

  async listApplicationReport(filters: ReportFilters): Promise<ApplicationReportRow[]> {
    return this.rows
      .filter((row) => (filters.status ? row.status === filters.status : true))
      .filter((row) => (filters.department ? row.department === filters.department : true))
      .filter((row) => matchesDate(row.submittedAt, filters.from, filters.to))
      .sort((a, b) => {
        const aTime = a.submittedAt?.getTime() ?? -Infinity;
        const bTime = b.submittedAt?.getTime() ?? -Infinity;
        return bTime - aTime || a.applicationId.localeCompare(b.applicationId);
      });
  }
}
