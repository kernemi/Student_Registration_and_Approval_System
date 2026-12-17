import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { parse as parseYaml } from 'yaml';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { ApplicationsService } from '../src/services/applications.service.js';
import { RegistrationConsumer } from '../src/services/registrationConsumer.js';
import { InMemoryApplicationsRepository } from './helpers/inMemoryApplications.js';
import { STATUSES, type Status } from '../src/stateMachine.js';
import {
  paymentCompletedSchema,
  type PaymentCompletedPayload,
} from '../src/events/paymentCompletedEvent.js';

const STUDENT = '11111111-1111-4111-8111-111111111111';
const silentLogger = { info: () => {}, warn: () => {} };

function validEvent(applicationId: string): PaymentCompletedPayload {
  return {
    eventId: randomUUID(),
    studentId: STUDENT,
    feeId: randomUUID(),
    applicationId,
    amount: 1500,
    paidAt: new Date().toISOString(),
    reference: `PAY-${randomUUID()}`,
  };
}

function setup(status: Status) {
  const repo = new InMemoryApplicationsRepository();
  const record = repo.seed({ studentId: STUDENT, status });
  const service = new ApplicationsService(repo);
  const consumer = new RegistrationConsumer(service, silentLogger);
  return { repo, record, consumer };
}

describe('RegistrationConsumer: payment.completed -> REGISTERED', () => {
  it('registers an AWAITING_PAYMENT application', async () => {
    const { repo, record, consumer } = setup('AWAITING_PAYMENT');
    const event = validEvent(record.id);

    const outcome = await consumer.ingest('payment.completed', JSON.stringify(event));

    expect(outcome).toBe('registered');
    expect((await repo.findById(record.id))?.status).toBe('REGISTERED');
  });

  it('treats a redelivered event as a logged mismatch without a second change', async () => {
    const { repo, record, consumer } = setup('AWAITING_PAYMENT');
    const raw = JSON.stringify(validEvent(record.id));

    expect(await consumer.ingest('payment.completed', raw)).toBe('registered');
    const first = await repo.findById(record.id);

    expect(await consumer.ingest('payment.completed', raw)).toBe('mismatch');
    const second = await repo.findById(record.id);
    expect(second?.status).toBe('REGISTERED');
    expect(second?.updatedAt).toEqual(first?.updatedAt);
  });

  it('logs and ignores an event for a missing application', async () => {
    const { consumer } = setup('AWAITING_PAYMENT');
    const outcome = await consumer.ingest(
      'payment.completed',
      JSON.stringify(validEvent(randomUUID())),
    );
    expect(outcome).toBe('mismatch');
  });
});

describe('RegistrationConsumer: malformed messages are discarded', () => {
  const invalidPayloads: Array<[string, string]> = [
    ['invalid JSON', '{not json'],
    ['missing fields', JSON.stringify({ eventId: randomUUID() })],
    [
      'wrong types',
      JSON.stringify({
        eventId: 'not-a-uuid',
        studentId: STUDENT,
        feeId: randomUUID(),
        applicationId: randomUUID(),
        amount: '1500',
        paidAt: new Date().toISOString(),
        reference: 'PAY-1',
      }),
    ],
    [
      'extra property',
      JSON.stringify({ ...validEvent(randomUUID()), unexpected: true }),
    ],
    ['empty object', '{}'],
  ];

  it.each(invalidPayloads)('discards %s', async (_label, raw) => {
    const { repo, record, consumer } = setup('AWAITING_PAYMENT');

    expect(await consumer.ingest('payment.completed', raw)).toBe('invalid');
    expect((await repo.findById(record.id))?.status).toBe('AWAITING_PAYMENT');
  });

  it('ignores other channels', async () => {
    const { repo, record, consumer } = setup('AWAITING_PAYMENT');
    const raw = JSON.stringify(validEvent(record.id));

    expect(await consumer.ingest('application.reviewed', raw)).toBe('invalid');
    expect((await repo.findById(record.id))?.status).toBe('AWAITING_PAYMENT');
  });
});

describe('property 10: only AWAITING_PAYMENT becomes REGISTERED', () => {
  it('matches the guarded status matrix for every status', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...STATUSES), async (status: Status) => {
        const { repo, record, consumer } = setup(status);
        const event = validEvent(record.id);

        const outcome = await consumer.ingest('payment.completed', JSON.stringify(event));
        const after = await repo.findById(record.id);

        if (status === 'AWAITING_PAYMENT') {
          expect(outcome).toBe('registered');
          expect(after?.status).toBe('REGISTERED');
        } else {
          expect(outcome).toBe('mismatch');
          expect(after?.status).toBe(status);
        }
        return true;
      }),
      { numRuns: 80 },
    );
  });

  it('never throws for malformed or mismatched input', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...STATUSES),
        fc.string(),
        async (status: Status, raw: string) => {
          const { consumer } = setup(status);
          const outcome = await consumer.ingest('payment.completed', raw);
          expect(['invalid', 'mismatch', 'registered']).toContain(outcome);
          return true;
        },
      ),
      { numRuns: 80 },
    );
  });
});

describe('Contract: payment.completed consumer schema matches AsyncAPI', () => {
  it('has the same required fields and no extras', () => {
    const contract = parseYaml(
      readFileSync(
        new URL('../../../contracts/asyncapi/payment.completed.yaml', import.meta.url),
        'utf8',
      ),
    ) as {
      additionalProperties: boolean;
      required: string[];
      properties: Record<string, unknown>;
    };

    expect(contract.additionalProperties).toBe(false);
    expect(paymentCompletedSchema.strict).toBeDefined();
    const shapeKeys = Object.keys(paymentCompletedSchema.shape).sort();
    expect(shapeKeys).toEqual(Object.keys(contract.properties).sort());
    expect([...contract.required].sort()).toEqual(shapeKeys);
  });
});
