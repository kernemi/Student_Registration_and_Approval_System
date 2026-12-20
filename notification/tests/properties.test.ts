import { readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import fc from 'fast-check';
import { parse as parseYaml } from 'yaml';
import request from 'supertest';
import { signToken } from '../src/middleware/auth.js';
import { createApp } from '../src/app.js';
import {
  applicationReviewedSchema,
  paymentCompletedSchema,
} from '../src/events/eventSchemas.js';
import { NotificationProcessor } from '../src/services/notificationProcessor.js';
import { InMemoryNotificationsRepository } from './helpers/inMemoryNotifications.js';
import {
  FixedRecipientDirectory,
  RecordingEmailSender,
  RecordingLogger,
} from './helpers/fakes.js';

const JWT_SECRET = 'property-secret';
const STUDENT = '11111111-1111-4111-8111-111111111111';
const OTHER_STUDENT = '22222222-2222-4222-8222-222222222222';
const FEE = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const APPLICATION = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';

function contract(file: string) {
  return parseYaml(
    readFileSync(new URL(`../../backend/contracts/asyncapi/${file}`, import.meta.url), 'utf8'),
  ) as {
    title: string;
    type: string;
    additionalProperties: boolean;
    required: string[];
    properties: Record<string, unknown>;
  };
}

describe('Contract: consumed events match the AsyncAPI payloads', () => {
  it('keeps payment.completed keys in sync', () => {
    const schema = contract('payment.completed.yaml');
    const runtimeKeys = Object.keys(paymentCompletedSchema.shape).sort();
    expect(schema.title).toBe('PaymentCompletedPayload');
    expect(schema.additionalProperties).toBe(false);
    expect(runtimeKeys).toEqual(Object.keys(schema.properties).sort());
    expect([...schema.required].sort()).toEqual(runtimeKeys);
  });

  it('keeps application.reviewed keys in sync', () => {
    const schema = contract('application.reviewed.yaml');
    const runtimeKeys = Object.keys(applicationReviewedSchema.shape).sort();
    expect(schema.title).toBe('ApplicationReviewedPayload');
    expect(schema.additionalProperties).toBe(false);
    expect(runtimeKeys).toEqual(Object.keys(schema.properties).sort());
    const expectedRequired = runtimeKeys.filter((key) => key !== 'comment').sort();
    expect([...schema.required].sort()).toEqual(expectedRequired);
  });
});

describe('Property 11: Event redelivery yields no duplicate notifications', () => {
  const replaysArb = fc.integer({ min: 1, max: 6 });
  const amountArb = fc.integer({ min: 1, max: 1_000_000 }).map((cents) => cents / 100);

  it('creates exactly one notification and one email for any replay count', async () => {
    await fc.assert(
      fc.asyncProperty(replaysArb, amountArb, async (replays, amount) => {
        const repo = new InMemoryNotificationsRepository();
        const email = new RecordingEmailSender();
        const logger = new RecordingLogger();
        const processor = new NotificationProcessor(repo, {
          emailSender: email,
          recipientDirectory: new FixedRecipientDirectory({
            [STUDENT]: 'student1@example.com',
          }),
          logger,
          now: () => new Date('2026-12-14T10:00:00.000Z'),
        });

        const raw = JSON.stringify({
          eventId: randomUUID(),
          studentId: STUDENT,
          feeId: FEE,
          applicationId: APPLICATION,
          amount,
          paidAt: '2026-12-14T09:59:00.000Z',
          reference: `MOCK-${amount}`,
        });

        for (let i = 0; i < replays; i += 1) {
          await processor.ingest('payment.completed', raw);
        }

        expect(repo.all).toHaveLength(1);
        expect(email.messages).toHaveLength(1);
        expect(repo.all[0]?.userId).toBe(STUDENT);
        expect(email.messages[0]?.to).toBe('student1@example.com');
      }),
      { numRuns: 15 },
    );
  });
});

describe('Property 12: Notification ordering', () => {
  const BASE = Date.UTC(2026, 11, 14, 8, 0, 0);
  const notificationArb = fc.array(
    fc.record({
      offset: fc.integer({ min: 0, max: 86_400_000 }),
      read: fc.boolean(),
      message: fc.string({ minLength: 1, maxLength: 24 }),
    }),
    { minLength: 1, maxLength: 20 },
  );

  it('returns exactly the user rows ordered by created_at descending', async () => {
    await fc.assert(
      fc.asyncProperty(notificationArb, async (items) => {
        const repo = new InMemoryNotificationsRepository();
        const seeded = items.map((item) =>
          repo.seed({
            userId: STUDENT,
            eventId: `evt-${randomUUID()}`,
            message: item.message,
            read: item.read,
            createdAt: new Date(BASE + item.offset),
          }),
        );
        // Noise from another user must never leak into the response.
        repo.seed({ userId: OTHER_STUDENT, eventId: `evt-${randomUUID()}` });

        const app = createApp({ notifications: repo, jwtSecret: JWT_SECRET });
        const token = signToken(
          { id: STUDENT, role: 'student', name: 'Student' },
          { secret: JWT_SECRET },
        );
        const res = await request(app)
          .get('/api/notifications')
          .set('Authorization', `Bearer ${token}`);

        expect(res.status).toBe(200);

        const expected = [...seeded]
          .sort(
            (a, b) =>
              b.createdAt.getTime() - a.createdAt.getTime() ||
              (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
          )
          .map((record) => ({
            id: record.id,
            created_at: record.createdAt.toISOString(),
          }));

        expect(
          res.body.map((row: { id: string; created_at: string }) => ({
            id: row.id,
            created_at: row.created_at,
          })),
        ).toEqual(expected);
        expect(res.body.every((row: { user_id: string }) => row.user_id === STUDENT)).toBe(
          true,
        );

        for (let i = 1; i < res.body.length; i += 1) {
          const previous = Date.parse(res.body[i - 1].created_at);
          const current = Date.parse(res.body[i].created_at);
          expect(previous).toBeGreaterThanOrEqual(current);
        }
      }),
      { numRuns: 15 },
    );
  });
});

