import { createHmac } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { ChapaProvider } from '../src/providers/chapaProvider.js';
import { createPaymentProvider } from '../src/providers/index.js';
import { MockProvider } from '../src/providers/mockProvider.js';
import { signReference } from '../src/providers/signature.js';

const SECRET = 'provider-test-secret';

describe('MockProvider', () => {
  it('builds a portal-local sandbox URL with the server-known amount', async () => {
    const provider = new MockProvider(SECRET);
    const { checkoutUrl } = await provider.initCheckout({
      reference: 'MOCK-1',
      amount: 1500,
      description: 'Registration fee',
      callbackUrl: '/api/payments/callback',
    });

    expect(provider.name).toBe('mock');
    expect(checkoutUrl).toMatch(/^\/checkout\/mock\?/);
    expect(checkoutUrl).toContain('reference=MOCK-1');
    expect(checkoutUrl).toContain('amount=1500.00');
  });

  it('accepts only a valid signature and matching server-side amount', async () => {
    const provider = new MockProvider(SECRET);
    const reference = 'MOCK-1';

    await expect(
      provider.verifyCallback({
        reference,
        signature: signReference(reference, 1500, SECRET),
        amount: 1500,
        feeAmount: 1500,
      }),
    ).resolves.toEqual({ ok: true });

    await expect(
      provider.verifyCallback({
        reference,
        signature: signReference(reference, 1500, 'wrong'),
        amount: 1500,
        feeAmount: 1500,
      }),
    ).resolves.toMatchObject({ ok: false });

    await expect(
      provider.verifyCallback({
        reference,
        signature: signReference(reference, 1, SECRET),
        amount: 1,
        feeAmount: 1500,
      }),
    ).resolves.toMatchObject({
      ok: false,
      reason: expect.stringContaining('Payment amount does not match the fee'),
    });
  });
});

describe('ChapaProvider', () => {
  it('initializes checkout against Chapa API and verifies server-side status + amount', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'success',
            data: { checkout_url: 'https://checkout.chapa.co/checkout/payment/abc123' },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'success',
            data: { status: 'success', amount: '1500.00', currency: 'ETB', tx_ref: 'CHAPA-1' },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'success',
            data: { status: 'success', amount: '1.00', currency: 'ETB', tx_ref: 'CHAPA-1' },
          }),
          { status: 200 },
        ),
      );

    const provider = new ChapaProvider('CHASECK_TEST-secret', 'http://localhost:8088', fetchMock);
    const reference = 'CHAPA-1';

    const { checkoutUrl } = await provider.initCheckout({
      reference,
      amount: 1500,
      description: 'Registration fee',
      callbackUrl: 'https://example.trycloudflare.com/api/payments/chapa/webhook',
    });
    expect(checkoutUrl).toBe('https://checkout.chapa.co/checkout/payment/abc123');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://api.chapa.co/v1/transaction/initialize',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          Authorization: 'Bearer CHASECK_TEST-secret',
        }),
      }),
    );

    const initBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as Record<string, unknown>;
    expect(initBody.callback_url).toBe('https://example.trycloudflare.com/api/payments/chapa/webhook');
    expect(initBody.return_url).toBe('http://localhost:8088/student/fees?tx_ref=CHAPA-1');

    await expect(
      provider.verifyCallback({
        reference,
        signature: 'unused',
        amount: 1500,
        feeAmount: 1500,
      }),
    ).resolves.toEqual({ ok: true });

    await expect(
      provider.verifyCallback({
        reference,
        signature: 'unused',
        amount: 1500,
        feeAmount: 1500,
      }),
    ).resolves.toMatchObject({
      ok: false,
      reason: expect.stringContaining('Payment amount does not match the fee'),
    });

    const unconfigured = new ChapaProvider('', '', fetchMock);
    await expect(
      unconfigured.initCheckout({
        reference,
        amount: 1500,
        description: 'Registration fee',
        callbackUrl: '/api/payments/callback',
      }),
    ).rejects.toThrow('CHAPA_SECRET is not configured');
  });

  it('verifies Chapa webhook HMAC-SHA256 signatures safely', () => {
    const provider = new ChapaProvider('CHASECK_TEST-secret');
    const rawBody = Buffer.from('{"tx_ref":"CHAPA-1","status":"success"}');
    const validSignature = createHmac('sha256', 'CHASECK_TEST-secret')
      .update(rawBody)
      .digest('hex');

    expect(provider.verifyWebhookSignature(rawBody, validSignature)).toBe(true);
    expect(provider.verifyWebhookSignature(rawBody, 'deadbeef')).toBe(false);
    expect(provider.verifyWebhookSignature(rawBody, undefined)).toBe(false);
  });

  it('uses Chapa v2 endpoints for CHAPA_TEST_PRIV_ keys and accepts integer cents + uppercase SUCCESS', async () => {
    const fetchMock = vi.fn<typeof fetch>()
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'success',
            data: { checkout_url: 'https://checkout.chapa.co/checkout/payment/v2test' },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'success',
            data: { status: 'SUCCESS', amount: 150000, currency: 'ETB', merchant_reference: 'CHAPA-V2' },
          }),
          { status: 200 },
        ),
      )
      .mockResolvedValueOnce(
        new Response(
          JSON.stringify({
            status: 'error',
            message: 'Invalid API key',
          }),
          { status: 401 },
        ),
      );

    const provider = new ChapaProvider('CHAPA_TEST_PRIV_example', 'http://localhost:8088', fetchMock);

    const { checkoutUrl } = await provider.initCheckout({
      reference: 'CHAPA-V2',
      amount: 1500,
      description: 'Registration fee',
      callbackUrl: 'https://example.trycloudflare.com/api/payments/chapa/webhook',
    });
    expect(checkoutUrl).toBe('https://checkout.chapa.co/checkout/payment/v2test');
    expect(fetchMock).toHaveBeenNthCalledWith(
      1,
      'https://api.chapa.global/v2/payments/hosted',
      expect.objectContaining({
        method: 'POST',
        headers: expect.objectContaining({
          'Idempotency-Key': 'CHAPA-V2',
        }),
      }),
    );

    const initBody = JSON.parse(String(fetchMock.mock.calls[0]?.[1]?.body)) as Record<string, unknown>;
    expect(initBody.amount).toBe(150000);
    expect(initBody.merchant_reference).toBe('CHAPA-V2');
    expect(initBody.customer).toMatchObject({ email: expect.any(String) });

    await expect(
      provider.verifyCallback({
        reference: 'CHAPA-V2',
        signature: 'unused',
        amount: 1500,
        feeAmount: 1500,
      }),
    ).resolves.toEqual({ ok: true });
    expect(fetchMock).toHaveBeenNthCalledWith(
      2,
      'https://api.chapa.global/v2/payments/CHAPA-V2/verify',
      expect.objectContaining({ method: 'GET' }),
    );

    await expect(
      provider.initCheckout({
        reference: 'CHAPA-V2-ERR',
        amount: 1500,
        description: 'Registration fee',
        callbackUrl: 'https://example.trycloudflare.com/api/payments/chapa/webhook',
      }),
    ).rejects.toMatchObject({
      status: 422,
      code: 'PAYMENT_PROVIDER_ERROR',
      message: expect.stringContaining('Invalid API key'),
    });
  });
});

describe('createPaymentProvider', () => {
  const base = {
    signingSecret: SECRET,
    chapaSecret: 'chapa-secret',
    portalBaseUrl: '',
  };

  it('selects the adapter from PAYMENT_PROVIDER', () => {
    expect(createPaymentProvider({ ...base, provider: 'mock' }).name).toBe('mock');
    expect(createPaymentProvider({ ...base, provider: 'chapa' }).name).toBe('chapa');
  });
});
