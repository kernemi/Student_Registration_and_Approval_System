// Chapa adapter stub (design.md §6). It uses the same interface as the mock
// provider, so PAYMENT_PROVIDER=chapa swaps the adapter without touching the
// service code. A production adapter would call Chapa's transaction/initialize
// endpoint and validate Chapa's callback signature; this stub keeps the
// checkout local and reuses the sandbox HMAC for deterministic tests.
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

export class ChapaProvider implements PaymentProvider {
  readonly name = 'chapa' as const;

  constructor(
    private readonly chapaSecret: string,
    private readonly portalBaseUrl = '',
  ) {}

  async initCheckout(input: CheckoutInput): Promise<{ checkoutUrl: string }> {
    if (!this.chapaSecret) {
      throw new Error('CHAPA_SECRET is not configured');
    }
    const query = new URLSearchParams({
      reference: input.reference,
      amount: canonicalAmount(input.amount),
      description: input.description,
      provider: 'chapa',
      // Sandbox stub: a production adapter would receive Chapa's own
      // signature; this keeps the local checkout page usable.
      signature: signReference(input.reference, input.amount, this.chapaSecret),
    });
    const path = `/checkout/mock?${query.toString()}`;
    const base = this.portalBaseUrl.replace(/\/+$/, '');
    return { checkoutUrl: base ? `${base}${path}` : path };
  }

  async verifyCallback(
    input: CallbackVerificationInput,
  ): Promise<CallbackVerificationResult> {
    if (!this.chapaSecret) {
      return { ok: false, reason: 'Chapa is not configured' };
    }
    if (
      !verifyReferenceSignature(
        input.reference,
        input.amount,
        input.signature,
        this.chapaSecret,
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
