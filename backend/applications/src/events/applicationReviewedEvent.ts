// application.reviewed event (contracts/asyncapi/application.reviewed.yaml).
// Pure payload construction: no I/O, so tests and the portal can assert the
// exact contract without a broker.
import { randomUUID } from 'node:crypto';
import type { ApplicationRecord } from '../repositories/applications.repository.js';

export type ReviewDecision = 'approve' | 'reject' | 'return';

export interface ApplicationReviewedEvent {
  eventId: string;
  applicationId: string;
  studentId: string;
  decision: ReviewDecision;
  comment?: string;
  reviewedAt: string;
}

export interface EventPublisher {
  publish(event: ApplicationReviewedEvent): Promise<void>;
}

export function buildApplicationReviewedEvent(
  record: ApplicationRecord,
  decision: ReviewDecision,
  comment: string | undefined,
  now: () => Date = () => new Date(),
): ApplicationReviewedEvent {
  const event: ApplicationReviewedEvent = {
    eventId: randomUUID(),
    applicationId: record.id,
    studentId: record.studentId,
    decision,
    reviewedAt: now().toISOString(),
  };
  if (comment !== undefined) event.comment = comment;
  return event;
}
