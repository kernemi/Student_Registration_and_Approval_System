import { describe, expect, it } from 'vitest';
import request from 'supertest';
import fc from 'fast-check';
import { signToken, type Role } from '@p7/auth-middleware';
import { createApp } from '../src/app.js';
import { STATUSES, type Status } from '../src/stateMachine.js';
import {
  type ApplicationReviewedEvent,
  type EventPublisher,
} from '../src/events/applicationReviewedEvent.js';
import { InMemoryApplicationsRepository } from './helpers/inMemoryApplications.js';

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

/** Records every published application.reviewed event. */
class RecordingPublisher implements EventPublisher {
  readonly events: ApplicationReviewedEvent[] = [];

  async publish(event: ApplicationReviewedEvent): Promise<void> {
    this.events.push(event);
  }
}

function makeApp(publisher?: EventPublisher) {
  const repo = new InMemoryApplicationsRepository();
  const app = createApp({
    applications: repo,
    jwtSecret: JWT_SECRET,
    eventPublisher: publisher,
  });
  return { app, repo };
}

describe('POST /api/applications/:id/start-review', () => {
  it('moves a SUBMITTED application into UNDER_REVIEW', async () => {
    const { app, repo } = makeApp();
    const application = repo.seed({ studentId: STUDENT_A, status: 'SUBMITTED' });

    const res = await request(app)
      .post(`/api/applications/${application.id}/start-review`)
      .set('Authorization', registrar());

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('UNDER_REVIEW');
  });

  it('rejects startReview from any status other than SUBMITTED with 400', async () => {
    for (const status of STATUSES.filter((s) => s !== 'SUBMITTED')) {
      const { app, repo } = makeApp();
      const application = repo.seed({ studentId: STUDENT_A, status });

      const res = await request(app)
        .post(`/api/applications/${application.id}/start-review`)
        .set('Authorization', registrar());

      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('ILLEGAL_TRANSITION');
      expect((await repo.findById(application.id))?.status).toBe(status);
    }
  });

  it('rejects students (route is registrar-only) and unknown ids', async () => {
    const { app, repo } = makeApp();
    const application = repo.seed({ studentId: STUDENT_A, status: 'SUBMITTED' });

    const asStudent = await request(app)
      .post(`/api/applications/${application.id}/start-review`)
      .set('Authorization', studentA());
    expect(asStudent.status).toBe(403);

    const unknown = await request(app)
      .post('/api/applications/aaaaaaaa-0000-4000-8000-000000000099/start-review')
      .set('Authorization', registrar());
    expect(unknown.status).toBe(404);
  });
});

describe('POST /api/applications/:id/review', () => {
  it('approve moves UNDER_REVIEW to APPROVED and publishes application.reviewed', async () => {
    const publisher = new RecordingPublisher();
    const { app, repo } = makeApp(publisher);
    const application = repo.seed({ studentId: STUDENT_A, status: 'UNDER_REVIEW' });

    const res = await request(app)
      .post(`/api/applications/${application.id}/review`)
      .set('Authorization', registrar())
      .send({ decision: 'approve' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('APPROVED');
    expect(publisher.events).toHaveLength(1);

    const event = publisher.events[0];
    expect(event.applicationId).toBe(application.id);
    expect(event.studentId).toBe(STUDENT_A);
    expect(event.decision).toBe('approve');
    expect(event.comment).toBeUndefined();
    expect(event.eventId).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
    expect(!Number.isNaN(new Date(event.reviewedAt).getTime())).toBe(true);
  });

  it('reject with a comment stores the comment and publishes the event', async () => {
    const publisher = new RecordingPublisher();
    const { app, repo } = makeApp(publisher);
    const application = repo.seed({ studentId: STUDENT_A, status: 'UNDER_REVIEW' });

    const res = await request(app)
      .post(`/api/applications/${application.id}/review`)
      .set('Authorization', registrar())
      .send({ decision: 'reject', comment: 'Missing transcript' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('REJECTED');
    expect(res.body.review_comment).toBe('Missing transcript');
    expect(publisher.events).toHaveLength(1);
    expect(publisher.events[0].decision).toBe('reject');
    expect(publisher.events[0].comment).toBe('Missing transcript');
  });

  it('return with a comment stores the comment', async () => {
    const { app, repo } = makeApp();
    const application = repo.seed({ studentId: STUDENT_A, status: 'UNDER_REVIEW' });

    const res = await request(app)
      .post(`/api/applications/${application.id}/review`)
      .set('Authorization', registrar())
      .send({ decision: 'return', comment: 'Please add the ID card' });

    expect(res.status).toBe(200);
    expect(res.body.status).toBe('RETURNED');
    expect(res.body.review_comment).toBe('Please add the ID card');
  });

  it('requires a comment for reject and return', async () => {
    const { app, repo } = makeApp();
    const application = repo.seed({ studentId: STUDENT_A, status: 'UNDER_REVIEW' });

    const reject = await request(app)
      .post(`/api/applications/${application.id}/review`)
      .set('Authorization', registrar())
      .send({ decision: 'reject' });
    expect(reject.status).toBe(400);
    expect(reject.body.error.code).toBe('VALIDATION_ERROR');

    const ret = await request(app)
      .post(`/api/applications/${application.id}/review`)
      .set('Authorization', registrar())
      .send({ decision: 'return' });
    expect(ret.status).toBe(400);
  });

  it('rejects decisions that are illegal for the current status with 400 and no change', async () => {
    const { app, repo } = makeApp();
    const submitted = repo.seed({ studentId: STUDENT_A, status: 'SUBMITTED' });

    const res = await request(app)
      .post(`/api/applications/${submitted.id}/review`)
      .set('Authorization', registrar())
      .send({ decision: 'approve' });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe('ILLEGAL_TRANSITION');
    expect((await repo.findById(submitted.id))?.status).toBe('SUBMITTED');

    const reviewable = repo.seed({ studentId: STUDENT_A, status: 'UNDER_REVIEW' });
    const rejectRes = await request(app)
      .post(`/api/applications/${reviewable.id}/review`)
      .set('Authorization', registrar())
      .send({ decision: 'approve', comment: 'looks fine' });
    expect(rejectRes.status).toBe(200);
    expect(rejectRes.body.status).toBe('APPROVED');
  });

  it('rejects students (route is registrar-only) and foreign students with 403', async () => {
    const { app, repo } = makeApp();
    const application = repo.seed({ studentId: STUDENT_A, status: 'UNDER_REVIEW' });

    const asStudent = await request(app)
      .post(`/api/applications/${application.id}/review`)
      .set('Authorization', studentA())
      .send({ decision: 'approve' });
    expect(asStudent.status).toBe(403);

    const foreign = await request(app)
      .post(`/api/applications/${application.id}/review`)
      .set('Authorization', studentB())
      .send({ decision: 'approve' });
    expect(foreign.status).toBe(403);
  });
});

describe('property: review actions match the transition table', () => {
  it('startReview is legal only from SUBMITTED', async () => {
    await fc.assert(
      fc.asyncProperty(fc.constantFrom(...STATUSES), async (status: Status) => {
        const { app, repo } = makeApp();
        const application = repo.seed({ studentId: STUDENT_A, status });

        const res = await request(app)
          .post(`/api/applications/${application.id}/start-review`)
          .set('Authorization', registrar());

        const after = await repo.findById(application.id);
        if (status === 'SUBMITTED') {
          expect(res.status).toBe(200);
          expect(after?.status).toBe('UNDER_REVIEW');
        } else {
          expect(res.status).toBe(400);
          expect(res.body.error.code).toBe('ILLEGAL_TRANSITION');
          expect(after?.status).toBe(status);
        }
        return true;
      }),
      { numRuns: 50 },
    );
  });

  it('review decisions are legal only from UNDER_REVIEW and never change the status when illegal', async () => {
    const decisions = ['approve', 'reject', 'return'] as const;
    await fc.assert(
      fc.asyncProperty(
        fc.constantFrom(...STATUSES),
        fc.constantFrom(...decisions),
        async (status: Status, decision: (typeof decisions)[number]) => {
          const { app, repo } = makeApp();
          const application = repo.seed({ studentId: STUDENT_A, status });

          const body: Record<string, unknown> = { decision };
          if (decision !== 'approve') body.comment = 'Registrar comment';

          const res = await request(app)
            .post(`/api/applications/${application.id}/review`)
            .set('Authorization', registrar())
            .send(body);

          const after = await repo.findById(application.id);
          if (status === 'UNDER_REVIEW') {
            expect(res.status).toBe(200);
            expect(after?.status).not.toBe(status);
          } else {
            expect(res.status).toBe(400);
            expect(res.body.error.code).toBe('ILLEGAL_TRANSITION');
            expect(after?.status).toBe(status);
          }
          return true;
        },
      ),
      { numRuns: 60 },
    );
  });
});
