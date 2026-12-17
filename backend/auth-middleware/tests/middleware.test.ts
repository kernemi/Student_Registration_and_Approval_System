import { describe, it, expect } from 'vitest';
import express, { type ErrorRequestHandler } from 'express';
import request from 'supertest';
import {
  requireAuth,
  requireRole,
  signToken,
  type AuthenticatedUser,
  type RequireAuthOptions,
} from '../src/index.js';

const SECRET = 'middleware-test-secret';
const STUDENT: AuthenticatedUser = {
  id: '11111111-1111-4111-8111-111111111111',
  role: 'student',
  name: 'Abebe',
};
const REGISTRAR: AuthenticatedUser = {
  id: '33333333-3333-4333-8333-333333333333',
  role: 'registrar',
  name: 'Ruth',
};

const errorHandler: ErrorRequestHandler = (_err, _req, res, _next) => {
  void _next; // Express identifies error handlers by their 4-argument signature.
  res.status(500).json({ error: { code: 'INTERNAL_ERROR', message: 'boom' } });
};

function buildApp(options: RequireAuthOptions = { secret: SECRET }) {
  const app = express();
  const auth = requireAuth(options);

  app.get('/protected', auth, (req, res) => {
    res.status(200).json({ user: req.auth });
  });
  app.get('/registrar', auth, requireRole('registrar'), (_req, res) => {
    res.status(200).json({ ok: true });
  });
  app.use(errorHandler);
  return app;
}

function tokenFor(user: AuthenticatedUser, expiresIn: string | number = '8h'): string {
  return signToken(user, { secret: SECRET, expiresIn });
}

describe('requireAuth', () => {
  it('attaches the user for a valid token', async () => {
    const res = await request(buildApp())
      .get('/protected')
      .set('Authorization', `Bearer ${tokenFor(STUDENT)}`);
    expect(res.status).toBe(200);
    expect(res.body.user).toEqual(STUDENT);
  });

  it('accepts a case-insensitive bearer scheme', async () => {
    const res = await request(buildApp())
      .get('/protected')
      .set('Authorization', `bearer ${tokenFor(STUDENT)}`);
    expect(res.status).toBe(200);
  });

  it('returns 401 without an Authorization header', async () => {
    const res = await request(buildApp()).get('/protected');
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe('UNAUTHORIZED');
  });

  it('returns 401 for a non-bearer scheme', async () => {
    const res = await request(buildApp())
      .get('/protected')
      .set('Authorization', `Basic ${tokenFor(STUDENT)}`);
    expect(res.status).toBe(401);
  });

  it('returns 401 for a malformed token', async () => {
    const res = await request(buildApp())
      .get('/protected')
      .set('Authorization', 'Bearer garbage');
    expect(res.status).toBe(401);
  });

  it('returns 401 for an expired token', async () => {
    const res = await request(buildApp())
      .get('/protected')
      .set('Authorization', `Bearer ${tokenFor(STUDENT, -1)}`);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/expired/i);
  });

  it('returns 401 when the revocation lookup rejects the session', async () => {
    const res = await request(buildApp({ secret: SECRET, loadUser: () => null }))
      .get('/protected')
      .set('Authorization', `Bearer ${tokenFor(STUDENT)}`);
    expect(res.status).toBe(401);
    expect(res.body.error.message).toMatch(/no longer valid/i);
  });

  it('uses the loaded user in place of stale claims', async () => {
    const res = await request(
      buildApp({
        secret: SECRET,
        loadUser: () => ({ ...STUDENT, name: 'Renamed Student' }),
      }),
    )
      .get('/protected')
      .set('Authorization', `Bearer ${tokenFor(STUDENT)}`);
    expect(res.status).toBe(200);
    expect(res.body.user.name).toBe('Renamed Student');
  });

  it('returns 401 when the loaded role does not match the token', async () => {
    const res = await request(buildApp({ secret: SECRET, loadUser: () => REGISTRAR }))
      .get('/protected')
      .set('Authorization', `Bearer ${tokenFor(STUDENT)}`);
    expect(res.status).toBe(401);
  });

  it('forwards loadUser errors to the error handler', async () => {
    const res = await request(
      buildApp({
        secret: SECRET,
        loadUser: () => {
          throw new Error('db down');
        },
      }),
    )
      .get('/protected')
      .set('Authorization', `Bearer ${tokenFor(STUDENT)}`);
    expect(res.status).toBe(500);
  });
});

describe('requireRole', () => {
  it('allows the required role', async () => {
    const res = await request(buildApp())
      .get('/registrar')
      .set('Authorization', `Bearer ${tokenFor(REGISTRAR)}`);
    expect(res.status).toBe(200);
  });

  it('returns 403 for the wrong role', async () => {
    const res = await request(buildApp())
      .get('/registrar')
      .set('Authorization', `Bearer ${tokenFor(STUDENT)}`);
    expect(res.status).toBe(403);
    expect(res.body.error.code).toBe('FORBIDDEN');
  });

  it('returns 401 when no principal is attached', async () => {
    const app = express();
    app.get('/registrar', requireRole('registrar'), (_req, res) => res.status(200).end());
    const res = await request(app).get('/registrar');
    expect(res.status).toBe(401);
  });
});
