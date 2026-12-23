import { randomUUID } from 'node:crypto';
import type { ApplicationRecord } from '../repositories/applications.repository.js';

export interface ApplicationSubmittedEvent {
  eventId: string;
  applicationId: string;
  studentId: string;
  department: string;
  semester: string;
  submittedAt: string;
}

export interface SubmittedEventPublisher {
  publish(event: ApplicationSubmittedEvent): Promise<void>;
}

export function buildApplicationSubmittedEvent(
  record: ApplicationRecord,
  now: () => Date = () => new Date(),
): ApplicationSubmittedEvent {
  return {
    eventId: randomUUID(),
    applicationId: record.id,
    studentId: record.studentId,
    department: record.department,
    semester: record.semester,
    submittedAt: (record.submittedAt ?? now()).toISOString(),
  };
}
