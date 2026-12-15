import PDFDocument from 'pdfkit';
import ExcelJS from 'exceljs';
import type { ApplicationReportRow } from '../repositories/reports.repository.js';

export type ReportFormat = 'pdf' | 'xlsx';

export interface ReportExport {
  body: Buffer;
  contentType: string;
  filename: string;
}

function formatDate(value: Date | null): string {
  if (!value) return '';
  return value.toISOString().slice(0, 10);
}

function formatAmount(value: number | null): string {
  if (value === null || Number.isNaN(value)) return '';
  return value.toFixed(2);
}

function rowValues(row: ApplicationReportRow): string[] {
  return [
    row.applicationId,
    row.studentId,
    row.department,
    row.semester,
    row.status,
    formatDate(row.submittedAt),
    row.reviewComment ?? '',
    row.feeId ?? '',
    formatAmount(row.feeAmount),
    row.feeStatus ?? '',
    formatDate(row.paidAt),
  ];
}

const COLUMNS = [
  'Application ID',
  'Student ID',
  'Department',
  'Semester',
  'Status',
  'Submitted',
  'Review comment',
  'Fee ID',
  'Fee amount',
  'Fee status',
  'Paid at',
] as const;

export async function exportPdf(rows: ApplicationReportRow[]): Promise<Buffer> {
  const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
  const chunks: Buffer[] = [];
  doc.on('data', (chunk: Buffer) => chunks.push(chunk));

  const done = new Promise<Buffer>((resolve, reject) => {
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);
  });

  doc.fontSize(16).text('UniFlow Application Report', { continued: false });
  doc.moveDown(0.2);
  doc.fontSize(9).fillColor('#555555').text(`Generated: ${new Date().toISOString()}`);
  doc.text(`Rows: ${rows.length}`);
  doc.moveDown(0.8);
  doc.fillColor('#000000');

  if (rows.length === 0) {
    doc.fontSize(11).text('No applications matched the selected filters.');
    doc.end();
    return done;
  }

  const colWidths = [92, 92, 80, 50, 72, 55, 95, 92, 45, 40, 55];
  const startX = doc.page.margins.left;
  let y = doc.y;

  const drawRow = (values: readonly string[], bold: boolean): void => {
    const height = 16;
    const pageBottom = doc.page.height - doc.page.margins.bottom;
    if (y + height > pageBottom) {
      doc.addPage();
      y = doc.page.margins.top;
    }
    doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(7);
    let x = startX;
    values.forEach((value, index) => {
      const width = colWidths[index] ?? 60;
      doc.text(String(value ?? ''), x + 2, y + 4, {
        width: width - 4,
        height: height - 4,
        ellipsis: true,
        lineBreak: false,
      });
      x += width;
    });
    y += height;
    doc
      .moveTo(startX, y)
      .lineTo(startX + colWidths.reduce((a, b) => a + b, 0), y)
      .strokeColor('#dddddd')
      .lineWidth(0.5)
      .stroke();
  };

  drawRow(COLUMNS, true);
  for (const row of rows) {
    drawRow(rowValues(row), false);
  }

  doc.end();
  return done;
}

export async function exportXlsx(rows: ApplicationReportRow[]): Promise<Buffer> {
  const workbook = new ExcelJS.Workbook();
  workbook.creator = 'UniFlow Report Service';
  workbook.created = new Date();

  const sheet = workbook.addWorksheet('Applications');
  sheet.columns = [
    { header: COLUMNS[0], key: 'applicationId', width: 38 },
    { header: COLUMNS[1], key: 'studentId', width: 38 },
    { header: COLUMNS[2], key: 'department', width: 24 },
    { header: COLUMNS[3], key: 'semester', width: 14 },
    { header: COLUMNS[4], key: 'status', width: 18 },
    { header: COLUMNS[5], key: 'submittedAt', width: 14 },
    { header: COLUMNS[6], key: 'reviewComment', width: 30 },
    { header: COLUMNS[7], key: 'feeId', width: 38 },
    { header: COLUMNS[8], key: 'feeAmount', width: 12 },
    { header: COLUMNS[9], key: 'feeStatus', width: 12 },
    { header: COLUMNS[10], key: 'paidAt', width: 14 },
  ];
  sheet.getRow(1).font = { bold: true };

  for (const row of rows) {
    sheet.addRow({
      applicationId: row.applicationId,
      studentId: row.studentId,
      department: row.department,
      semester: row.semester,
      status: row.status,
      submittedAt: formatDate(row.submittedAt),
      reviewComment: row.reviewComment ?? '',
      feeId: row.feeId ?? '',
      feeAmount: row.feeAmount,
      feeStatus: row.feeStatus ?? '',
      paidAt: formatDate(row.paidAt),
    });
  }

  // Always produce a valid workbook, including the no-match case.
  sheet.autoFilter = { from: 'A1', to: 'K1' };
  const buffer = await workbook.xlsx.writeBuffer();
  return Buffer.from(buffer);
}

export async function exportReport(
  rows: ApplicationReportRow[],
  format: ReportFormat,
): Promise<ReportExport> {
  const date = new Date().toISOString().slice(0, 10);
  if (format === 'xlsx') {
    return {
      body: await exportXlsx(rows),
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `applications-report-${date}.xlsx`,
    };
  }
  return {
    body: await exportPdf(rows),
    contentType: 'application/pdf',
    filename: `applications-report-${date}.pdf`,
  };
}

