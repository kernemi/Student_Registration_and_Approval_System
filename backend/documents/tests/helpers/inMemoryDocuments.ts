import { randomUUID } from 'node:crypto';
import { Readable } from 'node:stream';
import type { DocType, FileType } from '../../src/documentValidation.js';
import {
  DuplicateDocumentError,
  type ApplicationOwner,
  type CreateDocumentData,
  type DocumentRecord,
  type DocumentWithOwner,
  type DocumentsRepository,
} from '../../src/repositories/documents.repository.js';
import {
  ObjectNotFoundError,
  type DocumentStorage,
  type StoredObject,
} from '../../src/storage.js';

export interface SeedApplicationInput {
  id?: string;
  studentId: string;
}

export interface SeedDocumentInput {
  id?: string;
  applicationId: string;
  docType?: DocType;
  minioKey?: string;
  fileType?: FileType;
  sizeBytes?: number;
  uploadedAt?: Date;
}

/** Small in-memory repository for API/property tests (no PostgreSQL). */
export class InMemoryDocumentsRepository implements DocumentsRepository {
  private readonly applications = new Map<string, ApplicationOwner>();
  private readonly documents = new Map<string, DocumentRecord>();

  seedApplication(input: SeedApplicationInput): ApplicationOwner {
    const application = { id: input.id ?? randomUUID(), studentId: input.studentId };
    this.applications.set(application.id, application);
    return application;
  }

  seedDocument(input: SeedDocumentInput): DocumentRecord {
    const record: DocumentRecord = {
      id: input.id ?? randomUUID(),
      applicationId: input.applicationId,
      docType: input.docType ?? 'transcript',
      minioKey: input.minioKey ?? `documents/${input.applicationId}/seed.pdf`,
      fileType: input.fileType ?? 'pdf',
      sizeBytes: input.sizeBytes ?? 1024,
      uploadedAt: input.uploadedAt ?? new Date('2026-12-12T00:00:00.000Z'),
    };
    this.documents.set(record.id, record);
    return { ...record };
  }

  count(): number {
    return this.documents.size;
  }

  async findApplication(applicationId: string): Promise<ApplicationOwner | null> {
    return this.applications.get(applicationId) ?? null;
  }

  async create(data: CreateDocumentData): Promise<DocumentRecord> {
    if ([...this.documents.values()].some((item) => item.minioKey === data.minioKey)) {
      throw new DuplicateDocumentError();
    }
    const record: DocumentRecord = {
      id: randomUUID(),
      applicationId: data.applicationId,
      docType: data.docType,
      minioKey: data.minioKey,
      fileType: data.fileType,
      sizeBytes: data.sizeBytes,
      uploadedAt: new Date('2026-12-12T10:00:00.000Z'),
    };
    this.documents.set(record.id, record);
    return { ...record };
  }

  async findById(id: string): Promise<DocumentWithOwner | null> {
    const document = this.documents.get(id);
    if (!document) return null;
    const application = this.applications.get(document.applicationId);
    if (!application) return null;
    return { document: { ...document }, studentId: application.studentId };
  }

  async listByApplication(applicationId: string): Promise<DocumentRecord[]> {
    return [...this.documents.values()]
      .filter((document) => document.applicationId === applicationId)
      .map((document) => ({ ...document }));
  }

  async delete(id: string): Promise<boolean> {
    return this.documents.delete(id);
  }
}

/** In-memory stand-in for MinIO; exposes the object map for assertions. */
export class InMemoryDocumentStorage implements DocumentStorage {
  readonly objects = new Map<string, Buffer>();

  async ensureBucket(): Promise<void> {}

  async putObject(key: string, body: Buffer): Promise<void> {
    this.objects.set(key, body);
  }

  async getObject(key: string): Promise<StoredObject> {
    const body = this.objects.get(key);
    if (!body) throw new ObjectNotFoundError(key);
    return { stream: Readable.from(body), size: body.length };
  }

  async removeObject(key: string): Promise<void> {
    this.objects.delete(key);
  }
}
