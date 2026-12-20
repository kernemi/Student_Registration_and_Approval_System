import { createHmac, timingSafeEqual } from 'node:crypto';
import { canonicalAmount } from './signature.js';
import type {
  CallbackVerificationInput,
  CallbackVerificationResult,
  CheckoutInput,
  PaymentProvider,
} from './types.js';

const CHAPA_API_BASE = 'https://api.chapa.co/v1';

type FetchLike = typeof fetch;

interface ChapaInitResponse {
  status?: string;
  message?: string | Record<string, string[]>;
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
    currency?: string;
    tx_ref?: string;
  };
}

function formatChapaMessage(message: unknown, fallback: string): string {
  if (typeof message === 'string' && message.trim()) return message;
  if (message && typeof message === 'object') return JSON.stringify(message);
  return fallback;
}

function sanitizeDescription(description: string): string {
  return description.replace(/[^a-zA-Z0-9._\-\s]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100);
}

function isAbsoluteHttpUrl(value: string): boolean {
  return /^https?:\/\//i.test(value.trim());
}

export class ChapaProvider implements PaymentProvider {
  readonly name = 'chapa' as const;

  constructor(
    private readonly chapaSecret: string,
    private readonly portalBaseUrl = '',
    private readonly fetchImpl: FetchLike = fetch,
  ) {}

  async initCheckout(input: CheckoutInput): Promise<{ checkoutUrl: string }> {
    if (!this.chapaSecret) {
      throw new Error('CHAPA_SECRET is not configured');
    }

    const base = this.portalBaseUrl.trim().replace(/\/+$/, '');
    const payload: Record<string, unknown> = {
      amount: canonicalAmount(input.amount),
      currency: 'ETB',
      tx_ref: input.reference,
      customization: {
        title: 'UniFlow Fee',
        description: sanitizeDescription(input.description) || 'Registration fee',
      },
    };

    if (isAbsoluteHttpUrl(input.callbackUrl)) {
      payload.callback_url = input.callbackUrl.trim();
    }
    if (isAbsoluteHttpUrl(base)) {
      payload.return_url = `${base}/student/fees?tx_ref=${encodeURIComponent(input.reference)}`;
    }

    const response = await this.fetchImpl(`${CHAPA_API_BASE}/transaction/initialize`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.chapaSecret}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = (await response.json().catch(() => ({}))) as ChapaInitResponse;
    if (!response.ok || data.status !== 'success' || !data.data?.checkout_url) {
      throw new Error(
        `Chapa initialization failed: ${formatChapaMessage(data.message, response.statusText || `HTTP ${response.status}`)}`,
      );
    }

    return { checkoutUrl: data.data.checkout_url };
  }

  async verifyCallback(
    input: CallbackVerificationInput,
  ): Promise<CallbackVerificationResult> {
    if (!this.chapaSecret) {
      return { ok: false, reason: 'Chapa is not configured' };
    }

    const response = await this.fetchImpl(
      `${CHAPA_API_BASE}/transaction/verify/${encodeURIComponent(input.reference)}`,
      {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${this.chapaSecret}`,
        },
      },
    );

    const payload = (await response.json().catch(() => ({}))) as ChapaVerifyResponse;
    if (!response.ok || payload.status !== 'success' || payload.data?.status !== 'success') {
      return {
        ok: false,
        reason: formatChapaMessage(payload.message, 'Payment was not verified by Chapa'),
      };
    }

    const paidAmount = Number(payload.data.amount);
    if (!Number.isFinite(paidAmount) || canonicalAmount(paidAmount) !== canonicalAmount(input.feeAmount)) {
      return { ok: false, reason: 'Payment amount does not match the fee' };
    }

    return { ok: true };
  }

  verifyWebhookSignature(rawBody: Buffer | string, signatureHeader: string | undefined): boolean {
    if (!this.chapaSecret || !signatureHeader) return false;
    const expected = createHmac('sha256', this.chapaSecret).update(rawBody).digest('hex');
    const provided = signatureHeader.trim().toLowerCase();
    if (!/^[0-9a-f]+$/.test(provided) || provided.length !== expected.length) {
      return false;
    }
    return timingSafeEqual(Buffer.from(expected, 'utf8'), Buffer.from(provided, 'utf8'));
  }
}
