import { describe, expect, it } from 'vitest';
import request from 'supertest';
import fc from 'fast-check';
import { signToken, type Role } from '@uniflow/auth-middleware';
import { createApp } from '../src/app.js';
import { STATUSES, type Status } from '../src/stateMachine.js';
import { InMemoryApplicationsRepository } from './helpers/inMemoryApplications.js';

const JWT_SECRET = 'test-secret';
const STUDENT_A = '11111111-1111-4111-8111-111111111111';
const STUDENT_B = '22222222-2222-4222-8222-222222222222';
const REGISTRAR = '33333333-3333-4333-8333-333333333333';
const NOW = new Date('2026-12-12T10:00:00.000Z');

const CREATE_BODY = {
  department: 'Software Engineering',
  semester: '2026-Fall',
  personal_data: {
    first_name: 'Abebe',
    last_name: 'Bikila',
    phone: '+251900000001',
    address: 'Addis Ababa',
  },
};

function makeApp() {
  const repo = new InMemoryApplicationsRepository();
  const app = createApp({ applications: repo, jwtSecret: JWT_SECRET, now: () => NOW });
  return { app, repo };
}

function tokenFor(id: string, role: Role): string {
  return signToken({ id, role, name: role }, { secret: JWT_SECRET });
}

const studentA = () => `Bearer ${tokenFor(STUDENT_A, 'student')}`;
const studentB = () => `Bearer ${tokenFor(STUDENT_B, 'student')}`;
const registrar = () => `Bearer ${tokenFor(REGISTRAR, 'registrar')}`;

describe('POST /api/applications', () => {
  it('creates a DRAFT owned by the authenticated student (201)', async () => {
    const { app } = makeApp();

    const res = await request(app)
      .post('/api/applications')
      .set('Authorization', studentA())
      .send(CREATE_BODY);

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('DRAFT');
    expect(res.body.student_id).toBe(STUDENT_A);
    expect(res.body.department).toBe('Software Engineering');
    expect(res.body.semester).toBe('2026-Fall');
    expect(res.body.personal_data).toEqual(CREATE_BODY.personal_data);
    expect(res.body.submitted_at).toBeNull();
    expect(res.body.review_comment).toBeNull();
    expect(typeof res.body.id).toBe('string');
  });

  it('trims strings and rejects missing personal data with 400', async () => {
    const { app } = makeApp();

    const missing = await request(app)
      .post('/api/applications')
      .set('Authorization', studentA())
      .send({ department: 'Software Engineering', semester: '2026-Fall' });
    expect(missing.status).toBe(400);
    expect(missing.body.error.code).toBe('VALIDATION_ERROR');

    const badField = await request(app)
      .post('/api/applications')
      .set('Authorization', studentA())
      .send({ ...CREATE_BODY, personal_data: { first_name: '', last_name: 'Bikila' } });
    expect(badField.status).toBe(400);
  });

  it('rejects unauthenticated callers with 401 and registrars with 403', async () => {
    const { app } = makeApp();

    const anonymous = await request(app).post('/api/applications').send(CREATE_BODY);
    expect(anonymous.status).toBe(401);

    const registrarAttempt = await request(app)
      .post('/api/applications')
      .set('Authorization', registrar())
      .send(CREATE_BODY);
    expect(registrarAttempt.status).toBe(403);
  });
});

describe('GET /api/applications/me and owner access', () => {
  it('returns only the authenticated student own applications', async () => {
    const { app, repo } = makeApp();
    const own = repo.seed({ studentId: STUDENT_A, status: 'SUBMITTED' });
    repo.seed({ studentId: STUDENT_B, status: 'DRAFT' });

    const res = await request(app).get('/api/applications/me').set('Authorization', studentA());

    expect(res.status).toBe(200);
    expect(res.body).toHaveLength(1);
    expect(res.body[0].id).toBe(own.id);
    expect(res.body.every((row: { student_id: string }) => row.student_id === STUDENT_A)).toBe(
      true,
    );
  });

  it('lets the owner and a registrar read one application, but not another student', async () => {
    const { app, repo } = makeApp();
    const application = repo.seed({ studentId: STUDENT_A });

    const owner = await request(app)
      .get(`/api/applications/${application.id}`)
      .set('Authorization', studentA());
    expect(owner.status).toBe(200);

    const reg = await request(app)
      .get(`/api/applications/${application.id}`)
      .set('Authorization', registrar());
    expect(reg.status).toBe(200);

    const foreign = await request(app)
      .get(`/api/applications/${application.id}`)
      .set('Authorization', studentB());
    expect(foreign.status).toBe(403);
    expect(foreign.body.error.code).toBe('FORBIDDEN');

    const unknown = await request(app)
      .get('/api/applications/aaaaaaaa-0000-4000-8000-000000000099')
      .set('Authorization', studentA());
    expect(unknown.status).toBe(404);
  });

  it('returns 403 for a student hitting the registrar list', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .get('/api/applications')
      .set('Authorization', studentA());
    expect(res.status).toBe(403);
  });
});

describe('PUT /api/applications/:id', () => {
  it('updates a DRAFT application', async () => {
    const { app, repo } = makeApp();
    const application = repo.seed({ studentId: STUDENT_A });

    const res = await request(app)
      .put(`/api/applications/${application.id}`)
      .set('Authorization', studentA())
      .send({ department: 'Computer Science', semester: '2027-Spring' });

    expect(res.status).toBe(200);
    expect(res.body.department).toBe('Computer Science');
    expect(res.body.semester).toBe('2027-Spring');
    expect(res.body.status).toBe('DRAFT');
  });

  it('rejects an update once SUBMITTED with 400 and leaves status unchanged', async () => {
    const { app, repo } = makeApp();
    const application = repo.seed({ studentId: STUDENT_A, status: 'SUBMITTED' });

    const res = await request(app)
      .put(`/api/applications/${application.id}`)
      .set('Authorization', studentA())
      .send({ department: 'Computer Science' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('ILLEGAL_TRANSITION');
    expect((await repo.findById(application.id))?.status).toBe('SUBMITTED');
  });

  it('rejects a foreign student with 403 and a registrar with 403', async () => {
    const { app, repo } = makeApp();
    const application = repo.seed({ studentId: STUDENT_A });

    const foreign = await request(app)
      .put(`/api/applications/${application.id}`)
      .set('Authorization', studentB())
      .send({ department: 'Computer Science' });
    expect(foreign.status).toBe(403);

    const reg = await request(app)
      .put(`/api/applications/${application.id}`)
      .set('Authorization', registrar())
      .send({ department: 'Computer Science' });
    expect(reg.status).toBe(403);
  });
});

describe('POST /api/applications/:id/submit', () => {
  it('moves DRAFT and RETURNED to SUBMITTED with a submitted timestamp', async () => {
    const { app, repo } = makeApp();
    const draft = repo.seed({ studentId: STUDENT_A, status: 'DRAFT' });
    const returned = repo.seed({ studentId: STUDENT_A, status: 'RETURNED' });

    const first = await request(app)
      .post(`/api/applications/${draft.id}/submit`)
      .set('Authorization', studentA());
    expect(first.status).toBe(200);
    expect(first.body.status).toBe('SUBMITTED');
    expect(first.body.submitted_at).toBe(NOW.toISOString());

    const second = await request(app)
      .post(`/api/applications/${returned.id}/submit`)
      .set('Authorization', studentA());
    expect(second.status).toBe(200);
    expect(second.body.status).toBe('SUBMITTED');
  });

  it('rejects a SUBMITTED application with 400 and leaves it unchanged', async () => {
    const { app, repo } = makeApp();
    const application = repo.seed({ studentId: STUDENT_A, status: 'SUBMITTED' });

    const res = await request(app)
      .post(`/api/applications/${application.id}/submit`)
      .set('Authorization', studentA());

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('ILLEGAL_TRANSITION');
    expect((await repo.findById(application.id))?.status).toBe('SUBMITTED');
  });

  it('rejects a foreign student and a registrar with 403', async () => {
    const { app, repo } = makeApp();
    const application = repo.seed({ studentId: STUDENT_A });

    const foreign = await request(app)
      .post(`/api/applications/${application.id}/submit`)
      .set('Authorization', studentB());
    expect(foreign.status).toBe(403);

    const reg = await request(app)
      .post(`/api/applications/${application.id}/submit`)
      .set('Authorization', registrar());
    expect(reg.status).toBe(403);
  });
});

describe('GET /api/applications (registrar queue)', () => {
  it('lists all applications and filters by status', async () => {
    const { app, repo } = makeApp();
    repo.seed({ studentId: STUDENT_A, status: 'SUBMITTED' });
    repo.seed({ studentId: STUDENT_A, status: 'DRAFT' });
    repo.seed({ studentId: STUDENT_B, status: 'SUBMITTED' });

    const all = await request(app).get('/api/applications').set('Authorization', registrar());
    expect(all.status).toBe(200);
    expect(all.body).toHaveLength(3);

    const submitted = await request(app)
      .get('/api/applications?status=SUBMITTED')
      .set('Authorization', registrar());
    expect(submitted.status).toBe(200);
    expect(submitted.body).toHaveLength(2);
    expect(submitted.body.every((row: { status: string }) => row.status === 'SUBMITTED')).toBe(
      true,
    );
  });

  it('rejects an unknown status filter with 400', async () => {
    const { app } = makeApp();
    const res = await request(app)
      .get('/api/applications?status=NOPE')
      .set('Authorization', registrar());
    expect(res.status).toBe(400);
  });
});

describe('property: illegal transitions leave the status unchanged', () => {
  it('submit succeeds only from DRAFT/RETURNED and rejects every other status', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...STATUSES), async (status: Status) => {
        const { app, repo } = makeApp();
        const application = repo.seed({ studentId: STUDENT_A, status });

        const res = await request(app)
          .post(`/api/applications/${application.id}/submit`)
          .set('Authorization', studentA());

        const shouldAllow = status === 'DRAFT' || status === 'RETURNED';
        const after = await repo.findById(application.id);

        if (shouldAllow) {
          expect(res.status).toBe(200);
          expect(after?.status).toBe('SUBMITTED');
        } else {
          expect(res.status).toBe(400);
          expect(res.body.error.code).toBe('ILLEGAL_TRANSITION');
          expect(after?.status).toBe(status);
        }

        return true;
      }),
      { numRuns: 100 },
    );
  });

  it('update succeeds exactly from DRAFT/RETURNED and never changes the status', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...STATUSES), async (status: Status) => {
        const { app, repo } = makeApp();
        const application = repo.seed({ studentId: STUDENT_A, status });

        const res = await request(app)
          .put(`/api/applications/${application.id}`)
          .set('Authorization', studentA())
          .send({ department: 'Information Systems' });

        const shouldAllow = status === 'DRAFT' || status === 'RETURNED';
        const after = await repo.findById(application.id);

        expect(res.status).toBe(shouldAllow ? 200 : 400);
        expect(after?.status).toBe(status);
        if (shouldAllow) expect(after?.department).toBe('Information Systems');
        return true;
      }),
      { numRuns: 100 },
    );
  });
});

describe('property: tenant isolation on listing', () => {
  it('never returns another student applications', async () => {
    await fc.assert(
      fc.asyncProperty(
        fc.array(fc.constantFrom(...STATUSES), { maxLength: 8 }),
        async (statuses: Status[]) => {
          const { app, repo } = makeApp();
          for (const status of statuses) repo.seed({ studentId: STUDENT_A, status });
          repo.seed({ studentId: STUDENT_B, status: 'SUBMITTED' });

          const res = await request(app)
            .get('/api/applications/me')
            .set('Authorization', studentA());

          expect(res.status).toBe(200);
          expect(res.body).toHaveLength(statuses.length);
          expect(
            res.body.every((row: { student_id: string }) => row.student_id === STUDENT_A),
          ).toBe(true);
          return true;
        },
      ),
      { numRuns: 100 },
    );
  });
});

