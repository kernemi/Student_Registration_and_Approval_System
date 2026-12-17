import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { signToken, type Role } from '@uniflow/auth-middleware';
import { createApp } from '../src/app.js';
import { MockProvider } from '../src/providers/mockProvider.js';
import { signReference } from '../src/providers/signature.js';
import type { PaymentCompletedEvent } from '../src/events/paymentCompletedEvent.js';
import type { PaymentEventPublisher } from '../src/events/paymentCompletedEvent.js';
import { InMemoryPaymentsRepository } from './helpers/inMemoryPayments.js';

const JWT_SECRET = 'test-secret';
const INTERNAL_API_KEY = 'test-internal-key';
const SIGNING_SECRET = 'test-payment-signing-secret';
const STUDENT_A = '11111111-1111-4111-8111-111111111111';
const STUDENT_B = '22222222-2222-4222-8222-222222222222';
const REGISTRAR = '33333333-3333-4333-8333-333333333333';
const APPLICATION_A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const APPLICATION_B = 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb';
const NOW = new Date('2026-12-14T10:00:00.000Z');

class RecordingPublisher implements PaymentEventPublisher {
  readonly events: PaymentCompletedEvent[] = [];

  async publish(event: PaymentCompletedEvent): Promise<void> {
    this.events.push(event);
  }
}

function tokenFor(id: string, role: Role): string {
  return signToken({ id, role, name: role }, { secret: JWT_SECRET });
}

const studentA = () => `Bearer ${tokenFor(STUDENT_A, 'student')}`;
const studentB = () => `Bearer ${tokenFor(STUDENT_B, 'student')}`;
const registrar = () => `Bearer ${tokenFor(REGISTRAR, 'registrar')}`;

function makeApp() {
  const repo = new InMemoryPaymentsRepository();
  const publisher = new RecordingPublisher();
  const app = createApp({
    payments: repo,
    provider: new MockProvider(SIGNING_SECRET),
    jwtSecret: JWT_SECRET,
    internalApiKey: INTERNAL_API_KEY,
    now: () => NOW,
    eventPublisher: publisher,
  });
  return { app, repo, publisher };
}

function seedPendingFee(repo: InMemoryPaymentsRepository) {
  return repo.seedFee({
    studentId: STUDENT_A,
    applicationId: APPLICATION_A,
    amount: 1500,
    description: 'Registration fee - 2026 Fall',
  });
}

async function checkout(app: ReturnType<typeof createApp>, feeId: string) {
  const res = await request(app)
    .post('/api/payments/checkout')
    .set('Authorization', studentA())
    .send({ feeId });
  expect(res.status).toBe(200);
  return res.body as { reference: string; checkoutUrl: string };
}

describe('POST /api/fees', () => {
  it('creates a pending fee for the registrar (201)', async () => {
    const { app } = makeApp();

    const res = await request(app)
      .post('/api/fees')
      .set('Authorization', registrar())
      .send({
        student_id: STUDENT_A,
        application_id: APPLICATION_A,
        amount: 1500,
        description: 'Registration fee - 2026 Fall',
      });

    expect(res.status).toBe(201);
    expect(res.body).toMatchObject({
      student_id: STUDENT_A,
      application_id: APPLICATION_A,
      amount: 1500,
      description: 'Registration fee - 2026 Fall',
      status: 'pending',
    });
    expect(typeof res.body.id).toBe('string');
  });

  it('rejects students with 403 and anonymous callers with 401', async () => {
    const { app } = makeApp();

    const asStudent = await request(app)
      .post('/api/fees')
      .set('Authorization', studentA())
      .send({
        student_id: STUDENT_A,
        application_id: APPLICATION_A,
        amount: 1500,
        description: 'Fee',
      });
    expect(asStudent.status).toBe(403);

    const anonymous = await request(app).post('/api/fees').send({});
    expect(anonymous.status).toBe(401);
  });

  it('rejects a second fee for the same application (409)', async () => {
    const { app } = makeApp();
    const fee = {
      student_id: STUDENT_A,
      application_id: APPLICATION_A,
      amount: 1500,
      description: 'Fee',
    };

    expect(
      (
        await request(app)
          .post('/api/fees')
          .set('Authorization', registrar())
          .send(fee)
      ).status,
    ).toBe(201);

    const duplicate = await request(app)
      .post('/api/fees')
      .set('Authorization', registrar())
      .send(fee);
    expect(duplicate.status).toBe(409);
    expect(duplicate.body.error.code).toBe('FEE_EXISTS');
  });

  it('validates the payload (400)', async () => {
    const { app } = makeApp();

    const res = await request(app)
      .post('/api/fees')
      .set('Authorization', registrar())
      .send({
        student_id: 'not-a-uuid',
        application_id: APPLICATION_A,
        amount: -5,
        description: '',
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('POST /internal/fees (approval hook)', () => {
  const body = () => ({
    student_id: STUDENT_A,
    application_id: APPLICATION_A,
    amount: 1500,
    description: 'Registration fee - 2026 Fall',
  });

  it('rejects a missing or wrong internal API key with 401', async () => {
    const { app } = makeApp();

    const missing = await request(app).post('/internal/fees').send(body());
    expect(missing.status).toBe(401);
    expect(missing.body.error.code).toBe('UNAUTHORIZED');

    const wrong = await request(app)
      .post('/internal/fees')
      .set('X-Internal-API-Key', 'wrong-key')
      .send(body());
    expect(wrong.status).toBe(401);
  });

  it('never accepts a user JWT in place of the internal key', async () => {
    const { app } = makeApp();

    const res = await request(app)
      .post('/internal/fees')
      .set('Authorization', registrar())
      .send(body());
    expect(res.status).toBe(401);
  });

  it('creates the fee idempotently on application_id', async () => {
    const { app, repo } = makeApp();

    const first = await request(app)
      .post('/internal/fees')
      .set('X-Internal-API-Key', INTERNAL_API_KEY)
      .send(body());
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({
      student_id: STUDENT_A,
      application_id: APPLICATION_A,
      amount: 1500,
      status: 'pending',
    });

    const retry = await request(app)
      .post('/internal/fees')
      .set('X-Internal-API-Key', INTERNAL_API_KEY)
      .send(body());
    expect(retry.status).toBe(200);
    expect(retry.body.id).toBe(first.body.id);

    const fees = await repo.listFeesByStudent(STUDENT_A);
    expect(fees).toHaveLength(1);
  });

  it('validates the payload (400)', async () => {
    const { app } = makeApp();

    const res = await request(app)
      .post('/internal/fees')
      .set('X-Internal-API-Key', INTERNAL_API_KEY)
      .send({ student_id: 'nope' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/fees/me', () => {
  it('returns only the authenticated student own fees', async () => {
    const { app, repo } = makeApp();
    seedPendingFee(repo);
    repo.seedFee({
      studentId: STUDENT_B,
      applicationId: APPLICATION_B,
      amount: 900,
      description: 'Other student fee',
    });

    const res = await request(app)
      .get('/api/fees/me')
      .set('Authorization', studentA());

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].student_id).toBe(STUDENT_A);
    expect(res.body[0].amount).toBe(1500);
  });

  it('rejects registrars (403)', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/fees/me').set('Authorization', registrar());
    expect(res.status).toBe(403);
  });
});

describe('POST /api/payments/checkout', () => {
  it('returns a reference and mock sandbox URL for the owning student', async () => {
    const { app, repo } = makeApp();
    const fee = seedPendingFee(repo);

    const result = await checkout(app, fee.id);

    expect(result.reference).toMatch(/^MOCK-/);
    expect(result.checkoutUrl).toContain('/checkout/mock?');
    expect(result.checkoutUrl).toContain(encodeURIComponent(result.reference));
    expect(repo.getPayment(result.reference)).toMatchObject({
      feeId: fee.id,
      amount: 1500,
      provider: 'mock',
      status: 'initiated',
    });
  });

  it('forbids another student from checking out the fee (403)', async () => {
    const { app, repo } = makeApp();
    const fee = seedPendingFee(repo);

    const res = await request(app)
      .post('/api/payments/checkout')
      .set('Authorization', studentB())
      .send({ feeId: fee.id });

    expect(res.status).toBe(403);
  });

  it('rejects an already paid fee (409)', async () => {
    const { app, repo } = makeApp();
    const fee = repo.seedFee({
      studentId: STUDENT_A,
      applicationId: APPLICATION_A,
      amount: 1500,
      status: 'paid',
    });

    const res = await request(app)
      .post('/api/payments/checkout')
      .set('Authorization', studentA())
      .send({ feeId: fee.id });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe('FEE_ALREADY_PAID');
  });

  it('returns 404 for an unknown fee and 401 without a token', async () => {
    const { app } = makeApp();

    const unknown = await request(app)
      .post('/api/payments/checkout')
      .set('Authorization', studentA())
      .send({ feeId: '99999999-9999-4999-8999-999999999999' });
    expect(unknown.status).toBe(404);

    const anonymous = await request(app)
      .post('/api/payments/checkout')
      .send({ feeId: '99999999-9999-4999-8999-999999999999' });
    expect(anonymous.status).toBe(401);
  });
});

describe('POST /api/payments/callback', () => {
  it('verifies a signed callback, marks the fee paid and publishes payment.completed', async () => {
    const { app, repo, publisher } = makeApp();
    const fee = seedPendingFee(repo);
    const { reference } = await checkout(app, fee.id);

    const res = await request(app)
      .post('/api/payments/callback')
      .send({
        reference,
        signature: signReference(reference, 1500, SIGNING_SECRET),
        amount: 1500,
      });

    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, reference });
    expect(repo.getFee(fee.id)?.status).toBe('paid');
    expect(repo.getPayment(reference)?.status).toBe('verified');
    expect(repo.getPayment(reference)?.paidAt).toEqual(NOW);

    expect(publisher.events).toHaveLength(1);
    expect(publisher.events[0]).toMatchObject({
      studentId: STUDENT_A,
      feeId: fee.id,
      applicationId: APPLICATION_A,
      amount: 1500,
      paidAt: NOW.toISOString(),
      reference,
    });
  });

  it('rejects a tampered signature without changing the fee', async () => {
    const { app, repo, publisher } = makeApp();
    const fee = seedPendingFee(repo);
    const { reference } = await checkout(app, fee.id);

    const res = await request(app)
      .post('/api/payments/callback')
      .send({
        reference,
        signature: 'a'.repeat(64),
        amount: 1500,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PAYMENT');
    expect(repo.getFee(fee.id)?.status).toBe('pending');
    expect(repo.getPayment(reference)?.status).toBe('rejected');
    expect(publisher.events).toHaveLength(0);
  });

  it('rejects a tampered amount even when its signature matches', async () => {
    const { app, repo, publisher } = makeApp();
    const fee = seedPendingFee(repo);
    const { reference } = await checkout(app, fee.id);

    const res = await request(app)
      .post('/api/payments/callback')
      .send({
        reference,
        signature: signReference(reference, 1, SIGNING_SECRET),
        amount: 1,
      });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('INVALID_PAYMENT');
    expect(repo.getFee(fee.id)?.status).toBe('pending');
    expect(publisher.events).toHaveLength(0);
  });

  it('rejects an unknown reference', async () => {
    const { app } = makeApp();

    const res = await request(app).post('/api/payments/callback').send({
      reference: 'MOCK-unknown',
      signature: 'a'.repeat(64),
      amount: 1500,
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('UNKNOWN_REFERENCE');
  });

  it('is idempotent for replays of a verified reference', async () => {
    const { app, repo, publisher } = makeApp();
    const fee = seedPendingFee(repo);
    const { reference } = await checkout(app, fee.id);
    const payload = {
      reference,
      signature: signReference(reference, 1500, SIGNING_SECRET),
      amount: 1500,
    };

    const first = await request(app).post('/api/payments/callback').send(payload);
    const second = await request(app).post('/api/payments/callback').send(payload);

    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(second.body).toEqual(first.body);
    expect(repo.getFee(fee.id)?.status).toBe('paid');
    expect(repo.paymentsList).toHaveLength(1);
    expect(repo.paymentsList[0]?.status).toBe('verified');
    expect(publisher.events).toHaveLength(1);
  });

  it('rejects a callback for a reference that was already rejected', async () => {
    const { app, repo } = makeApp();
    const fee = seedPendingFee(repo);
    const { reference } = await checkout(app, fee.id);

    await request(app).post('/api/payments/callback').send({
      reference,
      signature: 'a'.repeat(64),
      amount: 1500,
    });

    const retry = await request(app).post('/api/payments/callback').send({
      reference,
      signature: signReference(reference, 1500, SIGNING_SECRET),
      amount: 1500,
    });

    expect(retry.status).toBe(400);
    expect(retry.body.error.code).toBe('PAYMENT_REJECTED');
    expect(repo.getFee(fee.id)?.status).toBe('pending');
  });
});

