import { randomUUID } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { NotificationProcessor } from '../src/services/notificationProcessor.js';
import { InMemoryNotificationsRepository } from './helpers/inMemoryNotifications.js';
import {
  FixedRecipientDirectory,
  RecordingEmailSender,
  RecordingLogger,
} from './helpers/fakes.js';

const STUDENT = '11111111-1111-4111-8111-111111111111';
const REGISTRAR = '33333333-3333-4333-8333-333333333333';
const FEE = 'ffffffff-ffff-4fff-8fff-ffffffffffff';
const APPLICATION = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const NOW = new Date('2026-12-14T10:00:00.000Z');

function makeProcessor(options: { emailFails?: boolean; registrarUserIds?: string[] } = {}) {
  const repo = new InMemoryNotificationsRepository();
  const email = new RecordingEmailSender();
  email.shouldFail = options.emailFails ?? false;
  const logger = new RecordingLogger();
  const processor = new NotificationProcessor(repo, {
    emailSender: email,
    recipientDirectory: new FixedRecipientDirectory({
      [STUDENT]: 'student1@example.com',
    }),
    ...(options.registrarUserIds ? { registrarUserIds: options.registrarUserIds } : {}),
    logger,
    now: () => NOW,
  });
  return { repo, email, logger, processor };
}

function paymentPayload(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    eventId: randomUUID(),
    studentId: STUDENT,
    feeId: FEE,
    applicationId: APPLICATION,
    amount: 1500,
    paidAt: '2026-12-14T09:59:00.000Z',
    reference: 'MOCK-2026-0001',
    ...overrides,
  });
}

function reviewPayload(decision: string, comment?: string): string {
  return JSON.stringify({
    eventId: randomUUID(),
    applicationId: APPLICATION,
    decision,
    ...(comment ? { comment } : {}),
    reviewedAt: '2026-12-14T09:59:00.000Z',
    studentId: STUDENT,
  });
}

describe('payment.completed consumer', () => {
  it('creates one notification and sends one email to the student', async () => {
    const { repo, email, processor } = makeProcessor();
    const raw = paymentPayload();

    await expect(processor.ingest('payment.completed', raw)).resolves.toBe('created');

    expect(repo.all).toHaveLength(1);
    const [notification] = repo.all;
    expect(notification).toMatchObject({
      userId: STUDENT,
      eventType: 'payment.completed',
      read: false,
      createdAt: NOW,
    });
    expect(notification?.message).toContain('ETB 1500.00');
    expect(notification?.message).toContain('registration is complete');

    expect(email.messages).toHaveLength(1);
    expect(email.messages[0]).toMatchObject({
      to: 'student1@example.com',
      subject: 'Payment received - UniFlow registration',
    });
    expect(email.messages[0]?.text).toContain('ETB 1500.00');
    expect(email.messages[0]?.text).toContain('MOCK-2026-0001');
  });

  it('deduplicates redeliveries (Property 11)', async () => {
    const { repo, email, processor } = makeProcessor();
    const raw = paymentPayload();

    const outcomes = [];
    for (let i = 0; i < 5; i += 1) {
      outcomes.push(await processor.ingest('payment.completed', raw));
    }

    expect(outcomes).toEqual(['created', 'duplicate', 'duplicate', 'duplicate', 'duplicate']);
    expect(repo.all).toHaveLength(1);
    expect(email.messages).toHaveLength(1);
  });

  it('keeps the in-app notification when email delivery fails', async () => {
    const { repo, email, logger, processor } = makeProcessor({ emailFails: true });

    await expect(processor.ingest('payment.completed', paymentPayload())).resolves.toBe(
      'created',
    );

    expect(repo.all).toHaveLength(1);
    expect(email.messages).toHaveLength(0);
    expect(logger.warnings.some((message) => message.includes('email for event'))).toBe(
      true,
    );
  });
});

describe('application.reviewed consumer', () => {
  it('creates an in-app notification (no email) for each decision', async () => {
    const { repo, email, processor } = makeProcessor();

    await processor.ingest('application.reviewed', reviewPayload('approve'));
    await processor.ingest(
      'application.reviewed',
      reviewPayload('reject', 'Transcript is incomplete'),
    );
    await processor.ingest(
      'application.reviewed',
      reviewPayload('return', 'Please fix the phone number'),
    );

    expect(repo.all).toHaveLength(3);
    expect(repo.all.map((notification) => notification.message)).toEqual(
      expect.arrayContaining([
        'Your application was approved.',
        'Your application was rejected: Transcript is incomplete',
        'Your application was returned for changes: Please fix the phone number',
      ]),
    );
    expect(email.messages).toHaveLength(0);
  });
});

describe('malformed events', () => {
  it('logs and discards bad JSON, contract violations and unknown channels', async () => {
    const { repo, email, logger, processor } = makeProcessor();

    await expect(processor.ingest('payment.completed', 'not json')).resolves.toBe(
      'invalid',
    );
    await expect(
      processor.ingest('payment.completed', JSON.stringify({ eventId: randomUUID() })),
    ).resolves.toBe('invalid');
    await expect(
      processor.ingest(
        'payment.completed',
        paymentPayload({ unexpected: 'field' }),
      ),
    ).resolves.toBe('invalid');
    await expect(
      processor.ingest('unknown.channel', paymentPayload()),
    ).resolves.toBe('invalid');

    expect(repo.all).toHaveLength(0);
    expect(email.messages).toHaveLength(0);
    expect(logger.discarded).toBe(4);
  });
});

describe('registrar notifications', () => {
  it('notifies the registrar once on application.submitted', async () => {
    const { repo, email, processor } = makeProcessor({ registrarUserIds: [REGISTRAR] });
    const raw = JSON.stringify({
      eventId: randomUUID(),
      applicationId: APPLICATION,
      studentId: STUDENT,
      department: 'Computer Science',
      semester: '2026-Fall',
      submittedAt: '2026-12-23T13:00:00.000Z',
    });

    await expect(processor.ingest('application.submitted', raw)).resolves.toBe('created');
    await expect(processor.ingest('application.submitted', raw)).resolves.toBe('duplicate');

    expect(repo.all).toHaveLength(1);
    expect(repo.all[0]?.userId).toBe(REGISTRAR);
    expect(repo.all[0]?.eventType).toBe('application.submitted');
    expect(repo.all[0]?.message).toContain('Computer Science');
    expect(email.messages).toHaveLength(0);
  });

  it('notifies both student and registrar on payment.completed without duplicate email', async () => {
    const { repo, email, processor } = makeProcessor({ registrarUserIds: [REGISTRAR] });
    const raw = paymentPayload();

    await expect(processor.ingest('payment.completed', raw)).resolves.toBe('created');
    await expect(processor.ingest('payment.completed', raw)).resolves.toBe('duplicate');

    expect(repo.all).toHaveLength(2);
    expect(repo.all.map((n) => n.userId).sort()).toEqual([STUDENT, REGISTRAR].sort());
    expect(email.messages).toHaveLength(1);
  });
});

