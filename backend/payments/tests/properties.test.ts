import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { parse as parseYaml } from 'yaml';
import request from 'supertest';
import { createApp } from '../src/app.js';
import { MockProvider } from '../src/providers/mockProvider.js';
import { signReference } from '../src/providers/signature.js';
import {
  buildPaymentCompletedEvent,
  paymentCompletedEventSchema,
  type PaymentCompletedEvent,
  type PaymentEventPublisher,
} from '../src/events/paymentCompletedEvent.js';
import type { FeeRecord, PaymentRecord } from '../src/repositories/payments.repository.js';
import { InMemoryPaymentsRepository } from './helpers/inMemoryPayments.js';
import { signToken } from '@uniflow/auth-middleware';

const JWT_SECRET = 'property-secret';
const SIGNING_SECRET = 'property-signing-secret';
const STUDENT = '11111111-1111-4111-8111-111111111111';
const NOW = new Date('2026-12-14T10:00:00.000Z');

const contract = parseYaml(
  readFileSync(
    new URL('../../../contracts/asyncapi/payment.completed.yaml', import.meta.url),
    'utf8',
  ),
) as {
  title: string;
  type: string;
  additionalProperties: boolean;
  required: string[];
  properties: Record<string, { type?: string; format?: string }>;
};

class RecordingPublisher implements PaymentEventPublisher {
  readonly events: PaymentCompletedEvent[] = [];

  async publish(event: PaymentCompletedEvent): Promise<void> {
    this.events.push(event);
  }
}

const amountArb = fc
  .integer({ min: 1, max: 1_000_000 })
  .map((cents) => cents / 100);

const replayArb = fc.integer({ min: 1, max: 4 });
const tamperArb = fc.constantFrom('none' as const, 'signature' as const, 'amount' as const);

function studentToken(): string {
  return `Bearer ${signToken({ id: STUDENT, role: 'student', name: 'Student' }, { secret: JWT_SECRET })}`;
}

describe('Property 8: callback verification and idempotency', () => {
  it('accepts only valid signatures/amounts and processes each reference exactly once', async () => {
    await fc.assert(
      fc.asyncProperty(amountArb, replayArb, tamperArb, async (amount, replays, tamper) => {
        const repo = new InMemoryPaymentsRepository();
        const publisher = new RecordingPublisher();
        const app = createApp({
          payments: repo,
          provider: new MockProvider(SIGNING_SECRET),
          jwtSecret: JWT_SECRET,
          now: () => NOW,
          eventPublisher: publisher,
        });

        const fee = repo.seedFee({
          studentId: STUDENT,
          amount,
          description: 'Registration fee',
        });

        const checkout = await request(app)
          .post('/api/payments/checkout')
          .set('Authorization', studentToken())
          .send({ feeId: fee.id });
        expect(checkout.status).toBe(200);

        const reference = checkout.body.reference as string;
        const callbackAmount = tamper === 'amount' ? amount + 1 : amount;
        const signature =
          tamper === 'signature'
            ? signReference(reference, callbackAmount, 'wrong-secret')
            : signReference(reference, callbackAmount, SIGNING_SECRET);

        const payload = { reference, signature, amount: callbackAmount };

        if (tamper !== 'none') {
          const rejected = await request(app).post('/api/payments/callback').send(payload);
          expect(rejected.status).toBe(400);
          expect(rejected.body.error.code).toBe('INVALID_PAYMENT');
          expect(repo.getFee(fee.id)?.status).toBe('pending');
          expect(publisher.events).toHaveLength(0);
          return;
        }

        for (let i = 0; i < replays; i += 1) {
          const res = await request(app).post('/api/payments/callback').send(payload);
          expect(res.status).toBe(200);
          expect(res.body).toEqual({ ok: true, reference });
        }

        // Exactly one verified payment, one paid fee, and one event, no matter
        // how many times the same valid callback was delivered.
        expect(repo.paymentsList).toHaveLength(1);
        expect(repo.paymentsList[0]?.status).toBe('verified');
        expect(repo.getFee(fee.id)?.status).toBe('paid');
        expect(publisher.events).toHaveLength(1);
        expect(publisher.events[0]?.reference).toBe(reference);
        expect(publisher.events[0]?.amount).toBe(amount);
      }),
      { numRuns: 20 },
    );
  });
});

describe('Property 9: payment.completed conforms to the AsyncAPI schema', () => {
  it('keeps the contract required/property keys in sync with the runtime schema', () => {
    expect(contract.title).toBe('PaymentCompletedPayload');
    expect(contract.type).toBe('object');
    expect(contract.additionalProperties).toBe(false);

    const runtimeKeys = Object.keys(paymentCompletedEventSchema.shape).sort();
    const contractKeys = Object.keys(contract.properties).sort();
    expect(runtimeKeys).toEqual(contractKeys);
    expect([...contract.required].sort()).toEqual(runtimeKeys);
  });

  it('builds a schema-valid event for any fee amount', () => {
    fc.assert(
      fc.property(amountArb, (amount) => {
        const fee: FeeRecord = {
          id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
          studentId: STUDENT,
          applicationId: 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb',
          amount,
          description: 'Registration fee',
          status: 'paid',
        };
        const payment: PaymentRecord = {
          id: 'cccccccc-cccc-4ccc-8ccc-cccccccccccc',
          feeId: fee.id,
          reference: 'MOCK-reference',
          status: 'verified',
          amount,
          provider: 'mock',
          paidAt: NOW,
        };

        const event = buildPaymentCompletedEvent(fee, payment, () => NOW);
        expect(() => paymentCompletedEventSchema.parse(event)).not.toThrow();
        expect(Object.keys(event).sort()).toEqual([...contract.required].sort());
        expect(event.reference).toBe(payment.reference);
        expect(event.amount).toBe(amount);
      }),
      { numRuns: 100 },
    );
  });
});

