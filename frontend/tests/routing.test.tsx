// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../src/App.js';
import { AuthProvider } from '../src/state/AuthContext.js';
import { ServiceStatusProvider } from '../src/state/ServiceStatus.js';
import { TOKEN_KEY } from '../src/lib/api.js';
import { jsonResponse, stubApi } from './helpers/mockApi.js';

const STUDENT = { id: 's1', name: 'Abebe Bikila', role: 'student' };
const REGISTRAR = { id: 'r1', name: 'Registrar Ruth', role: 'registrar' };

const STUDENT_APPLICATION = {
  id: 'a1',
  student_id: STUDENT.id,
  status: 'SUBMITTED',
  department: 'Software Engineering',
  semester: '2026-Fall',
  personal_data: { first_name: 'Abebe', last_name: 'Bikila' },
  submitted_at: '2026-12-12T10:00:00.000Z',
  updated_at: '2026-12-12T10:00:00.000Z',
  review_comment: null,
};

const OTHER_APPLICATION = {
  ...STUDENT_APPLICATION,
  id: 'a2',
  student_id: 's2',
  department: 'Computer Science',
  personal_data: { first_name: 'Sara', last_name: 'Tesfaye' },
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
  vi.stubGlobal(
    'fetch',
    vi.fn().mockResolvedValue(jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'nope' } }, 401)),
  );
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('role-based routing', () => {
  it('sends anonymous visitors from a protected route to /login', async () => {
    renderAt('/student');
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows the landing page for anonymous visitors at /', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { name: /your registration journey/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get started' })).toHaveAttribute('href', '/login');
  });

  it('renders the student dashboard for a student session', async () => {
    localStorage.setItem(TOKEN_KEY, 'student-token');
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/me': [STUDENT_APPLICATION],
    });

    renderAt('/student');

    expect(
      await screen.findByRole('heading', { name: /welcome back, Abebe Bikila/i }),
    ).toBeInTheDocument();
    expect(await screen.findByText('Software Engineering')).toBeInTheDocument();
    expect(screen.getByText('Abebe Bikila')).toBeInTheDocument();
  });

  it('renders the registrar queue for a registrar session', async () => {
    localStorage.setItem(TOKEN_KEY, 'registrar-token');
    stubApi({
      'GET /api/auth/me': REGISTRAR,
      'GET /api/applications': [OTHER_APPLICATION],
    });

    renderAt('/registrar');

    expect(await screen.findByRole('heading', { name: 'Registrar queue' })).toBeInTheDocument();
    expect(await screen.findByText('Sara Tesfaye')).toBeInTheDocument();
    expect(screen.getByText('Registrar Ruth')).toBeInTheDocument();
  });

  it('bounces a student away from the registrar area', async () => {
    localStorage.setItem(TOKEN_KEY, 'student-token');
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/me': [STUDENT_APPLICATION],
    });

    renderAt('/registrar');

    expect(
      await screen.findByRole('heading', { name: /welcome back, Abebe Bikila/i }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Registrar queue' })).not.toBeInTheDocument();
  });

  it('bounces a registrar away from the student area', async () => {
    localStorage.setItem(TOKEN_KEY, 'registrar-token');
    stubApi({
      'GET /api/auth/me': REGISTRAR,
      'GET /api/applications': [],
    });

    renderAt('/student');

    expect(await screen.findByRole('heading', { name: 'Registrar queue' })).toBeInTheDocument();
  });

  it('clears an invalid stored session and shows login', async () => {
    localStorage.setItem(TOKEN_KEY, 'expired-token');

    renderAt('/student');

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('shows the degradation banner and keeps running when auth is unavailable', async () => {
    localStorage.setItem(TOKEN_KEY, 'stale-token');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('bad gateway', { status: 502 })));

    renderAt('/registrar');

    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable/i);
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('renders a not-found page for unknown routes', async () => {
    renderAt('/nope');
    expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument();
  });
});

