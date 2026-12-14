import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import ExcelJS from 'exceljs';
import { InMemoryReportsRepository } from './helpers/inMemoryReports.js';
import type { ApplicationReportRow, ReportFilters, ReportStatus } from '../src/repositories/reports.repository.js';
import { exportReport } from '../src/services/reportExporter.js';

const statuses: ReportStatus[] = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'REJECTED',
  'RETURNED',
  'APPROVED',
  'AWAITING_PAYMENT',
  'REGISTERED',
];

const rowArb = fc.record({
  applicationId: fc.uuid(),
  studentId: fc.uuid(),
  department: fc.constantFrom('Software Engineering', 'Computer Science', 'IT'),
  semester: fc.constantFrom('2026-Fall', '2027-Spring'),
  status: fc.constantFrom(...statuses),
  submittedAt: fc.option(
    fc.integer({ min: Date.UTC(2026, 0, 1), max: Date.UTC(2026, 11, 31) }).map((ms) => new Date(ms)),
    { nil: null },
  ),
  reviewComment: fc.option(fc.string({ minLength: 1, maxLength: 30 }), { nil: null }),
  feeId: fc.option(fc.uuid(), { nil: null }),
  feeAmount: fc.option(fc.constantFrom(1500, 2000, 2500), { nil: null }),
  feeStatus: fc.option(fc.constantFrom('pending' as const, 'paid' as const), { nil: null }),
  paidAt: fc.option(
    fc.integer({ min: Date.UTC(2026, 0, 1), max: Date.UTC(2026, 11, 31) }).map((ms) => new Date(ms)),
    { nil: null },
  ),
});

const dateArb = fc
  .integer({ min: Date.UTC(2026, 0, 1), max: Date.UTC(2026, 11, 31) })
  .map((ms) => new Date(ms).toISOString().slice(0, 10));

const filtersArb = fc
  .record({
    status: fc.option(fc.constantFrom(...statuses), { nil: undefined }),
    department: fc.option(fc.constantFrom('Software Engineering', 'Computer Science', 'IT'), {
      nil: undefined,
    }),
    from: fc.option(dateArb, { nil: undefined }),
    to: fc.option(dateArb, { nil: undefined }),
  })
  .map((f) => {
    if (f.from && f.to && f.from > f.to) return { ...f, from: f.to, to: f.from };
    return f;
  });

function matches(row: ApplicationReportRow, filters: ReportFilters): boolean {
  if (filters.status && row.status !== filters.status) return false;
  if (filters.department && row.department !== filters.department) return false;
  const day = row.submittedAt ? row.submittedAt.toISOString().slice(0, 10) : null;
  if (filters.from) {
    if (!day || day < filters.from) return false;
  }
  if (filters.to) {
    if (!day || day > filters.to) return false;
  }
  return true;
}

describe('Property 13: Reports respect filters', () => {
  it('returns exactly the matching rows for any filter combination', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(rowArb, { maxLength: 25 }), filtersArb, async (rows, filters) => {
        const repo = new InMemoryReportsRepository(rows);
        const result = await repo.listApplicationReport(filters);

        const expected = rows.filter((row) => matches(row, filters));
        expect(result).toHaveLength(expected.length);
        expect(result.every((row) => matches(row, filters))).toBe(true);

        const ids = result.map((r) => r.applicationId).sort();
        const expectedIds = expected.map((r) => r.applicationId).sort();
        expect(ids).toEqual(expectedIds);
      }),
      { numRuns: 100 },
    );
  });

  it('produces a valid empty PDF and XLSX when no rows match', async () => {
    const rows: ApplicationReportRow[] = [
      {
        applicationId: 'aaaaaaaa-0000-4000-8000-000000000001',
        studentId: '11111111-1111-4111-8111-111111111111',
        department: 'Software Engineering',
        semester: '2026-Fall',
        status: 'REJECTED',
        submittedAt: new Date('2026-10-01T00:00:00.000Z'),
        reviewComment: null,
        feeId: null,
        feeAmount: null,
        feeStatus: null,
        paidAt: null,
      },
    ];
    const filters: ReportFilters = { status: 'DRAFT' };
    const repo = new InMemoryReportsRepository(rows);
    const result = await repo.listApplicationReport(filters);
    expect(result).toEqual([]);

    const pdf = await exportReport(result, 'pdf');
    expect(pdf.contentType).toBe('application/pdf');
    expect(pdf.body.subarray(0, 4).toString('utf8')).toBe('%PDF');
    expect(pdf.body.length).toBeGreaterThan(100);

    const xlsx = await exportReport(result, 'xlsx');
    expect(xlsx.contentType).toContain('spreadsheetml');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsx.body);
    const sheet = workbook.getWorksheet('Applications');
    expect(sheet).toBeDefined();
    expect(sheet!.rowCount).toBe(1);
  });
});
