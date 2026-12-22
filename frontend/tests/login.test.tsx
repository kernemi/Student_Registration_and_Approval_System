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
const REGISTRAR = { id: 'r1', name: 'Registrar Ruth', role: 'registrar' };

function renderLogin() {
  return render(
    <ServiceStatusProvider>
      <AuthProvider>
        <MemoryRouter
          initialEntries={['/login']}
          future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
        >
          <AppRoutes />
        </MemoryRouter>
      </AuthProvider>
    </ServiceStatusProvider>,
  );
}

async function submitCredentials(email: string, password: string) {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
  await user.click(screen.getByRole('button', { name: 'Sign in' }));
}

beforeEach(() => {
  localStorage.clear();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('login screen', () => {
  it('signs a student in, stores the token, and routes to the student dashboard', async () => {
    const fetchMock = stubApi({
      'POST /api/auth/login': { token: 'student-token', user: STUDENT },
      'GET /api/applications/me': [],
    });

    renderLogin();
    await screen.findByRole('heading', { name: 'Sign in' });
    await submitCredentials('student1@example.com', 'password123');

    expect(
      await screen.findByRole('heading', { name: /welcome back, Abebe Bikila/i }),
    ).toBeInTheDocument();
    expect(localStorage.getItem(TOKEN_KEY)).toBe('student-token');

    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/auth/login');
    expect(init.method).toBe('POST');
    expect(JSON.parse(String(init.body))).toEqual({
      email: 'student1@example.com',
      password: 'password123',
    });
  });

  it('routes a registrar to the registrar queue', async () => {
    stubApi({
      'POST /api/auth/login': { token: 'registrar-token', user: REGISTRAR },
      'GET /api/applications': [],
    });

    renderLogin();
    await screen.findByRole('heading', { name: 'Sign in' });
    await submitCredentials('registrar@example.com', 'password123');

    expect(await screen.findByRole('heading', { name: 'Registrar queue' })).toBeInTheDocument();
  });

  it('shows an inline error for wrong credentials and keeps the user signed out', async () => {
    stubApi({
      'POST /api/auth/login': jsonResponse(
        { error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' } },
        401,
      ),
    });

    renderLogin();
    await screen.findByRole('heading', { name: 'Sign in' });
    await submitCredentials('student1@example.com', 'wrong');

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(localStorage.getItem(TOKEN_KEY)).toBeNull();
    expect(screen.getByRole('heading', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('shows a rate-limit message on 429', async () => {
    stubApi({
      'POST /api/auth/login': jsonResponse(
        { error: { code: 'RATE_LIMITED', message: 'Too many requests' } },
        429,
      ),
    });

    renderLogin();
    await screen.findByRole('heading', { name: 'Sign in' });
    await submitCredentials('student1@example.com', 'wrong');

    expect(await screen.findByRole('alert')).toHaveTextContent(/too many attempts/i);
  });

  it('validates empty fields without calling the API', async () => {
    const fetchMock = stubApi({});

    renderLogin();
    await screen.findByRole('heading', { name: 'Sign in' });
    await userEvent.setup().click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Enter your email and password.');
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
