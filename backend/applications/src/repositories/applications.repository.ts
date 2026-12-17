// Data access for the `applications` schema. The interface keeps the service
// layer free of PostgreSQL so API tests can run against an in-memory
// implementation (the same pattern as the Auth service).
import type { Pool } from 'pg';
import type { Status } from '../stateMachine.js';

export interface ApplicationRecord {
  id: string;
  studentId: string;
  status: Status;
  department: string;
  semester: string;
  personalData: Record<string, unknown>;
  submittedAt: Date | null;
  updatedAt: Date;
  reviewComment: string | null;
}

export interface CreateApplicationData {
  department: string;
  semester: string;
  personalData: Record<string, unknown>;
}

export interface UpdateApplicationData {
  department?: string;
  semester?: string;
  personalData?: Record<string, unknown>;
}

export interface ApplicationFilters {
  status?: Status;
  department?: string;
}

export interface StatusUpdateOptions {
  submittedAt?: Date;
  reviewComment?: string | null;
}

export interface ApplicationsRepository {
  create(studentId: string, data: CreateApplicationData): Promise<ApplicationRecord>;
  findById(id: string): Promise<ApplicationRecord | null>;
  findByStudent(studentId: string): Promise<ApplicationRecord[]>;
  list(filters: ApplicationFilters): Promise<ApplicationRecord[]>;
  update(id: string, data: UpdateApplicationData): Promise<ApplicationRecord | null>;
  updateStatus(
    id: string,
    status: Status,
    options?: StatusUpdateOptions,
  ): Promise<ApplicationRecord | null>;
}

interface ApplicationRow {
  id: string;
  student_id: string;
  status: Status;
  department: string;
  semester: string;
  personal_data: Record<string, unknown>;
  submitted_at: Date | null;
  updated_at: Date;
  review_comment: string | null;
}

const COLUMNS = `id, student_id, status, department, semester, personal_data,
                 submitted_at, updated_at, review_comment`;

function toRecord(row: ApplicationRow): ApplicationRecord {
  return {
    id: row.id,
    studentId: row.student_id,
    status: row.status,
    department: row.department,
    semester: row.semester,
    personalData: row.personal_data,
    submittedAt: row.submitted_at,
    updatedAt: row.updated_at,
    reviewComment: row.review_comment,
  };
}

export class PgApplicationsRepository implements ApplicationsRepository {
  constructor(private readonly pool: Pool) {}

  async create(studentId: string, data: CreateApplicationData): Promise<ApplicationRecord> {
    const { rows } = await this.pool.query<ApplicationRow>(
      `INSERT INTO applications.applications
         (student_id, status, department, semester, personal_data)
       VALUES ($1, 'DRAFT', $2, $3, $4::jsonb)
       RETURNING ${COLUMNS}`,
      [studentId, data.department, data.semester, JSON.stringify(data.personalData)],
    );
    return toRecord(rows[0]);
  }

  async findById(id: string): Promise<ApplicationRecord | null> {
    const { rows } = await this.pool.query<ApplicationRow>(
      `SELECT ${COLUMNS} FROM applications.applications WHERE id = $1 LIMIT 1`,
      [id],
    );
    return rows[0] ? toRecord(rows[0]) : null;
  }

  async findByStudent(studentId: string): Promise<ApplicationRecord[]> {
    const { rows } = await this.pool.query<ApplicationRow>(
      `SELECT ${COLUMNS}
         FROM applications.applications
        WHERE student_id = $1
        ORDER BY updated_at DESC, id`,
      [studentId],
    );
    return rows.map(toRecord);
  }

  async list(filters: ApplicationFilters): Promise<ApplicationRecord[]> {
    const conditions: string[] = [];
    const values: unknown[] = [];

    if (filters.status !== undefined) {
      values.push(filters.status);
      conditions.push(`status = $${values.length}`);
    }
    if (filters.department !== undefined) {
      values.push(filters.department);
      conditions.push(`department = $${values.length}`);
    }

    const where = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';
    const { rows } = await this.pool.query<ApplicationRow>(
      `SELECT ${COLUMNS}
         FROM applications.applications
         ${where}
        ORDER BY updated_at DESC, id`,
      values,
    );
    return rows.map(toRecord);
  }

  async update(id: string, data: UpdateApplicationData): Promise<ApplicationRecord | null> {
    const { rows } = await this.pool.query<ApplicationRow>(
      `UPDATE applications.applications
          SET department    = COALESCE($2, department),
              semester      = COALESCE($3, semester),
              personal_data = COALESCE($4::jsonb, personal_data),
              updated_at    = now()
        WHERE id = $1
        RETURNING ${COLUMNS}`,
      [
        id,
        data.department ?? null,
        data.semester ?? null,
        data.personalData === undefined ? null : JSON.stringify(data.personalData),
      ],
    );
    return rows[0] ? toRecord(rows[0]) : null;
  }

  async updateStatus(
    id: string,
    status: Status,
    options: StatusUpdateOptions = {},
  ): Promise<ApplicationRecord | null> {
    const { rows } = await this.pool.query<ApplicationRow>(
      `UPDATE applications.applications
          SET status         = $2,
              submitted_at   = COALESCE($3, submitted_at),
              review_comment = CASE WHEN $4::boolean THEN $5 ELSE review_comment END,
              updated_at     = now()
        WHERE id = $1
        RETURNING ${COLUMNS}`,
      [
        id,
        status,
        options.submittedAt ?? null,
        options.reviewComment !== undefined,
        options.reviewComment ?? null,
      ],
    );
    return rows[0] ? toRecord(rows[0]) : null;
  }
}
