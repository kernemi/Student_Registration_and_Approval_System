// HMAC-SHA256 helpers shared by the provider adapters. The signed message is
// exactly `reference|amount` with the amount rendered to two decimal places so
// a JSON number and the sandbox page produce the same bytes.
import { createHmac, timingSafeEqual } from 'node:crypto';

export function canonicalAmount(amount: number): string {
  return amount.toFixed(2);
}

export function signReference(reference: string, amount: number, secret: string): string {
  return createHmac('sha256', secret)
    .update(`${reference}|${canonicalAmount(amount)}`)
    .digest('hex');
}

export function verifyReferenceSignature(
  reference: string,
  amount: number,
  signature: string,
  secret: string,
): boolean {
  const expected = signReference(reference, amount, secret);
  const provided = signature.trim().toLowerCase();
  if (!/^[0-9a-f]+$/.test(provided) || provided.length !== expected.length) {
    return false;
  }
  return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(provided, 'utf8'));
}
