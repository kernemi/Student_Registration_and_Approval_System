import {
  canonicalAmount,
  signReference,
  verifyReferenceSignature,
} from './signature.js';
import type {
  CallbackVerificationInput,
  CallbackVerificationResult,
  CheckoutInput,
  PaymentProvider,
} from './types.js';

export class MockProvider implements PaymentProvider {
  readonly name = 'mock' as const;

  constructor(
    private readonly signingSecret: string,
    private readonly portalBaseUrl = '',
  ) {}

  async initCheckout(input: CheckoutInput): Promise<{ checkoutUrl: string }> {
    const query = new URLSearchParams({
      reference: input.reference,
      amount: canonicalAmount(input.amount),
      description: input.description,
      signature: signReference(input.reference, input.amount, this.signingSecret),
    });
    const path = `/checkout/mock?${query.toString()}`;
    const base = this.portalBaseUrl.replace(/\/+$/, '');
    return { checkoutUrl: base ? `${base}${path}` : path };
  }

  async verifyCallback(
    input: CallbackVerificationInput,
  ): Promise<CallbackVerificationResult> {
    if (
      !verifyReferenceSignature(
        input.reference,
        input.amount,
        input.signature,
        this.signingSecret,
      )
    ) {
      return { ok: false, reason: 'Invalid payment signature' };
    }

    if (canonicalAmount(input.amount) !== canonicalAmount(input.feeAmount)) {
      return { ok: false, reason: 'Payment amount does not match the fee' };
    }

    return { ok: true };
  }
}
