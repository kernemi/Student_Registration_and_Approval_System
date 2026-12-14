import { apiDownload } from './api.js';

export type ReportFormat = 'pdf' | 'xlsx';

export interface ReportFilters {
  status?: string;
  department?: string;
  from?: string;
  to?: string;
  format?: ReportFormat;
}

function buildQuery(filters: ReportFilters): string {
  const params = new URLSearchParams();
  if (filters.status) params.set('status', filters.status);
  if (filters.department) params.set('department', filters.department);
  if (filters.from) params.set('from', filters.from);
  if (filters.to) params.set('to', filters.to);
  if (filters.format) params.set('format', filters.format);
  const qs = params.toString();
  return qs ? `?${qs}` : '';
}

/** Download a registrar report through the authenticated API. */
export async function downloadApplicationsReport(filters: ReportFilters): Promise<void> {
  const format = filters.format ?? 'pdf';
  const { blob, filename } = await apiDownload(
    `/api/reports/applications${buildQuery({ ...filters, format })}`,
  );
  const fallback = `applications-report.${format}`;
  const url = URL.createObjectURL(blob);
  try {
    const anchor = window.document.createElement('a');
    anchor.href = url;
    anchor.download = filename ?? fallback;
    anchor.rel = 'noopener';
    window.document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}
