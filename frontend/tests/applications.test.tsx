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

const DRAFT = {
  id: 'a1',
  student_id: STUDENT.id,
  status: 'DRAFT',
  department: 'Software Engineering',
  semester: '2026-Fall',
  personal_data: {
    first_name: 'Abebe',
    last_name: 'Bikila',
    phone: '+251900000001',
    address: 'Addis Ababa',
  },
  submitted_at: null,
  updated_at: '2026-12-12T09:00:00.000Z',
  review_comment: null,
};

const SUBMITTED = {
  ...DRAFT,
  status: 'SUBMITTED',
  submitted_at: '2026-12-12T10:00:00.000Z',
  updated_at: '2026-12-12T10:00:00.000Z',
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

describe('application form and student dashboard', () => {
  it('lists own applications and submits a draft from the dashboard', async () => {
    const user = userEvent.setup();
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/me': [DRAFT],
      'POST /api/applications/a1/submit': SUBMITTED,
    });

    renderAt('/student');

    expect(await screen.findByText('Software Engineering')).toBeInTheDocument();
    expect(screen.getByText('Draft')).toBeInTheDocument();

    await user.click(
      screen.getByRole('button', { name: 'Submit Software Engineering application' }),
    );

    expect(await screen.findByText(/was submitted for review/i)).toBeInTheDocument();
    expect(screen.getByText('Submitted')).toBeInTheDocument();
  });

  it('creates a draft application and returns to the dashboard', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/me': [],
      'POST /api/applications': DRAFT,
    });

    renderAt('/student/applications/new');

    expect(await screen.findByRole('heading', { name: 'New application' })).toBeInTheDocument();
    await user.type(screen.getByLabelText('First name'), 'Abebe');
    await user.type(screen.getByLabelText('Last name'), 'Bikila');
    await user.type(screen.getByLabelText('Phone'), '+251900000001');
    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    expect(await screen.findByText('Application saved as draft.')).toBeInTheDocument();
    expect(
      await screen.findByRole('heading', { name: /welcome back, Abebe Bikila/i }),
    ).toBeInTheDocument();

    const createCall = fetchMock.mock.calls.find(
      ([input, init]) => String(input) === '/api/applications' && init?.method === 'POST',
    );
    expect(createCall).toBeDefined();
    expect(JSON.parse(String(createCall?.[1]?.body))).toEqual({
      department: 'Software Engineering',
      semester: '2026-Fall',
      personal_data: {
        first_name: 'Abebe',
        last_name: 'Bikila',
        phone: '+251900000001',
      },
    });
  });

  it('shows the server 400 when trying to edit a submitted application', async () => {
    const user = userEvent.setup();
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/a1': SUBMITTED,
      'GET /api/documents': [],
      'PUT /api/applications/a1': jsonResponse(
        {
          error: {
            code: 'ILLEGAL_TRANSITION',
            message: 'An application in SUBMITTED status can no longer be edited',
          },
        },
        400,
      ),
    });

    renderAt('/student/applications/a1/edit');

    expect(await screen.findByRole('heading', { name: 'Edit application' })).toBeInTheDocument();
    expect(await screen.findByRole('status')).toHaveTextContent(/can no longer be edited/i);

    await user.click(screen.getByRole('button', { name: 'Save draft' }));

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'An application in SUBMITTED status can no longer be edited',
    );
  });

  it('loads the registrar queue filtered to submitted applications', async () => {
    localStorage.setItem(TOKEN_KEY, 'registrar-token');
    const fetchMock = stubApi({
      'GET /api/auth/me': REGISTRAR,
      'GET /api/applications': [SUBMITTED],
    });

    renderAt('/registrar');

    expect(await screen.findByText('Abebe Bikila')).toBeInTheDocument();
    await waitFor(() =>
      expect(
        fetchMock.mock.calls.some(([input]) =>
          String(input).includes('/api/applications?status=SUBMITTED'),
        ),
      ).toBe(true),
    );
  });
});
