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
  feeAmount: number;
}

export interface CallbackVerificationResult {
  ok: boolean;
  reason?: string;
  chapaReference?: string;
  paymentMethod?: string;
  processorReference?: string;
}

export interface PaymentProvider {
  readonly name: ProviderName;
  initCheckout(input: CheckoutInput): Promise<{ checkoutUrl: string }>;
  verifyCallback(input: CallbackVerificationInput): Promise<CallbackVerificationResult>;
}
