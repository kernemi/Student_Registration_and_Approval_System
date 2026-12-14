// Consumer-side event schemas. They mirror contracts/asyncapi/*.yaml exactly;
// the contract test reads the YAML and asserts the keys stay in sync. A payload
// that fails validation is logged and discarded (Requirements 6.5, 7.3).
import { z } from 'zod';
import type { EventType } from '../repositories/notifications.repository.js';

export const paymentCompletedSchema = z
  .object({
    eventId: z.string().uuid(),
    studentId: z.string().uuid(),
    feeId: z.string().uuid(),
    applicationId: z.string().uuid(),
    amount: z.number().positive(),
    paidAt: z.string().datetime(),
    reference: z.string().min(1).max(64),
  })
  .strict();

export const applicationReviewedSchema = z
  .object({
    eventId: z.string().uuid(),
    applicationId: z.string().uuid(),
    decision: z.enum(['approve', 'reject', 'return']),
    comment: z.string().optional(),
    reviewedAt: z.string().datetime(),
    studentId: z.string().uuid(),
  })
  .strict();

export type PaymentCompletedPayload = z.infer<typeof paymentCompletedSchema>;
export type ApplicationReviewedPayload = z.infer<typeof applicationReviewedSchema>;

export type ConsumedEvent =
  | { eventType: 'payment.completed'; payload: PaymentCompletedPayload }
  | { eventType: 'application.reviewed'; payload: ApplicationReviewedPayload };

/**
 * Parse a raw message from `channel`. Returns null for an unknown channel or a
 * payload that does not match the contract; the caller logs and discards it.
 */
export function parseEvent(channel: string, raw: string): ConsumedEvent | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }

  if (channel === 'payment.completed') {
    const result = paymentCompletedSchema.safeParse(parsed);
    return result.success
      ? { eventType: 'payment.completed', payload: result.data }
      : null;
  }
  if (channel === 'application.reviewed') {
    const result = applicationReviewedSchema.safeParse(parsed);
    return result.success
      ? { eventType: 'application.reviewed', payload: result.data }
      : null;
  }
  return null;
}

/** Human-readable in-app message for each event. */
export function buildMessage(event: ConsumedEvent): string {
  if (event.eventType === 'payment.completed') {
    return `Payment received (ETB ${event.payload.amount.toFixed(2)}) - your registration is complete.`;
  }
  const { decision, comment } = event.payload;
  if (decision === 'approve') return 'Your application was approved.';
  if (decision === 'reject') {
    return `Your application was rejected${comment ? `: ${comment}` : '.'}`;
  }
  return `Your application was returned for changes${comment ? `: ${comment}` : '.'}`;
}

export interface NotificationContent {
  eventType: EventType;
  userId: string;
  eventId: string;
  message: string;
  email?: { subject: string; text: string };
}

/** Map a validated event to the notification row (and optional email). */
export function buildNotificationContent(event: ConsumedEvent): NotificationContent {
  if (event.eventType === 'payment.completed') {
    const { eventId, studentId, amount, reference } = event.payload;
    return {
      eventType: 'payment.completed',
      userId: studentId,
      eventId,
      message: buildMessage(event),
      email: {
        subject: 'Payment received - P7 registration',
        text: [
          'Hello,',
          '',
          `We received your payment of ETB ${amount.toFixed(2)} (reference ${reference}).`,
          'Your registration is now complete.',
          '',
          'P7 Student Registration',
        ].join('\n'),
      },
    };
  }

  const { eventId, studentId } = event.payload;
  return {
    eventType: 'application.reviewed',
    userId: studentId,
    eventId,
    message: buildMessage(event),
  };
}
