// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../src/App.js';
import { AuthProvider } from '../src/state/AuthContext.js';
import { ServiceStatusProvider } from '../src/state/ServiceStatus.js';
import { TOKEN_KEY } from '../src/lib/api.js';
import { jsonResponse, stubApi } from './helpers/mockApi.js';

const STUDENT = { id: 's1', name: 'Abebe Bikila', role: 'student' };
const REGISTRAR = { id: 'r1', name: 'Registrar Ruth', role: 'registrar' };

const APPLICATION = {
  id: 'a1',
  student_id: STUDENT.id,
  status: 'AWAITING_PAYMENT',
  department: 'Software Engineering',
  semester: '2026-Fall',
  personal_data: { first_name: 'Abebe', last_name: 'Bikila' },
  submitted_at: '2026-12-12T10:00:00.000Z',
  updated_at: '2026-12-13T10:00:00.000Z',
  review_comment: null,
};

const DOCUMENT = {
  id: 'd1',
  application_id: 'a1',
  doc_type: 'transcript',
  type: 'pdf',
  size_bytes: 1024,
  uploaded_at: '2026-12-12T11:00:00.000Z',
};

const FEE = {
  id: 'f1',
  student_id: STUDENT.id,
  application_id: 'a1',
  amount: 1500,
  description: 'Registration fee',
  status: 'pending',
};

const NOTIFICATION = {
  id: 'n1',
  user_id: STUDENT.id,
  event_id: 'e1',
  event_type: 'application.reviewed',
  message: 'Your application was approved.',
  read: false,
  created_at: '2026-12-13T10:00:00.000Z',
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

describe('dashboard final pass', () => {
  it('shows the student overview from tenant-scoped application, document, fee and notification calls', async () => {
    const fetchMock = stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/me': [APPLICATION],
      'GET /api/documents': [DOCUMENT],
      'GET /api/fees/me': [FEE],
      'GET /api/notifications': [NOTIFICATION],
    });

    renderAt('/student');

    expect(await screen.findByText('Awaiting payment')).toBeInTheDocument();
    expect(screen.getByText('Payment required')).toBeInTheDocument();
    expect(screen.getByText(/Checklist: Transcript 1 · ID card 0 · Other 0/)).toBeInTheDocument();
    expect(screen.getByText('1 pending')).toBeInTheDocument();
    expect(screen.getByText('1 unread')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Pay fee for Software Engineering' })).toBeInTheDocument();

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([input]) =>
          String(input).includes('/api/documents?applicationId=a1'),
        ),
      ).toBe(true),
    );
  });

  it('keeps the dashboard usable when an optional overview request fails', async () => {
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/me': [APPLICATION],
      'GET /api/documents': jsonResponse({ error: { code: 'NOT_FOUND', message: 'no stub' } }, 404),
      'GET /api/fees/me': [],
      'GET /api/notifications': [],
    });

    renderAt('/student');

    expect(await screen.findByText('Software Engineering')).toBeInTheDocument();
    expect(screen.getByText('None yet')).toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('shows a shared-contract 400 inline when a dashboard quick action fails', async () => {
    const user = userEvent.setup();
    const draft = { ...APPLICATION, status: 'DRAFT', submitted_at: null };
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/me': [draft],
      'GET /api/fees/me': [],
      'GET /api/notifications': [],
      'POST /api/applications/a1/submit': jsonResponse(
        {
          error: {
            code: 'ILLEGAL_TRANSITION',
            message: 'Attach a transcript before submitting',
          },
        },
        400,
      ),
    });

    renderAt('/student');

    await user.click(await screen.findByRole('button', { name: 'Submit Software Engineering application' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Attach a transcript before submitting',
    );
    expect(screen.getByText('Draft')).toBeInTheDocument();
  });

  it('keeps the dashboard mounted and shows the global banner on a 503', async () => {
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/me': jsonResponse(
        { error: { code: 'BAD_GATEWAY', message: 'Applications is down' } },
        503,
      ),
      'GET /api/fees/me': [],
      'GET /api/notifications': [],
    });

    renderAt('/student');

    expect(await screen.findByText(/temporarily unavailable/i)).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: /welcome back, Abebe Bikila/i })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBe('student-token');
  });

  it('shows queue counts and a reports entry point for registrars', async () => {
    localStorage.setItem(TOKEN_KEY, 'registrar-token');
    const registered = { ...APPLICATION, id: 'a2', status: 'REGISTERED' };
    const submitted = { ...APPLICATION, id: 'a3', status: 'SUBMITTED' };
    const fetchMock = stubApi({
      'GET /api/auth/me': REGISTRAR,
      'GET /api/applications': [APPLICATION, registered, submitted],
    });

    renderAt('/registrar');

    expect(await screen.findByRole('heading', { name: 'Registrar workspace' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Open reports' })).toHaveAttribute(
      'href',
      '/registrar/reports',
    );
    await waitFor(() =>
      expect(screen.getByLabelText('Queue status counts')).toHaveTextContent('1 submitted'),
    );
    expect(screen.getByLabelText('Queue status counts')).toHaveTextContent('1 registered');

    const user = userEvent.setup();
    await user.click(screen.getByRole('link', { name: 'Open reports' }));
    expect(await screen.findByRole('heading', { name: 'Reports' })).toBeInTheDocument();

    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([input]) =>
          String(input).includes('/api/applications?status=SUBMITTED'),
        ),
      ).toBe(true),
    );
    expect(
      fetchMock.mock.calls.some(([input]) => String(input) === '/api/applications'),
    ).toBe(true);
  });
});
