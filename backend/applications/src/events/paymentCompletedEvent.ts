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
