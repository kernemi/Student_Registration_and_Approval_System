// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../src/App.js';
import { AuthProvider } from '../src/state/AuthContext.js';
import { ServiceStatusProvider } from '../src/state/ServiceStatus.js';
import { TOKEN_KEY } from '../src/lib/api.js';
import { jsonResponse, stubApi } from './helpers/mockApi.js';

const STUDENT = { id: 's1', name: 'Abebe Bikila', role: 'student' };

const PENDING_FEE = {
  id: 'f1',
  student_id: STUDENT.id,
  application_id: 'a1',
  amount: 1500,
  description: 'Registration fee - 2026 Fall',
  status: 'pending',
};

const PAID_FEE = {
  ...PENDING_FEE,
  id: 'f2',
  description: 'Late registration fee',
  amount: 500,
  status: 'paid',
};

const CHECKOUT_URL =
  '/checkout/mock?reference=MOCK-1&amount=1500.00&description=Registration%20fee&signature=abc123';

function renderAt(path: string) {
  return render(
    <ServiceStatusProvider>
      <AuthProvider>
        <MemoryRouter
          initialEntries={[path]}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </ServiceStatusProvider>,
  );
}

beforeEach(() => {
  localStorage.clear();
  localStorage.setItem(TOKEN_KEY, 'student-token');
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('my fees and sandbox checkout', () => {
  it('lists the student fees and starts checkout for a pending fee', async () => {
    const user = userEvent.setup();
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/fees/me': [PENDING_FEE, PAID_FEE],
      'POST /api/payments/checkout': {
        reference: 'MOCK-1',
        checkoutUrl: CHECKOUT_URL,
      },
    });

    renderAt('/student/fees');

    expect(await screen.findByRole('heading', { name: 'My fees' })).toBeInTheDocument();
    expect(await screen.findByText(PENDING_FEE.description)).toBeInTheDocument();
    expect(screen.getByText('Pending')).toBeInTheDocument();
    expect(screen.getByText('Paid')).toBeInTheDocument();
    const payButton = screen.getByRole('button', {
      name: `Pay ${PENDING_FEE.description}`,
    });
    expect(payButton).toBeInTheDocument();

    await user.click(payButton);

    expect(await screen.findByRole('heading', { name: 'Sandbox checkout' })).toBeInTheDocument();
    expect(screen.getByText(/MOCK-1/)).toBeInTheDocument();
  });

  it('posts the signed callback from the sandbox page and shows success', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      'POST /api/payments/callback': { ok: true, reference: 'MOCK-1' },
    });

    renderAt('/checkout/mock?reference=MOCK-1&amount=1500.00&description=Registration%20fee&signature=abc123');

    expect(await screen.findByRole('heading', { name: 'Sandbox checkout' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Pay now' }));

    expect(await screen.findByRole('heading', { name: 'Payment successful' })).toBeInTheDocument();
    expect(screen.getByText(/Reference: MOCK-1/)).toBeInTheDocument();

    const callback = fetchMock.mock.calls.find(
      ([input, init]) => String(input) === '/api/payments/callback' && init?.method === 'POST',
    );
    expect(callback).toBeDefined();
    expect(JSON.parse(String(callback?.[1]?.body))).toEqual({
      reference: 'MOCK-1',
      signature: 'abc123',
      amount: 1500,
    });
  });

  it('shows the server rejection when the sandbox simulates a failure', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      'POST /api/payments/callback': jsonResponse(
        { error: { code: 'INVALID_PAYMENT', message: 'Invalid payment signature' } },
        400,
      ),
    });

    renderAt('/checkout/mock?reference=MOCK-1&amount=1500.00&description=Registration%20fee&signature=abc123');

    await user.click(await screen.findByRole('button', { name: 'Simulate failure' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid payment signature');

    const callback = fetchMock.mock.calls.find(
      ([input, init]) => String(input) === '/api/payments/callback' && init?.method === 'POST',
    );
    expect(callback).toBeDefined();
    expect(JSON.parse(String(callback?.[1]?.body)).signature).toHaveLength(64);
  });
});
