// Mock payment adapter (default). Checkout redirects to the portal-local
// sandbox page, which posts a signed callback back to the Payment service.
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
      // Sandbox-only: the server-generated signature lets the portal page post
      // a valid callback without exposing PAYMENT_SIGNING_SECRET to the browser.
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

    // The callback amount must equal the server-side fee amount. The payload
    // amount is never trusted as the source of truth (Requirements 5.3).
    if (canonicalAmount(input.amount) !== canonicalAmount(input.feeAmount)) {
      return { ok: false, reason: 'Payment amount does not match the fee' };
    }

    return { ok: true };
  }
}
