import { describe, expect, it } from 'vitest';
import request from 'supertest';
import { signToken, type Role } from '../src/middleware/auth.js';
import { createApp } from '../src/app.js';
import { InMemoryNotificationsRepository } from './helpers/inMemoryNotifications.js';

const JWT_SECRET = 'test-secret';
const STUDENT_A = '11111111-1111-4111-8111-111111111111';
const STUDENT_B = '22222222-2222-4222-8222-222222222222';
const REGISTRAR = '33333333-3333-4333-8333-333333333333';

function tokenFor(id: string, role: Role): string {
  return signToken({ id, role, name: role }, { secret: JWT_SECRET });
}

const studentA = () => `Bearer ${tokenFor(STUDENT_A, 'student')}`;
const studentB = () => `Bearer ${tokenFor(STUDENT_B, 'student')}`;
const registrar = () => `Bearer ${tokenFor(REGISTRAR, 'registrar')}`;

function makeApp() {
  const repo = new InMemoryNotificationsRepository();
  const app = createApp({ notifications: repo, jwtSecret: JWT_SECRET });
  return { app, repo };
}

describe('GET /api/notifications', () => {
  it('returns only the caller notifications, newest first', async () => {
    const { app, repo } = makeApp();
    repo.seed({
      userId: STUDENT_A,
      eventId: 'evt-1',
      message: 'Older',
      createdAt: new Date('2026-12-13T10:00:00.000Z'),
    });
    repo.seed({
      userId: STUDENT_A,
      eventId: 'evt-2',
      message: 'Newest',
      createdAt: new Date('2026-12-14T10:00:00.000Z'),
    });
    repo.seed({
      userId: STUDENT_A,
      eventId: 'evt-3',
      message: 'Middle',
      createdAt: new Date('2026-12-13T18:00:00.000Z'),
    });
    repo.seed({ userId: STUDENT_B, eventId: 'evt-4', message: 'Other student' });

    const res = await request(app)
      .get('/api/notifications')
      .set('Authorization', studentA());

    expect(res.status).toBe(200);
    expect(res.body.map((n: { message: string }) => n.message)).toEqual([
      'Newest',
      'Middle',
      'Older',
    ]);
    expect(res.body[0]).toMatchObject({
      user_id: STUDENT_A,
      event_id: 'evt-2',
      event_type: 'payment.completed',
      read: false,
    });
    expect(typeof res.body[0].created_at).toBe('string');
  });

  it('requires authentication', async () => {
    const { app } = makeApp();
    const res = await request(app).get('/api/notifications');
    expect(res.status).toBe(401);
  });

  it('lets a registrar read their own notifications', async () => {
    const { app, repo } = makeApp();
    repo.seed({ userId: REGISTRAR, eventId: 'evt-r', message: 'Queue update' });

    const res = await request(app)
      .get('/api/notifications')
      .set('Authorization', registrar());

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
  });
});

describe('PATCH /api/notifications/:id', () => {
  it('marks the caller notification as read', async () => {
    const { app, repo } = makeApp();
    const notification = repo.seed({
      userId: STUDENT_A,
      eventId: 'evt-1',
      message: 'Payment received',
    });

    const res = await request(app)
      .patch(`/api/notifications/${notification.id}`)
      .set('Authorization', studentA())
      .send({ read: true });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ id: notification.id, read: true });
    expect(repo.all[0]?.read).toBe(true);
  });

  it('rejects another user notification with 403 (Requirements 9.11)', async () => {
    const { app, repo } = makeApp();
    const notification = repo.seed({ userId: STUDENT_A, eventId: 'evt-1' });

    const res = await request(app)
      .patch(`/api/notifications/${notification.id}`)
      .set('Authorization', studentB())
      .send({ read: true });

    expect(res.status).toBe(403);
    expect(repo.all[0]?.read).toBe(false);
  });

  it('returns 404 for an unknown notification', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .patch('/api/notifications/99999999-9999-4999-8999-999999999999')
      .set('Authorization', studentA())
      .send({ read: true });

    expect(res.status).toBe(404);
  });

  it('validates the body and requires a token', async () => {
    const { app, repo } = makeApp();
    const notification = repo.seed({ userId: STUDENT_A, eventId: 'evt-1' });

    const invalid = await request(app)
      .patch(`/api/notifications/${notification.id}`)
      .set('Authorization', studentA())
      .send({ read: 'yes' });
    expect(invalid.status).toBe(400);
    expect(invalid.body.error.code).toBe('VALIDATION_ERROR');

    const anonymous = await request(app)
      .patch(`/api/notifications/${notification.id}`)
      .send({ read: true });
    expect(anonymous.status).toBe(401);
  });
});

