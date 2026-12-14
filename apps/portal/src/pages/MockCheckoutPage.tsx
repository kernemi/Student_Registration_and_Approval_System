import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, Card } from '@p7/design-system';
import { ApiError } from '../lib/api.js';
import { formatMoney, submitPaymentCallback } from '../lib/payments.js';

type CheckoutState = 'idle' | 'paying' | 'success' | 'failed';

/**
 * Portal-local sandbox page returned by the MockProvider checkoutUrl. It posts
 * the server-generated signature back to /api/payments/callback; the "failure"
 * button deliberately tampers the signature so the demo can show a 400.
 */
export function MockCheckoutPage() {
  const [params] = useSearchParams();
  const reference = params.get('reference') ?? '';
  const amountParam = params.get('amount') ?? '';
  const signature = params.get('signature') ?? '';
  const description = params.get('description') ?? 'Registration fee';
  const amount = Number(amountParam);

  const [state, setState] = useState<CheckoutState>('idle');
  const [message, setMessage] = useState<string | null>(null);

  const linkIncomplete =
    reference.trim() === '' ||
    signature.trim() === '' ||
    !Number.isFinite(amount) ||
    amount <= 0;

  const submit = async (mode: 'pay' | 'fail') => {
    if (linkIncomplete) {
      setState('failed');
      setMessage('This checkout link is incomplete. Please start a new checkout from My fees.');
      return;
    }

    setState('paying');
    setMessage(null);

    try {
      await submitPaymentCallback({
        reference,
        signature: mode === 'pay' ? signature : '0'.repeat(64),
        amount,
      });
      setState('success');
    } catch (cause) {
      setState('failed');
      setMessage(
        cause instanceof ApiError ? cause.message : 'Payment could not be processed.',
      );
    }
  };

  if (state === 'success') {
    return (
      <div className="mx-auto mt-16 max-w-lg px-4">
        <Card title="Payment successful" subtitle="Sandbox payment verified">
          <div className="space-y-4 text-sm text-slate-700">
            <p>
              Your payment for <strong>{description}</strong> ({formatMoney(amount)}) was
              verified. The registration will be completed by the payment event.
            </p>
            <p className="rounded-md bg-slate-50 px-3 py-2 font-mono text-xs text-slate-600">
              Reference: {reference}
            </p>
            <Link
              to="/student/fees"
              className="inline-block font-semibold text-blue-700 hover:underline"
            >
              Back to my fees
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return (
    <div className="mx-auto mt-16 max-w-lg px-4">
      <Card title="Sandbox checkout" subtitle={description}>
        <div className="space-y-4">
          <dl className="grid grid-cols-2 gap-2 text-sm">
            <dt className="text-slate-500">Amount</dt>
            <dd className="font-semibold text-slate-900">{formatMoney(amount)}</dd>
            <dt className="text-slate-500">Reference</dt>
            <dd className="break-all font-mono text-xs text-slate-700">{reference || '—'}</dd>
          </dl>

          <p className="rounded-md bg-amber-50 px-3 py-2 text-xs text-amber-800">
            Sandbox mode. No real money is exchanged. “Pay” posts a valid signed callback;
            “Simulate failure” tampers the signature so the server rejects it.
          </p>

          {state === 'failed' && message && (
            <div
              role="alert"
              className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800"
            >
              {message}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              onClick={() => void submit('pay')}
              loading={state === 'paying'}
              aria-label="Pay now"
              disabled={linkIncomplete}
            >
              Pay {formatMoney(amount)}
            </Button>
            <Button
              variant="secondary"
              onClick={() => void submit('fail')}
              disabled={state === 'paying' || linkIncomplete}
              aria-label="Simulate failure"
            >
              Simulate failure
            </Button>
          </div>

          <Link to="/student/fees" className="inline-block text-sm text-slate-500 hover:underline">
            Cancel and return to my fees
          </Link>
        </div>
      </Card>
    </div>
  );
}
