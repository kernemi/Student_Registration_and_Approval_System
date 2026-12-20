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

export function formatMoney(amount: number): string {
  return new Intl.NumberFormat('en-ET', {
    style: 'currency',
    currency: 'ETB',
    minimumFractionDigits: 2,
  }).format(amount);
}
