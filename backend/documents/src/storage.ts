import { Client } from 'minio';
import { Readable } from 'node:stream';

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
  region?: string;
  accessKey: string;
  secretKey: string;
  bucket: string;
}

export interface SupabaseStorageOptions {
  url: string;
  serviceRoleKey: string;
  bucket: string;
}

function isMissingObject(error: unknown): boolean {
  const code = (error as { code?: string }).code;
  return code === 'NoSuchKey' || code === 'NotFound' || code === 'NoSuchObject';
}

function encodeObjectKey(key: string): string {
  return key.split('/').map(encodeURIComponent).join('/');
}

export class MinioDocumentStorage implements DocumentStorage {
  private readonly client: Client;

  constructor(private readonly options: MinioOptions) {
    this.client = new Client({
      endPoint: options.endPoint,
      port: options.port,
      useSSL: options.useSSL,
      ...(options.region ? { region: options.region } : {}),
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

export class SupabaseDocumentStorage implements DocumentStorage {
  private readonly baseUrl: string;
  private readonly bucket: string;
  private readonly authHeaders: Record<string, string>;

  constructor(
    options: SupabaseStorageOptions,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {
    this.baseUrl = options.url.replace(/\/+$/, '');
    this.bucket = options.bucket;
    this.authHeaders = {
      Authorization: `Bearer ${options.serviceRoleKey}`,
      apikey: options.serviceRoleKey,
    };
  }

  async ensureBucket(): Promise<void> {
    const check = await this.fetchImpl(
      `${this.baseUrl}/storage/v1/bucket/${encodeURIComponent(this.bucket)}`,
      { headers: this.authHeaders },
    );
    if (check.ok) return;

    if (check.status !== 404 && check.status !== 400) {
      const detail = await check.text().catch(() => check.statusText);
      throw new Error(`Supabase bucket check failed (${check.status}): ${detail}`);
    }

    const create = await this.fetchImpl(`${this.baseUrl}/storage/v1/bucket`, {
      method: 'POST',
      headers: {
        ...this.authHeaders,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        id: this.bucket,
        name: this.bucket,
        public: false,
      }),
    });

    if (!create.ok && create.status !== 409) {
      const detail = await create.text().catch(() => create.statusText);
      throw new Error(`Supabase bucket creation failed (${create.status}): ${detail}`);
    }
  }

  async putObject(key: string, body: Buffer, contentType: string): Promise<void> {
    const response = await this.fetchImpl(
      `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodeObjectKey(key)}`,
      {
        method: 'POST',
        headers: {
          ...this.authHeaders,
          'Content-Type': contentType,
          'x-upsert': 'true',
        },
        body: new Uint8Array(body),
      },
    );

    if (!response.ok) {
      const detail = await response.text().catch(() => response.statusText);
      throw new Error(`Supabase upload failed (${response.status}): ${detail}`);
    }
  }

  async getObject(key: string): Promise<StoredObject> {
    const response = await this.fetchImpl(
      `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}/${encodeObjectKey(key)}`,
      { headers: this.authHeaders },
    );

    if (response.status === 404 || response.status === 400) {
      throw new ObjectNotFoundError(key);
    }
    if (!response.ok) {
      const detail = await response.text().catch(() => response.statusText);
      throw new Error(`Supabase download failed (${response.status}): ${detail}`);
    }

    const bytes = Buffer.from(await response.arrayBuffer());
    return {
      stream: Readable.from(bytes),
      size: bytes.length,
    };
  }

  async removeObject(key: string): Promise<void> {
    const response = await this.fetchImpl(
      `${this.baseUrl}/storage/v1/object/${encodeURIComponent(this.bucket)}`,
      {
        method: 'DELETE',
        headers: {
          ...this.authHeaders,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ prefixes: [key] }),
      },
    );

    if (response.status === 404) return;
    if (!response.ok) {
      const detail = await response.text().catch(() => response.statusText);
      throw new Error(`Supabase delete failed (${response.status}): ${detail}`);
    }
  }
}
