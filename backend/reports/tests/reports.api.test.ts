import { describe, expect, it } from 'vitest';
import request from 'supertest';
import ExcelJS from 'exceljs';
import { signToken, type Role } from '@uniflow/auth-middleware';
import { createApp } from '../src/app.js';
import { InMemoryReportsRepository } from './helpers/inMemoryReports.js';
import type { ApplicationReportRow } from '../src/repositories/reports.repository.js';

const JWT_SECRET = 'test-secret';
const REGISTRAR = '33333333-3333-4333-8333-333333333333';
const STUDENT = '11111111-1111-4111-8111-111111111111';

function tokenFor(id: string, role: Role): string {
  return signToken({ id, role, name: role }, { secret: JWT_SECRET });
}

const registrar = () => `Bearer ${tokenFor(REGISTRAR, 'registrar')}`;
const student = () => `Bearer ${tokenFor(STUDENT, 'student')}`;

function makeRows(): ApplicationReportRow[] {
  return [
    {
      applicationId: 'aaaaaaaa-0000-4000-8000-000000000001',
      studentId: STUDENT,
      department: 'Software Engineering',
      semester: '2026-Fall',
      status: 'REJECTED',
      submittedAt: new Date('2026-10-01T10:00:00.000Z'),
      reviewComment: 'Incomplete transcript',
      feeId: null,
      feeAmount: null,
      feeStatus: null,
      paidAt: null,
    },
    {
      applicationId: 'aaaaaaaa-0000-4000-8000-000000000002',
      studentId: STUDENT,
      department: 'Software Engineering',
      semester: '2026-Fall',
      status: 'REGISTERED',
      submittedAt: new Date('2026-09-01T10:00:00.000Z'),
      reviewComment: null,
      feeId: 'ffffffff-0000-4000-8000-000000000001',
      feeAmount: 1500,
      feeStatus: 'paid',
      paidAt: new Date('2026-09-05T10:00:00.000Z'),
    },
    {
      applicationId: 'aaaaaaaa-0000-4000-8000-000000000003',
      studentId: '22222222-2222-4222-8222-222222222222',
      department: 'Computer Science',
      semester: '2026-Fall',
      status: 'REJECTED',
      submittedAt: new Date('2026-11-01T10:00:00.000Z'),
      reviewComment: 'Missing ID',
      feeId: null,
      feeAmount: null,
      feeStatus: null,
      paidAt: null,
    },
  ];
}

function makeApp(rows = makeRows()) {
  const repo = new InMemoryReportsRepository(rows);
  const app = createApp({ reports: repo, jwtSecret: JWT_SECRET });
  return { app, repo };
}

describe('GET /api/reports/applications', () => {
  it('returns a PDF for the registrar with row count header', async () => {
    const { app } = makeApp();

    const res = await request(app)
      .get('/api/reports/applications')
      .query({ status: 'REJECTED', department: 'Software Engineering', format: 'pdf' })
      .set('Authorization', registrar())
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('.pdf');
    expect(res.headers['x-report-row-count']).toBe('1');
    const body = res.body as Buffer;
    expect(Buffer.isBuffer(body)).toBe(true);
    expect(body.subarray(0, 4).toString('utf8')).toBe('%PDF');
    // pdfkit compresses page content, so assert the structural PDF shape instead
    // of raw text.
    expect(body.toString('latin1')).toContain('/Type /Page');
  });

  it('returns an XLSX workbook with the filtered rows', async () => {
    const { app } = makeApp();

    const res = await request(app)
      .get('/api/reports/applications')
      .query({ status: 'REJECTED', format: 'xlsx' })
      .set('Authorization', registrar())
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('spreadsheetml');
    expect(res.headers['x-report-row-count']).toBe('2');

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body as Buffer);
    const sheet = workbook.getWorksheet('Applications');
    expect(sheet).toBeDefined();
    // header row + 2 matching rows
    expect(sheet!.rowCount).toBe(3);
    expect(sheet!.getRow(2).getCell(1).value).toBe('aaaaaaaa-0000-4000-8000-000000000003');
    expect(sheet!.getRow(3).getCell(1).value).toBe('aaaaaaaa-0000-4000-8000-000000000001');
  });

  it('returns an empty but valid export when no rows match', async () => {
    const { app } = makeApp();

    const pdf = await request(app)
      .get('/api/reports/applications')
      .query({ status: 'DRAFT', format: 'pdf' })
      .set('Authorization', registrar())
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(pdf.status).toBe(200);
    expect(pdf.headers['x-report-row-count']).toBe('0');
    expect((pdf.body as Buffer).subarray(0, 4).toString('utf8')).toBe('%PDF');

    const xlsx = await request(app)
      .get('/api/reports/applications')
      .query({ status: 'DRAFT', format: 'xlsx' })
      .set('Authorization', registrar())
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });
    expect(xlsx.status).toBe(200);
    expect(xlsx.headers['x-report-row-count']).toBe('0');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(xlsx.body as Buffer);
    const sheet = workbook.getWorksheet('Applications');
    expect(sheet!.rowCount).toBe(1); // header only
  });

  it('rejects students with 403', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .get('/api/reports/applications')
      .set('Authorization', student());
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('rejects missing auth with 401', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/reports/applications');
    expect(res.status).toBe(401);
  });

  it('rejects invalid filters with 400', async () => {
    const { app } = makeApp();

    const badStatus = await request(app)
      .get('/api/reports/applications')
      .query({ status: 'NOT_A_STATUS' })
      .set('Authorization', registrar());
    expect(badStatus.status).toBe(400);
    expect(badStatus.body.error.code).toBe('VALIDATION_ERROR');

    const badDate = await request(app)
      .get('/api/reports/applications')
      .query({ from: '2026-13-99' })
      .set('Authorization', registrar());
    expect(badDate.status).toBe(400);
  });

  it('filters by date range inclusively', async () => {
    const { app } = makeApp();

    const res = await request(app)
      .get('/api/reports/applications')
      .query({ from: '2026-10-01', to: '2026-10-31', format: 'xlsx' })
      .set('Authorization', registrar())
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk) => chunks.push(Buffer.from(chunk)));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['x-report-row-count']).toBe('1');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(res.body as Buffer);
    const sheet = workbook.getWorksheet('Applications');
    expect(sheet!.getRow(2).getCell(1).value).toBe('aaaaaaaa-0000-4000-8000-000000000001');
  });
});

