import { createHmac, timingSafeEqual } from 'node:crypto';
import { HttpError } from '../lib/httpError.js';
import { canonicalAmount } from './signature.js';
import type {
  CallbackVerificationInput,
  CallbackVerificationResult,
  CheckoutInput,
  PaymentProvider,
} from './types.js';

const CHAPA_V1_BASE = 'https://api.chapa.co/v1';
const CHAPA_V2_BASE = 'https://api.chapa.global/v2';

type FetchLike = typeof fetch;

interface ChapaInitResponse {
  status?: string;
  message?: string | Record<string, string[]>;
  errors?: unknown;
  data?: {
    checkout_url?: string;
  };
}

interface ChapaVerifyResponse {
  status?: string;
  message?: string;
  data?: {
    status?: string;
    amount?: string | number;
    service_fee?: string | number;
    currency?: string;
    tx_ref?: string;
    merchant_reference?: string;
    chapa_reference?: string;
    reference?: string;
    payment_method?: string;
    processor_reference?: string;
  };
}

function formatChapaMessage(data: ChapaInitResponse | ChapaVerifyResponse, fallback: string): string {
  const parts: string[] = [];
  if (typeof data.message === 'string' && data.message.trim()) {
    parts.push(data.message.trim());
  } else if (data.message && typeof data.message === 'object') {
    parts.push(JSON.stringify(data.message));
  }
  if ('errors' in data && data.errors) {
    parts.push(JSON.stringify(data.errors));
  }
  return parts.length > 0 ? parts.join(' — ') : fallback;
}

function sanitizeDescription(description: string): string {
  return description.replace(/[^a-zA-Z0-9._\-\s]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
}

function isAbsoluteHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

function isHttpsUrl(value: string): boolean {
  return /^https:\/\//i.test(value.trim());
}

function isV2Key(secret: string): boolean {
  return /^CHAPA_(TEST|LIVE)_PRIV_/i.test(secret.trim());
}

function toCents(amount: number): number {
  return Math.round(amount * 100);
}

export class ChapaProvider implements PaymentProvider {
  readonly name = 'chapa' as const;

  private readonly secret: string;
  private readonly v2: boolean;

  constructor(
    chapaSecret: string,
    private readonly portalBaseUrl = '',
    private readonly fetchImpl: FetchLike = fetch,
  ) {
    this.secret = chapaSecret.trim();
    this.v2 = isV2Key(this.secret);
  }

  async initCheckout(input: CheckoutInput): Promise<{ checkoutUrl: string }> {
    if (!this.secret) {
      throw new HttpError(500, 'PAYMENT_CONFIG_ERROR', 'CHAPA_SECRET is not configured');
    }

    const base = this.portalBaseUrl.trim().replace(/\/+$/, '');
    const email = `student-${input.reference.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toLowerCase()}@uniflow.local`;
    const returnUrl = this.v2
      ? isHttpsUrl(base)
        ? `${base}/student/fees?tx_ref=${encodeURIComponent(input.reference)}`
        : isHttpsUrl(input.callbackUrl)
          ? `${new URL(input.callbackUrl.trim()).origin}/student/fees?tx_ref=${encodeURIComponent(input.reference)}`
          : undefined
      : isAbsoluteHttpUrl(base)
        ? `${base}/student/fees?tx_ref=${encodeURIComponent(input.reference)}`
        : undefined;
    const description = sanitizeDescription(input.description) || 'Registration fee';

    const payload: Record<string, unknown> = this.v2
      ? {
          amount: toCents(input.amount),
          currency: 'ETB',
          merchant_reference: input.reference.slice(0, 20),
          customer: {
            first_name: 'UniFlow',
            last_name: 'Student',
            email,
          },
          customization: {
            title: 'UniFlow Fee',
            description,
          },
          ...(returnUrl ? { return_url: returnUrl } : {}),
        }
      : {
          amount: canonicalAmount(input.amount),
          currency: 'ETB',
          email,
          first_name: 'UniFlow',
          last_name: 'Student',
          tx_ref: input.reference,
          customization: {
            title: 'UniFlow Fee',
            description,
          },
          ...(isAbsoluteHttpUrl(input.callbackUrl) ? { callback_url: input.callbackUrl.trim() } : {}),
          ...(returnUrl ? { return_url: returnUrl } : {}),
        };

    const initUrl = this.v2
      ? `${CHAPA_V2_BASE}/payments/hosted`
      : `${CHAPA_V1_BASE}/transaction/initialize`;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${this.secret}`,
      'Content-Type': 'application/json',
      ...(this.v2 ? { 'Idempotency-Key': input.reference.slice(0, 64) } : {}),
    };

    const response = await this.fetchImpl(initUrl, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    });

    const data = (await response.json().catch(() => ({}))) as ChapaInitResponse;
    if (!response.ok || data.status?.toLowerCase() !== 'success' || !data.data?.checkout_url) {
      const detail = formatChapaMessage(
        data,
        response.statusText || `HTTP ${response.status}`,
      );
      throw new HttpError(
        422,
        'PAYMENT_PROVIDER_ERROR',
        `Chapa initialization failed (${response.status}): ${detail}`,
      );
    }

    return { checkoutUrl: data.data.checkout_url };
  }

  async verifyCallback(
    input: CallbackVerificationInput,
  ): Promise<CallbackVerificationResult> {
    if (!this.secret) {
      return { ok: false, reason: 'Chapa is not configured' };
    }

    const ref = this.v2 ? input.reference.slice(0, 20) : input.reference;
    const verifyUrl = this.v2
      ? `${CHAPA_V2_BASE}/payments/${encodeURIComponent(ref)}/verify`
      : `${CHAPA_V1_BASE}/transaction/verify/${encodeURIComponent(ref)}`;

    const response = await this.fetchImpl(verifyUrl, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${this.secret}`,
      },
    });

    const payload = (await response.json().catch(() => ({}))) as ChapaVerifyResponse;
    const txStatus = payload.data?.status?.toUpperCase();
    if (!response.ok || payload.status?.toLowerCase() !== 'success' || txStatus !== 'SUCCESS') {
      return {
        ok: false,
        reason: formatChapaMessage(payload, 'Payment was not verified by Chapa'),
      };
    }

    const paidAmount = Number(payload.data?.amount);
    const serviceFee = Number(payload.data?.service_fee ?? 0);
    const expectedCents = toCents(input.feeAmount);
    const feeCents = Number.isFinite(serviceFee) ? Math.round(serviceFee) : 0;
    const paidCents = Number.isFinite(paidAmount) ? Math.round(paidAmount) : NaN;
    const amountMatches = this.v2
      ? paidCents === expectedCents ||
        (feeCents > 0 && paidCents - feeCents === expectedCents)
      : Number.isFinite(paidAmount) && canonicalAmount(paidAmount) === canonicalAmount(input.feeAmount);

    if (!amountMatches) {
      console.warn('[payments] chapa amount mismatch', {
        reference: ref,
        receivedAmount: payload.data?.amount,
        serviceFee: payload.data?.service_fee,
        expectedCents,
        feeAmount: input.feeAmount,
      });
      return {
        ok: false,
        reason: `Payment amount does not match the fee (received ${String(payload.data?.amount ?? 'unknown')}, expected ${this.v2 ? `${expectedCents} cents` : canonicalAmount(input.feeAmount)})`,
      };
    }

    const chapaReference =
      payload.data?.chapa_reference ?? payload.data?.reference ?? undefined;

    return {
      ok: true,
      ...(chapaReference ? { chapaReference } : {}),
      ...(payload.data?.payment_method ? { paymentMethod: payload.data.payment_method } : {}),
      ...(payload.data?.processor_reference ? { processorReference: payload.data.processor_reference } : {}),
    };
  }

  verifyWebhookSignature(rawBody: Buffer | string, signatureHeader: string | undefined): boolean {
    if (!this.secret || !signatureHeader) return false;
    const expected = createHmac('sha256', this.secret).update(rawBody).digest('hex');
    const provided = signatureHeader.trim().toLowerCase();
    if (!/^[0-9a-f]+$/.test(provided) || provided.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(provided, 'utf8'));
  }
}
