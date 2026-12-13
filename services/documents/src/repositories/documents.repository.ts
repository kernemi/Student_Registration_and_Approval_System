// Data access for the documents service. The document rows live in
// `applications.documents`; the only read outside that table is the parent
// application's `student_id`, needed to authorize uploads, downloads and
// deletes (Requirements 3.1, 3.4, 3.5). The service never writes outside its
// own documents table.
import type { Pool } from 'pg';
import type { DocType, FileType } from '../documentValidation.js';

export interface DocumentRecord {
  id: string;
  applicationId: string;
  docType: DocType;
  minioKey: string;
  fileType: FileType;
  sizeBytes: number;
  uploadedAt: Date;
}

export interface ApplicationOwner {
  id: string;
  studentId: string;
}

export interface DocumentWithOwner {
  document: DocumentRecord;
  studentId: string;
}

export interface CreateDocumentData {
  applicationId: string;
  docType: DocType;
  minioKey: string;
  fileType: FileType;
  sizeBytes: number;
}

export class DuplicateDocumentError extends Error {
  constructor() {
    super('This document has already been uploaded');
    this.name = 'DuplicateDocumentError';
  }
}

export interface DocumentsRepository {
  findApplication(applicationId: string): Promise<ApplicationOwner | null>;
  create(data: CreateDocumentData): Promise<DocumentRecord>;
  findById(id: string): Promise<DocumentWithOwner | null>;
  listByApplication(applicationId: string): Promise<DocumentRecord[]>;
  delete(id: string): Promise<boolean>;
}

interface DocumentRow {
  id: string;
  application_id: string;
  doc_type: DocType;
  minio_key: string;
  type: FileType;
  size_bytes: number;
  uploaded_at: Date;
}

interface DocumentWithOwnerRow extends DocumentRow {
  student_id: string;
}

const COLUMNS = `id, application_id, doc_type, minio_key, type, size_bytes, uploaded_at`;

function toRecord(row: DocumentRow): DocumentRecord {
  return {
    id: row.id,
    applicationId: row.application_id,
    docType: row.doc_type,
    minioKey: row.minio_key,
    fileType: row.type,
    sizeBytes: row.size_bytes,
    uploadedAt: row.uploaded_at,
  };
}

export class PgDocumentsRepository implements DocumentsRepository {
  constructor(private readonly pool: Pool) {}

  async findApplication(applicationId: string): Promise<ApplicationOwner | null> {
    const { rows } = await this.pool.query<{ id: string; student_id: string }>(
      `SELECT id, student_id FROM applications.applications WHERE id = $1 LIMIT 1`,
      [applicationId],
    );
    const row = rows[0];
    return row ? { id: row.id, studentId: row.student_id } : null;
  }

  async create(data: CreateDocumentData): Promise<DocumentRecord> {
    try {
      const { rows } = await this.pool.query<DocumentRow>(
        `INSERT INTO applications.documents
           (application_id, doc_type, minio_key, type, size_bytes)
         VALUES ($1, $2, $3, $4, $5)
         RETURNING ${COLUMNS}`,
        [data.applicationId, data.docType, data.minioKey, data.fileType, data.sizeBytes],
      );
      return toRecord(rows[0]);
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        throw new DuplicateDocumentError();
      }
      throw error;
    }
  }

  async findById(id: string): Promise<DocumentWithOwner | null> {
    const { rows } = await this.pool.query<DocumentWithOwnerRow>(
      `SELECT d.id, d.application_id, d.doc_type, d.minio_key, d.type,
              d.size_bytes, d.uploaded_at, a.student_id
         FROM applications.documents d
         JOIN applications.applications a ON a.id = d.application_id
        WHERE d.id = $1
        LIMIT 1`,
      [id],
    );
    const row = rows[0];
    return row ? { document: toRecord(row), studentId: row.student_id } : null;
  }

  async listByApplication(applicationId: string): Promise<DocumentRecord[]> {
    const { rows } = await this.pool.query<DocumentRow>(
      `SELECT ${COLUMNS}
         FROM applications.documents
        WHERE application_id = $1
        ORDER BY uploaded_at DESC, id`,
      [applicationId],
    );
    return rows.map(toRecord);
  }

  async delete(id: string): Promise<boolean> {
    const { rowCount } = await this.pool.query(
      `DELETE FROM applications.documents WHERE id = $1`,
      [id],
    );
    return (rowCount ?? 0) > 0;
  }
}
