import { randomUUID } from 'node:crypto';
import { beforeAll, describe, expect, it } from 'vitest';
import {
  api,
  approveApplication,
  createSubmittedApplication,
  login,
  poll,
  signReference,
  type Application,
  type Session,
} from './helpers.js';

interface Fee {
  id: string;
  student_id: string;
  application_id: string;
  amount: number;
  description: string;
  status: 'pending' | 'paid';
}

interface Checkout {
  reference: string;
  checkoutUrl: string;
  signature?: string;
  amount?: number;
}

interface Notification {
  id: string;
  user_id: string;
  event_id: string;
  event_type: string;
  message: string;
  read: boolean;
}

let student: Session;
let registrar: Session;

beforeAll(async () => {
  student = await login('student1@example.com');
  registrar = await login('registrar@example.com');
});

describe('compose stack integration', () => {
  it('approval creates exactly one fee for the application', async () => {
    const application = await createSubmittedApplication(student.token);
    const approved = await approveApplication(registrar.token, application.id);

    expect(approved.status).toBe('AWAITING_PAYMENT');

    const fees = await api<Fee[]>('/api/fees/me', { token: student.token });
    expect(fees.status).toBe(200);
    expect(fees.body.filter((fee) => fee.application_id === application.id)).toHaveLength(1);
  });

  it('payment publishes exactly one notification and registers the application', async () => {
    const application = await createSubmittedApplication(student.token);
    await approveApplication(registrar.token, application.id);

    const fees = await api<Fee[]>('/api/fees/me', { token: student.token });
    const fee = fees.body.find((row) => row.application_id === application.id);
    expect(fee?.status).toBe('pending');

    const checkout = await api<Checkout>('/api/payments/checkout', {
      method: 'POST',
      token: student.token,
      body: { feeId: fee?.id },
    });
    expect(checkout.status).toBe(200);
    expect(checkout.body.checkoutUrl).toContain('/checkout/mock');

    // Seed data already contains a payment notification with the same amount,
    // so capture the existing event ids and count only rows created by this test.
    const before = await api<Notification[]>('/api/notifications', { token: student.token });
    expect(before.status).toBe(200);
    const existingEventIds = new Set(before.body.map((row) => row.event_id));

    const callback = await api<{ ok: boolean; reference: string }>('/api/payments/callback', {
      method: 'POST',
      body: {
        reference: checkout.body.reference,
        amount: fee?.amount,
        signature: signReference(checkout.body.reference, fee?.amount ?? 0),
      },
    });
    expect(callback.status).toBe(200);
    expect(callback.body).toMatchObject({ ok: true, reference: checkout.body.reference });

    const registered = await poll(
      async () =>
        api<Application>(`/api/applications/${application.id}`, { token: student.token }),
      (result) => result.status === 200 && result.body.status === 'REGISTERED',
    );
    expect(registered.body.status).toBe('REGISTERED');

    const notifications = await poll(
      async () => api<Notification[]>('/api/notifications', { token: student.token }),
      (result) =>
        result.status === 200 &&
        result.body.some(
          (row) => row.event_type === 'payment.completed' && !existingEventIds.has(row.event_id),
        ),
    );
    const matching = notifications.body.filter(
      (row) => row.event_type === 'payment.completed' && !existingEventIds.has(row.event_id),
    );
    expect(matching).toHaveLength(1);
    expect(matching[0]?.user_id).toBe(student.user.id);

    // Replaying the signed callback must not produce a second notification.
    const replay = await api<{ ok: boolean }>('/api/payments/callback', {
      method: 'POST',
      body: {
        reference: checkout.body.reference,
        amount: fee?.amount,
        signature: signReference(checkout.body.reference, fee?.amount ?? 0),
      },
    });
    expect(replay.status).toBe(200);
    const afterReplay = await api<Notification[]>('/api/notifications', {
      token: student.token,
    });
    expect(
      afterReplay.body.filter(
        (row) => row.event_type === 'payment.completed' && !existingEventIds.has(row.event_id),
      ),
    ).toHaveLength(1);
  });

  it('review publishes application.reviewed as an in-app notification', async () => {
    const application = await createSubmittedApplication(student.token);
    await api(`/api/applications/${application.id}/start-review`, {
      method: 'POST',
      token: registrar.token,
    });
    const reviewed = await api<Application>(`/api/applications/${application.id}/review`, {
      method: 'POST',
      token: registrar.token,
      body: { decision: 'return', comment: 'Synthetic integration return' },
    });
    expect(reviewed.status).toBe(200);
    expect(reviewed.body.status).toBe('RETURNED');

    const notifications = await poll(
      async () => api<Notification[]>('/api/notifications', { token: student.token }),
      (result) =>
        result.status === 200 &&
        result.body.some((row) => row.message.includes('Synthetic integration return')),
    );
    expect(
      notifications.body.filter((row) => row.message.includes('Synthetic integration return')),
    ).toHaveLength(1);
  });

  it('uploads a PDF and streams the same bytes back', async () => {
    const created = await api<Application>('/api/applications', {
      method: 'POST',
      token: student.token,
      body: {
        department: 'Integration Documents',
        semester: '2026-Fall',
        personal_data: { first_name: 'Synthetic', last_name: 'Student' },
      },
    });
    expect(created.status).toBe(201);

    const bytes = Buffer.concat([
      Buffer.from('%PDF-1.7\n'),
      Buffer.from(`integration-${randomUUID()}`),
    ]);
    const form = new FormData();
    form.append('applicationId', created.body.id);
    form.append('docType', 'transcript');
    form.append('file', new Blob([bytes], { type: 'application/pdf' }), 'transcript.pdf');

    const uploaded = await api<{ id: string; application_id: string; size_bytes: number }>(
      '/api/documents',
      { method: 'POST', token: student.token, form },
    );
    expect(uploaded.status).toBe(201);
    expect(uploaded.body.application_id).toBe(created.body.id);
    expect(uploaded.body.size_bytes).toBe(bytes.length);

    const download = await fetch(`${process.env.UNIFLOW_BASE_URL ?? 'http://localhost:8080'}/api/documents/${uploaded.body.id}`, {
      headers: { Authorization: `Bearer ${student.token}` },
    });
    expect(download.status).toBe(200);
    expect(Buffer.from(await download.arrayBuffer()).equals(bytes)).toBe(true);
  });

  it('returns gateway 502 JSON when a downstream service is stopped', async () => {
    // `scripts/integration.sh` stops `notifications`, runs this test with the
    // flag, then restarts the service. Without the flag the test only asserts
    // that the service is healthy, so the suite is usable on a full stack.
    const stopped = process.env.UNIFLOW_STOPPED_SERVICE === 'notifications';
    const result = await api<{ error?: { code?: string } } | { status: string }>(
      '/api/notifications',
      { token: student.token },
    );
    if (stopped) {
      expect(result.status).toBe(502);
      expect((result.body as { error?: { code?: string } }).error?.code).toBe(
        'SERVICE_UNAVAILABLE',
      );
    } else {
      expect(result.status).toBe(200);
    }
  });
});

