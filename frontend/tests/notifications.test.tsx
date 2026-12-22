// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../src/App.js';
import { AuthProvider } from '../src/state/AuthContext.js';
import { ServiceStatusProvider } from '../src/state/ServiceStatus.js';
import { TOKEN_KEY } from '../src/lib/api.js';
import { jsonResponse, stubApi } from './helpers/mockApi.js';

const STUDENT = { id: 's1', name: 'Abebe Bikila', role: 'student' };

const PAYMENT_NOTIFICATION = {
  id: 'n1',
  user_id: STUDENT.id,
  event_id: 'evt-1',
  event_type: 'payment.completed',
  message: 'Payment received (ETB 1500.00) - your registration is complete.',
  read: false,
  created_at: '2026-12-14T10:00:00.000Z',
};

const REVIEW_NOTIFICATION = {
  id: 'n2',
  user_id: STUDENT.id,
  event_id: 'evt-2',
  event_type: 'application.reviewed',
  message: 'Your application was approved.',
  read: true,
  created_at: '2026-12-13T09:00:00.000Z',
};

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

describe('notification centre', () => {
  it('lists own notifications newest first with unread and read states', async () => {
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/notifications': [PAYMENT_NOTIFICATION, REVIEW_NOTIFICATION],
    });

    renderAt('/notifications');

    expect(
      await screen.findByRole('heading', { name: 'Notifications', level: 1 }),
    ).toBeInTheDocument();
    expect(await screen.findByText(PAYMENT_NOTIFICATION.message)).toBeInTheDocument();
    expect(screen.getByText(REVIEW_NOTIFICATION.message)).toBeInTheDocument();
    expect(screen.getByText('1 unread of 2')).toBeInTheDocument();
    expect(screen.getByText('Unread')).toBeInTheDocument();

    const rows = screen.getAllByRole('listitem');
    expect(rows[0]).toHaveAttribute('data-read', 'false');
    expect(rows[1]).toHaveAttribute('data-read', 'true');
  });

  it('marks a notification read and reflects it locally', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/notifications': [PAYMENT_NOTIFICATION],
      'PATCH /api/notifications/n1': { ...PAYMENT_NOTIFICATION, read: true },
    });

    renderAt('/notifications');

    await user.click(
      await screen.findByRole('button', { name: `Mark read: ${PAYMENT_NOTIFICATION.message}` }),
    );

    expect(await screen.findByText('You are all caught up.')).toBeInTheDocument();
    expect(screen.queryByText('Unread')).not.toBeInTheDocument();

    const patch = fetchMock.mock.calls.find(
      ([input, init]) => String(input) === '/api/notifications/n1' && init?.method === 'PATCH',
    );
    expect(patch).toBeDefined();
    expect(JSON.parse(String(patch?.[1]?.body))).toEqual({ read: true });
  });

  it('shows the unread badge in the header bell', async () => {
    const user = userEvent.setup();
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/notifications': [PAYMENT_NOTIFICATION, REVIEW_NOTIFICATION],
    });

    renderAt('/student');

    const bell = await screen.findByRole('button', { name: /Notifications \(1 unread\)/ });
    expect(within(bell).getByText('1')).toBeInTheDocument();

    await user.click(bell);

    expect(await screen.findByRole('region', { name: 'Recent notifications' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'View all' })).toHaveAttribute(
      'href',
      '/notifications',
    );
  });

  it('reports a mark-read failure without losing the list', async () => {
    const user = userEvent.setup();
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/notifications': [PAYMENT_NOTIFICATION],
      'PATCH /api/notifications/n1': jsonResponse(
        { error: { code: 'FORBIDDEN', message: 'You do not have permission' } },
        403,
      ),
    });

    renderAt('/notifications');

    await user.click(
      await screen.findByRole('button', { name: `Mark read: ${PAYMENT_NOTIFICATION.message}` }),
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('You do not have permission');
    expect(screen.getByText(PAYMENT_NOTIFICATION.message)).toBeInTheDocument();
  });
});
