// payment.completed event (contracts/asyncapi/payment.completed.yaml).
// Pure payload construction and schema validation: no I/O, so the publisher
// and tests assert the exact AsyncAPI contract without a broker.
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { FeeRecord, PaymentRecord } from '../repositories/payments.repository.js';

export interface PaymentCompletedEvent {
  eventId: string;
  studentId: string;
  feeId: string;
  applicationId: string;
  amount: number;
  paidAt: string;
  reference: string;
}

/**
 * Mirrors `contracts/asyncapi/payment.completed.yaml`. The contract test reads
 * the YAML and asserts these keys/required fields stay in sync.
 */
export const paymentCompletedEventSchema = z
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

export interface PaymentEventPublisher {
  publish(event: PaymentCompletedEvent): Promise<void>;
}

export function buildPaymentCompletedEvent(
  fee: FeeRecord,
  payment: PaymentRecord,
  now: () => Date = () => new Date(),
): PaymentCompletedEvent {
  const paidAt = payment.paidAt ?? now();
  return {
    eventId: randomUUID(),
    studentId: fee.studentId,
    feeId: fee.id,
    applicationId: fee.applicationId,
    amount: Number(payment.amount.toFixed(2)),
    paidAt: paidAt.toISOString(),
    reference: payment.reference,
  };
}

/** Validate before publishing; a failure is a programming error, not user input. */
export function assertPaymentCompletedEvent(event: PaymentCompletedEvent): PaymentCompletedEvent {
  return paymentCompletedEventSchema.parse(event);
}
