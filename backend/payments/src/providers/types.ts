// PaymentProvider adapter (design.md §6). The Payment service depends only on
// this interface; swapping MockProvider for ChapaProvider is an environment
// configuration change (PAYMENT_PROVIDER), never a service-code change
// (Requirements 5.6, 5.7).
export type ProviderName = 'mock' | 'chapa';

export interface CheckoutInput {
  reference: string;
  amount: number;
  description: string;
  callbackUrl: string;
}

export interface CallbackVerificationInput {
  reference: string;
  signature: string;
  amount: number;
  /** Server-side fee amount from payments.fees (never the client's amount). */
  feeAmount: number;
}

export interface CallbackVerificationResult {
  ok: boolean;
  reason?: string;
}

export interface PaymentProvider {
  readonly name: ProviderName;
  /** Create a checkout for a server-known amount; returns the redirect target. */
  initCheckout(input: CheckoutInput): Promise<{ checkoutUrl: string }>;
  /** Verify an inbound callback: signature + amount agreement. */
  verifyCallback(input: CallbackVerificationInput): Promise<CallbackVerificationResult>;
}
