import { describe, expect, it, vi } from 'vitest';
import { loadConfig } from '../src/config.js';
import { ObjectNotFoundError, SupabaseDocumentStorage } from '../src/storage.js';

async function readAll(stream: NodeJS.ReadableStream): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) {
    chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
  }
  return Buffer.concat(chunks);
}

describe('documents storage config', () => {
  it('defaults to minio and switches to supabase when configured', () => {
    expect(loadConfig({}).storageProvider).toBe('minio');

    const cfg = loadConfig({
      STORAGE_PROVIDER: 'supabase',
      SUPABASE_URL: 'https://demo.supabase.co/',
      SUPABASE_SERVICE_ROLE_KEY: 'service-key',
      SUPABASE_STORAGE_BUCKET: 'student-docs',
    });
    expect(cfg.storageProvider).toBe('supabase');
    expect(cfg.supabase).toEqual({
      url: 'https://demo.supabase.co',
      serviceRoleKey: 'service-key',
      bucket: 'student-docs',
    });

    expect(() =>
      loadConfig({ STORAGE_PROVIDER: 'supabase' }),
    ).toThrow('SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY');
  });
});

describe('SupabaseDocumentStorage', () => {
  it('ensures bucket, uploads, downloads, handles 404, and removes objects', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(new Response('not found', { status: 404 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ name: 'documents' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ Key: 'documents/a1/doc.pdf' }), { status: 200 }))
      .mockResolvedValueOnce(new Response(Buffer.from('%PDF-test'), { status: 200 }))
      .mockResolvedValueOnce(new Response('missing', { status: 404 }))
      .mockResolvedValueOnce(new Response('[]', { status: 200 }));

    const storage = new SupabaseDocumentStorage(
      {
        url: 'https://demo.supabase.co',
        serviceRoleKey: 'service-key',
        bucket: 'documents',
      },
      fetchMock,
    );

    await storage.ensureBucket();
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://demo.supabase.co/storage/v1/bucket',
      expect.objectContaining({ method: 'POST' }),
    );

    await storage.putObject('documents/a1/doc.pdf', Buffer.from('%PDF-test'), 'application/pdf');
    expect(fetchMock).toHaveBeenNthCalledWith(
      3,
      'https://demo.supabase.co/storage/v1/object/documents/documents/a1/doc.pdf',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer service-key',
          apikey: 'service-key',
          'Content-Type': 'application/pdf',
          'x-upsert': 'true',
        }),
      }),
    );

    const downloaded = await storage.getObject('documents/a1/doc.pdf');
    expect(downloaded.size).toBe(9);
    expect((await readAll(downloaded.stream)).toString('utf8')).toBe('%PDF-test');

    await expect(storage.getObject('documents/a1/missing.pdf')).rejects.toThrow(ObjectNotFoundError);

    await storage.removeObject('documents/a1/doc.pdf');
    expect(fetchMock).toHaveBeenNthCalledWith(
      6,
      'https://demo.supabase.co/storage/v1/object/documents',
      expect.objectContaining({
        method: 'DELETE',
        body: JSON.stringify({ prefixes: ['documents/a1/doc.pdf'] }),
      }),
    );
  });
});
