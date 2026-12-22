import { api } from './api.js';

export type FeeStatus = 'pending' | 'paid';

export interface Fee {
  id: string;
  student_id: string;
  application_id: string;
  amount: number;
  description: string;
  status: FeeStatus;
}

export interface CheckoutResult {
  reference: string;
  checkoutUrl: string;
}

export interface PaymentResult {
  ok: boolean;
  reference: string;
  reason?: string;
  chapaReference?: string;
}

export interface FeeReceipt {
  feeId: string;
  applicationId: string;
  description: string;
  amount: number;
  status: FeeStatus;
  reference: string | null;
  provider: string | null;
  paidAt: string | null;
  chapaReference?: string;
  paymentMethod?: string;
  processorReference?: string;
}

export function listMyFees(): Promise<Fee[]> {
  return api.get<Fee[]>('/api/fees/me');
}

export function startCheckout(feeId: string): Promise<CheckoutResult> {
  return api.post<CheckoutResult>('/api/payments/checkout', { feeId });
}

export function submitPaymentCallback(input: {
  reference: string;
  signature: string;
  amount: number;
}): Promise<PaymentResult> {
  return api.post<PaymentResult>('/api/payments/callback', input);
}

export function verifyChapaPayment(txRef: string): Promise<PaymentResult> {
  return api.get<PaymentResult>(
    `/api/payments/chapa/verify?tx_ref=${encodeURIComponent(txRef)}`,
  );
}

export function getFeeReceipt(feeId: string): Promise<FeeReceipt> {
  return api.get<FeeReceipt>(`/api/payments/fees/${encodeURIComponent(feeId)}/receipt`);
}

export function formatMoney(amount: number): string {
  return new Intl.NumberFormat('en-ET', {
    style: 'currency',
    currency: 'ETB',
    minimumFractionDigits: 2,
  }).format(amount);
}
