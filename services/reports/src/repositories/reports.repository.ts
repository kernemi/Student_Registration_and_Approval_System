// Read-only access to application+payment data (Requirement 8.1). The production
// repository runs the query as the `report_reader` role, which has SELECT only on
// the applications and payments schemas (database/init.sql, design.md §2.1).
import type { Pool } from 'pg';

export const REPORT_STATUSES = [
  'DRAFT',
  'SUBMITTED',
  'UNDER_REVIEW',
  'REJECTED',
  'RETURNED',
  'APPROVED',
  'AWAITING_PAYMENT',
  'REGISTERED',
] as const;

export type ReportStatus = (typeof REPORT_STATUSES)[number];

export interface ReportFilters {
  status?: ReportStatus;
  department?: string;
  /** Inclusive lower bound on application submission date (UTC day). */
  from?: string;
  /** Inclusive upper bound on application submission date (UTC day). */
  to?: string;
}

export interface ApplicationReportRow {
  applicationId: string;
  studentId: string;
  department: string;
  semester: string;
  status: ReportStatus;
  submittedAt: Date | null;
  reviewComment: string | null;
  feeId: string | null;
  feeAmount: number | null;
  feeStatus: 'pending' | 'paid' | null;
  paidAt: Date | null;
}

export interface ReportsRepository {
  listApplicationReport(filters: ReportFilters): Promise<ApplicationReportRow[]>;
}

interface ReportDbRow {
  application_id: string;
  student_id: string;
  department: string;
  semester: string;
  status: ReportStatus;
  submitted_at: Date | string | null;
  review_comment: string | null;
  fee_id: string | null;
  fee_amount: string | number | null;
  fee_status: 'pending' | 'paid' | null;
  paid_at: Date | string | null;
}

function toRow(row: ReportDbRow): ApplicationReportRow {
  return {
    applicationId: row.application_id,
    studentId: row.student_id,
    department: row.department,
    semester: row.semester,
    status: row.status,
    submittedAt: row.submitted_at ? new Date(row.submitted_at) : null,
    reviewComment: row.review_comment,
    feeId: row.fee_id,
    feeAmount: row.fee_amount === null ? null : Number(row.fee_amount),
    feeStatus: row.fee_status,
    paidAt: row.paid_at ? new Date(row.paid_at) : null,
  };
}

function isSafeRoleName(role: string): boolean {
  return /^[a-zA-Z_][a-zA-Z0-9_]*$/.test(role);
}

export class PgReportsRepository implements ReportsRepository {
  constructor(
    private readonly pool: Pool,
    private readonly reportRole = 'report_reader',
  ) {
    if (!isSafeRoleName(this.reportRole)) {
      throw new Error('REPORT_DB_ROLE must be a simple SQL identifier');
    }
  }

  async listApplicationReport(filters: ReportFilters): Promise<ApplicationReportRow[]> {
    const values: unknown[] = [];
    const conditions: string[] = [];

    if (filters.status) {
      values.push(filters.status);
      conditions.push(`a.status = $${values.length}`);
    }
    if (filters.department) {
      values.push(filters.department);
      conditions.push(`a.department = $${values.length}`);
    }
    if (filters.from) {
      values.push(filters.from);
      conditions.push(`a.submitted_at::date >= $${values.length}::date`);
    }
    if (filters.to) {
      values.push(filters.to);
      conditions.push(`a.submitted_at::date <= $${values.length}::date`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const sql = `
      SELECT
        a.id AS application_id,
        a.student_id,
        a.department,
        a.semester,
        a.status,
        a.submitted_at,
        a.review_comment,
        f.id AS fee_id,
        f.amount AS fee_amount,
        f.status AS fee_status,
        p.paid_at
      FROM applications.applications a
      LEFT JOIN payments.fees f ON f.application_id = a.id
      LEFT JOIN LATERAL (
        SELECT paid_at
          FROM payments.payments
         WHERE fee_id = f.id AND status = 'verified'
         ORDER BY paid_at DESC NULLS LAST, id DESC
         LIMIT 1
      ) p ON TRUE
      ${where}
      ORDER BY a.submitted_at DESC NULLS LAST, a.updated_at DESC, a.id`;

    const client = await this.pool.connect();
    try {
      await client.query('BEGIN READ ONLY');
      // The role is a validated SQL identifier and NOLOGIN; SET LOCAL limits it
      // to this read transaction (documented cross-schema read, design.md §2.1).
      await client.query(`SET LOCAL ROLE ${this.reportRole}`);
      const { rows } = await client.query<ReportDbRow>(sql, values);
      await client.query('COMMIT');
      return rows.map(toRow);
    } catch (error) {
      await client.query('ROLLBACK').catch(() => undefined);
      throw error;
    } finally {
      client.release();
    }
  }
}
