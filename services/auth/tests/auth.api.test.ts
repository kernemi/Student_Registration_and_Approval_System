import { describe, it, expect } from 'vitest';
import request from 'supertest';
import { signToken } from '@uniflow/auth-middleware';
import { createApp } from '../src/app.js';
import { seededUsers, STUDENT_ID, REGISTRAR_ID } from './helpers/inMemoryUsers.js';

const JWT_SECRET = 'test-secret';

function makeApp(overrides: Partial<Parameters<typeof createApp>[0]> = {}) {
  return createApp({
    users: seededUsers(),
    jwtSecret: JWT_SECRET,
    rateLimitMax: 100,
    ...overrides,
  });
}

async function login(app: ReturnType<typeof makeApp>, email: string) {
  return request(app).post('/api/auth/login').send({ email, password: 'password123' });
}

describe('POST /api/auth/login', () => {
  it('returns a JWT and public user for valid credentials', async () => {
    const res = await login(makeApp(), 'student1@example.com');
    expect(res.status).toBe(200);
    expect(typeof res.body.token).toBe('string');
    expect(res.body.token.split('.')).toHaveLength(3);
    expect(res.body.user).toEqual({
      id: STUDENT_ID,
      name: 'Abebe Bikila',
      role: 'student',
    });
    // The password hash must never be exposed.
    expect(JSON.stringify(res.body)).not.toContain('$2');
  });

  it('accepts email case-insensitively', async () => {
    const res = await request(makeApp())
      .post('/api/auth/login')
      .send({ email: 'STUDENT1@EXAMPLE.COM', password: 'password123' });
    expect(res.status).toBe(200);
  });

  it('rejects a wrong password with 401', async () => {
    const res = await request(makeApp())
      .post('/api/auth/login')
      .send({ email: 'student1@example.com', password: 'wrong-password' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
    expect(res.body.token).toBeUndefined();
  });

  it('rejects an unknown email with the same 401', async () => {
    const res = await request(makeApp())
      .post('/api/auth/login')
      .send({ email: 'nobody@example.com', password: 'password123' });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('INVALID_CREDENTIALS');
  });

  it('returns 400 for invalid input', async () => {
    const res = await request(makeApp())
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: '' });
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(res.body.error.details).toBeDefined();
  });

  it('returns 400 for a malformed JSON body', async () => {
    const res = await request(makeApp())
      .post('/api/auth/login')
      .set('Content-Type', 'application/json')
      .send('{"email":');
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
  });
});

describe('GET /api/auth/me', () => {
  it('returns the current user for a valid token', async () => {
    const app = makeApp();
    const token = (await login(app, 'registrar@example.com')).body.token as string;

    const res = await request(app).get('/api/auth/me').set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ id: REGISTRAR_ID, name: 'Registrar Ruth', role: 'registrar' });
  });

  it('returns 401 without a token', async () => {
    const res = await request(makeApp()).get('/api/auth/me');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 for a malformed token', async () => {
    const res = await request(makeApp())
      .get('/api/auth/me')
      .set('Authorization', 'Bearer not-a-jwt');
    expect(res.status).toBe(401);
  });

  it('returns 401 for a token signed with another secret', async () => {
    const forged = signToken(
      { id: STUDENT_ID, role: 'student' },
      { secret: 'other-secret' },
    );
    const res = await request(makeApp())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${forged}`);
    expect(res.status).toBe(401);
  });

  it('returns 401 for an expired token', async () => {
    const expired = signToken(
      { id: STUDENT_ID, role: 'student' },
      { secret: JWT_SECRET, expiresIn: -1 },
    );
    const res = await request(makeApp())
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${expired}`);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/expired/i);
  });
});

describe('logout and revocation', () => {
  it('invalidates the token and allows a fresh login afterwards', async () => {
    const app = makeApp();
    const token = (await login(app, 'student1@example.com')).body.token as string;

    const logout = await request(app)
      .post('/api/auth/logout')
      .set('Authorization', `Bearer ${token}`);
    expect(logout.status).toBe(204);

    const afterLogout = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${token}`);
    expect(afterLogout.status).toBe(401);
    expect(afterLogout.body.error.message).toMatch(/no longer valid/i);

    const relogin = await login(app, 'student1@example.com');
    expect(relogin.status).toBe(200);
    const me = await request(app)
      .get('/api/auth/me')
      .set('Authorization', `Bearer ${relogin.body.token as string}`);
    expect(me.status).toBe(200);
  });
});

describe('role enforcement', () => {
  it('allows a registrar into the registrar stub', async () => {
    const app = makeApp();
    const token = (await login(app, 'registrar@example.com')).body.token as string;
    const res = await request(app)
      .get('/api/auth/registrar/ping')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true, scope: 'registrar' });
  });

  it('returns 403 for a student token', async () => {
    const app = makeApp();
    const token = (await login(app, 'student1@example.com')).body.token as string;
    const res = await request(app)
      .get('/api/auth/registrar/ping')
      .set('Authorization', `Bearer ${token}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 401 without a token', async () => {
    const res = await request(makeApp()).get('/api/auth/registrar/ping');
    expect(res.status).toBe(401);
  });
});

describe('login rate limiting', () => {
  it('returns 429 once the window limit is exceeded', async () => {
    const app = makeApp({ rateLimitMax: 3 });

    for (let i = 0; i < 3; i += 1) {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'student1@example.com', password: 'wrong' });
      expect(res.status).toBe(401);
    }

    const limited = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student1@example.com', password: 'wrong' });
    expect(limited.status).toBe(429);
    expect(limited.body.error.code).toBe('RATE_LIMITED');
    expect(Number(limited.headers['retry-after'])).toBeGreaterThan(0);
  });

  it('resets after the window elapses', async () => {
    let nowMs = 1_000_000;
    const app = makeApp({ rateLimitMax: 1, now: () => nowMs });

    const first = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student1@example.com', password: 'wrong' });
    expect(first.status).toBe(401);

    const second = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student1@example.com', password: 'wrong' });
    expect(second.status).toBe(429);

    nowMs += 15 * 60 * 1000 + 1;
    const afterWindow = await request(app)
      .post('/api/auth/login')
      .send({ email: 'student1@example.com', password: 'wrong' });
    expect(afterWindow.status).toBe(401);
  });
});

describe('service plumbing', () => {
  it('GET /healthz responds 200 without auth', async () => {
    const res = await request(makeApp()).get('/healthz');
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ service: 'auth', status: 'ok' });
  });

  it('unknown routes return the error contract as 404', async () => {
    const res = await request(makeApp()).get('/api/auth/nope');
    expect(res.status).toBe(404);
    expect(res.body.error.code).toBe('NOT_FOUND');
  });
});

