// Consumer-side payment.completed payload (contracts/asyncapi/payment.completed.yaml).
// The contract test reads the YAML and asserts the keys stay in sync; a payload
// that fails validation is logged and discarded (Requirement 6.5).
import { z } from 'zod';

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

export type PaymentCompletedPayload = z.infer<typeof paymentCompletedSchema>;

/**
 * Parse a raw `payment.completed` message. Returns null for another channel or
 * an out-of-contract payload; the consumer logs and discards it.
 */
export function parsePaymentCompleted(
  channel: string,
  raw: string,
): PaymentCompletedPayload | null {
  if (channel !== 'payment.completed') return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  const result = paymentCompletedSchema.safeParse(parsed);
  return result.success ? result.data : null;
}
