// MinIO object storage behind a small interface so API tests can use an
// in-memory implementation. Keys are derived from application id + content
// hash by the service; this module only moves bytes.
import { Client } from 'minio';
import type { Readable } from 'node:stream';

export class ObjectNotFoundError extends Error {
  constructor(key: string) {
    super(`Object not found: ${key}`);
    this.name = 'ObjectNotFoundError';
  }
}

export interface StoredObject {
  stream: Readable;
  size: number;
}

export interface DocumentStorage {
  ensureBucket(): Promise<void>;
  putObject(key: string, body: Buffer, contentType: string): Promise<void>;
  getObject(key: string): Promise<StoredObject>;
  removeObject(key: string): Promise<void>;
}

export interface MinioOptions {
  endPoint: string;
  port: number;
  useSSL: boolean;
  accessKey: string;
  secretKey: string;
  bucket: string;
}

function isMissingObject(error: unknown): boolean {
  const code = (error as { code?: string }).code;
  return code === 'NoSuchKey' || code === 'NotFound' || code === 'NoSuchObject';
}

export class MinioDocumentStorage implements DocumentStorage {
  private readonly client: Client;

  constructor(private readonly options: MinioOptions) {
    this.client = new Client({
      endPoint: options.endPoint,
      port: options.port,
      useSSL: options.useSSL,
      accessKey: options.accessKey,
      secretKey: options.secretKey,
    });
  }

  async ensureBucket(): Promise<void> {
    const exists = await this.client.bucketExists(this.options.bucket);
    if (!exists) {
      await this.client.makeBucket(this.options.bucket);
    }
  }

  async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    await this.client.putObject(this.options.bucket, key, body, body.length, {
      'Content-Type': contentType,
    });
  }

  async getObject(key: string): Promise<StoredObject> {
    try {
      const stat = await this.client.statObject(this.options.bucket, key);
      const stream = await this.client.getObject(this.options.bucket, key);
      return { stream, size: stat.size };
    } catch (error) {
      if (isMissingObject(error)) throw new ObjectNotFoundError(key);
      throw error;
    }
  }

  async removeObject(key: string): Promise<void> {
    try {
      await this.client.removeObject(this.options.bucket, key);
    } catch (error) {
      if (isMissingObject(error)) return;
      throw error;
    }
  }
}
