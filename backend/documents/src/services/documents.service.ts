// Document upload/download orchestration: validate first, authorize against
// the parent application, store in MinIO, then record metadata (Requirements
// 3.1–3.5). Validation is pure and lives in documentValidation.ts.
import { createHash } from 'node:crypto';
import type { Readable } from 'node:stream';
import { z } from 'zod';
import type { AuthenticatedUser } from '@uniflow/auth-middleware';
import {
  DOC_TYPES,
  MIME_BY_TYPE,
  validateDocument,
  type DocType,
  type FileType,
} from '../documentValidation.js';
import {
  badRequest,
  conflict,
  forbidden,
  notFound,
} from '../lib/httpError.js';
import {
  DuplicateDocumentError,
  type ApplicationOwner,
  type DocumentRecord,
  type DocumentsRepository,
} from '../repositories/documents.repository.js';
import {
  ObjectNotFoundError,
  type DocumentStorage,
} from '../storage.js';

const uploadSchema = z.object({
  applicationId: z.string().uuid('applicationId must be a valid UUID'),
  docType: z.enum(DOC_TYPES).default('other'),
});

const applicationIdSchema = z.string().uuid('applicationId must be a valid UUID');
const documentIdSchema = z.string().uuid('id must be a valid UUID');

/** The snake_case representation defined by contracts/openapi/openapi.yaml. */
export interface DocumentView {
  id: string;
  application_id: string;
  doc_type: DocType;
  type: FileType;
  size_bytes: number;
  uploaded_at: string;
}

export interface UploadedFile {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

export function toDocumentView(record: DocumentRecord): DocumentView {
  return {
    id: record.id,
    application_id: record.applicationId,
    doc_type: record.docType,
    type: record.fileType,
    size_bytes: record.sizeBytes,
    uploaded_at: record.uploadedAt.toISOString(),
  };
}

export interface DocumentStream {
  document: DocumentRecord;
  stream: Readable;
  size: number;
}

export class DocumentsService {
  constructor(
    private readonly documents: DocumentsRepository,
    private readonly storage: DocumentStorage,
  ) {}

  async upload(
    principal: AuthenticatedUser,
    input: { applicationId: unknown; docType: unknown; file?: UploadedFile },
  ): Promise<DocumentView> {
    if (principal.role !== 'student') throw forbidden('Only students can upload documents');

    const body = uploadSchema.parse({
      applicationId: input.applicationId,
      docType: input.docType ?? undefined,
    });

    if (!input.file) {
      throw badRequest('FILE_REQUIRED', 'A file is required');
    }

    const validation = validateDocument({
      buffer: input.file.buffer,
      filename: input.file.originalname,
      mimeType: input.file.mimetype,
      size: input.file.size,
    });
    if (!validation.ok) {
      throw badRequest(validation.code, validation.reason);
    }

    const application = await this.requireApplication(body.applicationId);
    if (application.studentId !== principal.id) {
      throw forbidden('You can only attach documents to your own application');
    }

    const fileType = validation.fileType;
    // Key derived from application + content hash: re-uploading the same bytes
    // to the same application produces the same key and is rejected as a
    // duplicate (Requirements 3.3).
    const hash = createHash('sha256').update(input.file.buffer).digest('hex');
    const key = `documents/${body.applicationId}/${hash}.${fileType}`;

    await this.storage.putObject(key, input.file.buffer, MIME_BY_TYPE[fileType]);

    try {
      const record = await this.documents.create({
        applicationId: body.applicationId,
        docType: body.docType as DocType,
        minioKey: key,
        fileType,
        sizeBytes: input.file.size,
      });
      return toDocumentView(record);
    } catch (error) {
      if (error instanceof DuplicateDocumentError) {
        // The object already holds exactly these bytes, so leave it in place.
        throw conflict();
      }
      await this.storage.removeObject(key).catch(() => undefined);
      throw error;
    }
  }

  async list(principal: AuthenticatedUser, applicationId: unknown): Promise<DocumentView[]> {
    const id = applicationIdSchema.parse(applicationId);
    const application = await this.requireApplication(id);
    this.assertCanRead(principal, application);

    const records = await this.documents.listByApplication(id);
    return records.map(toDocumentView);
  }

  async open(principal: AuthenticatedUser, id: unknown): Promise<DocumentStream> {
    const documentId = documentIdSchema.parse(id);
    const found = await this.documents.findById(documentId);
    if (!found) throw notFound();

    if (principal.role !== 'registrar' && found.studentId !== principal.id) {
      throw forbidden();
    }

    try {
      const object = await this.storage.getObject(found.document.minioKey);
      return { document: found.document, stream: object.stream, size: object.size };
    } catch (error) {
      if (error instanceof ObjectNotFoundError) {
        throw notFound('Document content is missing from storage');
      }
      throw error;
    }
  }

  async remove(principal: AuthenticatedUser, id: unknown): Promise<void> {
    const documentId = documentIdSchema.parse(id);
    const found = await this.documents.findById(documentId);
    if (!found) throw notFound();

    if (found.studentId !== principal.id) {
      throw forbidden('You can only delete your own documents');
    }

    await this.storage.removeObject(found.document.minioKey);
    const removed = await this.documents.delete(documentId);
    if (!removed) throw notFound();
  }

  private async requireApplication(applicationId: string): Promise<ApplicationOwner> {
    const application = await this.documents.findApplication(applicationId);
    if (!application) throw notFound('Application not found');
    return application;
  }

  private assertCanRead(principal: AuthenticatedUser, application: ApplicationOwner): void {
    if (principal.role !== 'registrar' && application.studentId !== principal.id) {
      throw forbidden('You do not have permission to access these documents');
    }
  }
}

