import { describe, expect, it } from 'vitest';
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
    ).resolves.toMatchObject({ ok: false, reason: 'Payment amount does not match the fee' });
  });
});

describe('ChapaProvider stub', () => {
  it('uses CHAPA_SECRET for the signature and requires configuration for checkout', async () => {
    const provider = new ChapaProvider('chapa-secret');
    const reference = 'CHAPA-1';

    const { checkoutUrl } = await provider.initCheckout({
      reference,
      amount: 1500,
      description: 'Registration fee',
      callbackUrl: '/api/payments/callback',
    });
    expect(checkoutUrl).toContain('provider=chapa');

    await expect(
      provider.verifyCallback({
        reference,
        signature: signReference(reference, 1500, 'chapa-secret'),
        amount: 1500,
        feeAmount: 1500,
      }),
    ).resolves.toEqual({ ok: true });

    const unconfigured = new ChapaProvider('');
    await expect(
      unconfigured.initCheckout({
        reference,
        amount: 1500,
        description: 'Registration fee',
        callbackUrl: '/api/payments/callback',
      }),
    ).rejects.toThrow('CHAPA_SECRET is not configured');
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
