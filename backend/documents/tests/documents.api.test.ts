import { describe, expect, it } from 'vitest';
import request from 'supertest';
import fc from 'fast-check';
import { signToken, type Role } from '@uniflow/auth-middleware';
import { createApp } from '../src/app.js';
import { MAX_FILE_SIZE } from '../src/documentValidation.js';
import {
  InMemoryDocumentStorage,
  InMemoryDocumentsRepository,
} from './helpers/inMemoryDocuments.js';

const JWT_SECRET = 'test-secret';
const STUDENT_A = '11111111-1111-4111-8111-111111111111';
const STUDENT_B = '22222222-2222-4222-8222-222222222222';
const REGISTRAR = '33333333-3333-4333-8333-333333333333';

const PDF_BYTES = Buffer.concat([Buffer.from('%PDF-1.7\n'), Buffer.from('transcript body')]);
const JPG_BYTES = Buffer.concat([
  Buffer.from([0xff, 0xd8, 0xff, 0xe0]),
  Buffer.from('photo body'),
]);
const PNG_BYTES = Buffer.concat([
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  Buffer.from('scan body'),
]);

function makeApp() {
  const docs = new InMemoryDocumentsRepository();
  const storage = new InMemoryDocumentStorage();
  const app = createApp({ documents: docs, storage, jwtSecret: JWT_SECRET });
  const studentApp = docs.seedApplication({ studentId: STUDENT_A });
  return { app, docs, storage, applicationId: studentApp.id };
}

function tokenFor(id: string, role: Role): string {
  return signToken({ id, role, name: role }, { secret: JWT_SECRET });
}

const studentA = () => `Bearer ${tokenFor(STUDENT_A, 'student')}`;
const studentB = () => `Bearer ${tokenFor(STUDENT_B, 'student')}`;
const registrar = () => `Bearer ${tokenFor(REGISTRAR, 'registrar')}`;

function upload(
  app: ReturnType<typeof makeApp>['app'],
  options: {
    authorization: string;
    applicationId: string;
    docType?: string;
    bytes?: Buffer;
    filename?: string;
    contentType?: string;
  },
) {
  return request(app)
    .post('/api/documents')
    .set('Authorization', options.authorization)
    .field('applicationId', options.applicationId)
    .field('docType', options.docType ?? 'transcript')
    .attach('file', options.bytes ?? PDF_BYTES, {
      filename: options.filename ?? 'transcript.pdf',
      contentType: options.contentType ?? 'application/pdf',
    });
}

describe('POST /api/documents', () => {
  it('stores a valid PDF in MinIO and returns 201 metadata (Req 3.1)', async () => {
    const { app, docs, storage, applicationId } = makeApp();

    const res = await upload(app, { authorization: studentA(), applicationId });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      application_id: applicationId,
      doc_type: 'transcript',
      type: 'pdf',
      size_bytes: PDF_BYTES.length,
    });
    expect(typeof res.body.id).toBe('string');
    expect(new Date(res.body.uploaded_at).toString()).not.toBe('Invalid Date');

    expect(docs.count()).toBe(1);
    expect(storage.objects.size).toBe(1);
    const [key, bytes] = [...storage.objects.entries()][0];
    expect(key).toMatch(new RegExp(`^documents/${applicationId}/[a-f0-9]{64}\\.pdf$`));
    expect(bytes.equals(PDF_BYTES)).toBe(true);
  });

  it('accepts JPG and PNG uploads with their declared types', async () => {
    const { app, applicationId } = makeApp();

    const jpg = await upload(app, {
      authorization: studentA(),
      applicationId,
      docType: 'id_card',
      bytes: JPG_BYTES,
      filename: 'id.jpg',
      contentType: 'image/jpeg',
    });
    expect(jpg.status).toBe(201);
    expect(jpg.body).toMatchObject({ type: 'jpg', doc_type: 'id_card' });

    const png = await upload(app, {
      authorization: studentA(),
      applicationId,
      docType: 'other',
      bytes: PNG_BYTES,
      filename: 'scan.png',
      contentType: 'image/png',
    });
    expect(png.status).toBe(201);
    expect(png.body).toMatchObject({ type: 'png', doc_type: 'other' });
  });

  it('rejects an unsupported extension/MIME with 400 and stores nothing (Req 3.1, 3.2)', async () => {
    const { app, docs, storage, applicationId } = makeApp();

    const res = await upload(app, {
      authorization: studentA(),
      applicationId,
      bytes: Buffer.from('MZ executable'),
      filename: 'tool.exe',
      contentType: 'application/x-msdownload',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
    expect(docs.count()).toBe(0);
    expect(storage.objects.size).toBe(0);
  });

  it('rejects a file whose bytes do not match its declared type', async () => {
    const { app, docs, storage, applicationId } = makeApp();

    const res = await upload(app, {
      authorization: studentA(),
      applicationId,
      bytes: Buffer.from('MZ not really a pdf'),
      filename: 'transcript.pdf',
      contentType: 'application/pdf',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNSUPPORTED_FILE_TYPE');
    expect(docs.count()).toBe(0);
    expect(storage.objects.size).toBe(0);
  });

  it('rejects files over 5 MB with 400 and stores nothing (Req 3.2)', async () => {
    const { app, docs, storage, applicationId } = makeApp();

    const oversized = Buffer.concat([PDF_BYTES, Buffer.alloc(MAX_FILE_SIZE)]);
    expect(oversized.length).toBeGreaterThan(MAX_FILE_SIZE);

    const res = await upload(app, {
      authorization: studentA(),
      applicationId,
      bytes: oversized,
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('FILE_TOO_LARGE');
    expect(docs.count()).toBe(0);
    expect(storage.objects.size).toBe(0);
  });

  it('rejects a duplicate upload of the same bytes with 409 (Req 3.3)', async () => {
    const { app, docs, storage, applicationId } = makeApp();

    const first = await upload(app, { authorization: studentA(), applicationId });
    expect(first.status).toBe(201);

    const second = await upload(app, { authorization: studentA(), applicationId });

    expect(second.status).toBe(409);
    expect(second.body.error.code).toBe('DUPLICATE_DOCUMENT');
    expect(docs.count()).toBe(1);
    expect(storage.objects.size).toBe(1);
  });

  it('rejects a file with no multipart file part', async () => {
    const { app, applicationId } = makeApp();

    const res = await request(app)
      .post('/api/documents')
      .set('Authorization', studentA())
      .field('applicationId', applicationId);

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('FILE_REQUIRED');
  });

  it('rejects malformed application ids with 400', async () => {
    const { app } = makeApp();

    const res = await upload(app, {
      authorization: studentA(),
      applicationId: 'not-a-uuid',
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });

  it('rejects uploads to another student application with 403 (Req 3.5, 9.11)', async () => {
    const { app, docs, storage, applicationId } = makeApp();

    const res = await upload(app, { authorization: studentB(), applicationId });

    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
    expect(docs.count()).toBe(0);
    expect(storage.objects.size).toBe(0);
  });

  it('rejects registrars and anonymous callers', async () => {
    const { app, applicationId } = makeApp();

    const asRegistrar = await upload(app, { authorization: registrar(), applicationId });
    expect(asRegistrar.status).toBe(403);

    const anonymous = await request(app)
      .post('/api/documents')
      .field('applicationId', applicationId)
      .attach('file', PDF_BYTES, {
        filename: 'transcript.pdf',
        contentType: 'application/pdf',
      });
    expect(anonymous.status).toBe(401);
  });
});

describe('GET /api/documents', () => {
  it('streams the file to its owner with download headers (Req 3.4)', async () => {
    const { app, applicationId } = makeApp();
    const uploaded = await upload(app, { authorization: studentA(), applicationId });

    const res = await request(app)
      .get(`/api/documents/${uploaded.body.id}`)
      .set('Authorization', studentA())
      .buffer(true)
      .parse((response, callback) => {
        const chunks: Buffer[] = [];
        response.on('data', (chunk: Buffer) => chunks.push(chunk));
        response.on('end', () => callback(null, Buffer.concat(chunks)));
      });

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toContain('attachment');
    expect(res.body.equals(PDF_BYTES)).toBe(true);
  });

  it('lets a registrar stream any document (Req 3.4)', async () => {
    const { app, applicationId } = makeApp();
    const uploaded = await upload(app, { authorization: studentA(), applicationId });

    const res = await request(app)
      .get(`/api/documents/${uploaded.body.id}`)
      .set('Authorization', registrar());

    expect(res.status).toBe(200);
    expect(res.headers['content-type']).toContain('application/pdf');
  });

  it('returns 403 to another student and 404 for unknown ids (Req 9.11)', async () => {
    const { app, applicationId } = makeApp();
    const uploaded = await upload(app, { authorization: studentA(), applicationId });

    const foreign = await request(app)
      .get(`/api/documents/${uploaded.body.id}`)
      .set('Authorization', studentB());
    expect(foreign.status).toBe(403);

    const missing = await request(app)
      .get('/api/documents/99999999-9999-4999-8999-999999999999')
      .set('Authorization', studentA());
    expect(missing.status).toBe(404);

    const malformed = await request(app)
      .get('/api/documents/not-a-uuid')
      .set('Authorization', studentA());
    expect(malformed.status).toBe(400);
  });

  it('lists documents for an application to its owner and a registrar only', async () => {
    const { app, applicationId } = makeApp();
    await upload(app, { authorization: studentA(), applicationId });

    const owner = await request(app)
      .get('/api/documents')
      .query({ applicationId })
      .set('Authorization', studentA());
    expect(owner.status).toBe(200);
    expect(owner.body).toHaveLength(1);
    expect(owner.body[0].application_id).toBe(applicationId);

    const reg = await request(app)
      .get('/api/documents')
      .query({ applicationId })
      .set('Authorization', registrar());
    expect(reg.status).toBe(200);
    expect(reg.body).toHaveLength(1);

    const foreign = await request(app)
      .get('/api/documents')
      .query({ applicationId })
      .set('Authorization', studentB());
    expect(foreign.status).toBe(403);
  });
});

describe('DELETE /api/documents/:id', () => {
  it('removes metadata and the stored object for the owner', async () => {
    const { app, docs, storage, applicationId } = makeApp();
    const uploaded = await upload(app, { authorization: studentA(), applicationId });

    const res = await request(app)
      .delete(`/api/documents/${uploaded.body.id}`)
      .set('Authorization', studentA());

    expect(res.status).toBe(204);
    expect(docs.count()).toBe(0);
    expect(storage.objects.size).toBe(0);
  });

  it('refuses deletion by another student or a registrar', async () => {
    const { app, docs, applicationId } = makeApp();
    const uploaded = await upload(app, { authorization: studentA(), applicationId });

    const foreign = await request(app)
      .delete(`/api/documents/${uploaded.body.id}`)
      .set('Authorization', studentB());
    expect(foreign.status).toBe(403);

    const reg = await request(app)
      .delete(`/api/documents/${uploaded.body.id}`)
      .set('Authorization', registrar());
    expect(reg.status).toBe(403);

    expect(docs.count()).toBe(1);
  });
});

describe('Property 7: document validation rejects out-of-contract files', () => {
  it('never stores an object or row for random buffers with an invalid signature', async () => {
    const { app, docs, storage, applicationId } = makeApp();

    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(
          { ext: 'pdf', mime: 'application/pdf' },
          { ext: 'jpg', mime: 'image/jpeg' },
          { ext: 'png', mime: 'image/png' },
        ),
        fc.uint8Array({ minLength: 1, maxLength: 512 }),
        async (declaration, payload) => {
          // Prefixing "MZ" guarantees the payload cannot start with a
          // supported signature, so the declared extension/MIME is a lie.
          const bytes = Buffer.concat([Buffer.from('MZ'), Buffer.from(payload)]);
          const res = await upload(app, {
            authorization: studentA(),
            applicationId,
            bytes,
            filename: `document.${declaration.ext}`,
            contentType: declaration.mime,
          });

          return (
            res.status === 400 &&
            res.body.error.code === 'UNSUPPORTED_FILE_TYPE' &&
            docs.count() === 0 &&
            storage.objects.size === 0
          );
        },
      ),
      { numRuns: 60 },
    );
  });

  it('never stores an object or row for unsupported declarations', async () => {
    const { app, docs, storage, applicationId } = makeApp();
    const declarations = fc.constantFrom(
      { ext: 'exe', mime: 'application/x-msdownload' },
      { ext: 'txt', mime: 'text/plain' },
      { ext: 'gif', mime: 'image/gif' },
      { ext: 'pdf', mime: 'text/plain' },
      { ext: 'png', mime: 'image/jpeg' },
      { ext: '', mime: 'application/pdf' },
    );

    await fc.assert(
      fc.asyncProperty(
        declarations,
        fc.uint8Array({ maxLength: 256 }),
        async (declaration, payload) => {
          const res = await upload(app, {
            authorization: studentA(),
            applicationId,
            bytes: Buffer.from(payload),
            filename: `document${declaration.ext ? `.${declaration.ext}` : ''}`,
            contentType: declaration.mime,
          });

          return (
            res.status === 400 &&
            docs.count() === 0 &&
            storage.objects.size === 0
          );
        },
      ),
      { numRuns: 60 },
    );
  });
});

