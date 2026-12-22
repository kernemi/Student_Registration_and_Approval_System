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
import type { Application } from '../src/lib/applications.js';
import { stubApi } from './helpers/mockApi.js';

const REGISTRAR = { id: 'r1', name: 'Registrar Ruth', role: 'registrar' };

const SUBMITTED: Application = {
  id: 'a1',
  student_id: 's1',
  status: 'SUBMITTED',
  department: 'Software Engineering',
  semester: '2026-Fall',
  personal_data: { first_name: 'Abebe', last_name: 'Bikila' },
  submitted_at: '2026-12-12T10:00:00.000Z',
  updated_at: '2026-12-12T10:00:00.000Z',
  review_comment: null,
};

const UNDER_REVIEW: Application = {
  ...SUBMITTED,
  status: 'UNDER_REVIEW',
  updated_at: '2026-12-12T11:00:00.000Z',
};

const REJECTED: Application = {
  ...UNDER_REVIEW,
  status: 'REJECTED',
  updated_at: '2026-12-12T12:00:00.000Z',
  review_comment: 'Missing transcript',
};

const RETURNED: Application = {
  ...UNDER_REVIEW,
  status: 'RETURNED',
  updated_at: '2026-12-12T12:00:00.000Z',
  review_comment: 'Please add the ID card',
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
  localStorage.setItem(TOKEN_KEY, 'registrar-token');
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('registrar review workflow UI', () => {
  it('shows Start review on a SUBMITTED applicant detail and moves it to UNDER_REVIEW', async () => {
    const user = userEvent.setup();
    // Stateful stubs: the GET for the application reflects the latest state.
    let current: Application = SUBMITTED;
    const fetchMock = stubApi({
      'GET /api/auth/me': REGISTRAR,
      'GET /api/applications/a1': () => current,
      'GET /api/documents': [],
      'POST /api/applications/a1/start-review': () => {
        current = UNDER_REVIEW;
        return UNDER_REVIEW;
      },
    });

    renderAt('/registrar/applications/a1');

    expect(await screen.findByText('Start review')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Start review' }));

    expect((await screen.findAllByText('Under review')).length).toBeGreaterThan(0);
    expect(
      fetchMock.mock.calls.some(([input]) => String(input).includes('/start-review')),
    ).toBe(true);
  });

  it('opens the review modal from UNDER_REVIEW and records a reject with a comment', async () => {
    const user = userEvent.setup();
    let current: Application = UNDER_REVIEW;
    const fetchMock = stubApi({
      'GET /api/auth/me': REGISTRAR,
      'GET /api/applications/a1': () => current,
      'GET /api/documents': [],
      'POST /api/applications/a1/review': () => {
        current = REJECTED;
        return REJECTED;
      },
    });

    renderAt('/registrar/applications/a1');

    expect(await screen.findByRole('button', { name: 'Review' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Review' }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Reject' }));
    await user.type(screen.getByLabelText('Comment'), 'Missing transcript');
    await user.click(screen.getByRole('button', { name: 'Apply decision' }));

    expect((await screen.findAllByText('Rejected')).length).toBeGreaterThan(0);
    expect(screen.getAllByText('Missing transcript').length).toBeGreaterThan(0);

    const reviewCall = fetchMock.mock.calls.find(
      ([input, init]) =>
        String(input) === '/api/applications/a1/review' && init?.method === 'POST',
    );
    expect(reviewCall).toBeDefined();
    expect(JSON.parse(String(reviewCall?.[1]?.body))).toEqual({
      decision: 'reject',
      comment: 'Missing transcript',
    });
  });

  it('requires a comment for reject and return before calling the API', async () => {
    const user = userEvent.setup();
    stubApi({
      'GET /api/auth/me': REGISTRAR,
      'GET /api/applications/a1': UNDER_REVIEW,
      'GET /api/documents': [],
    });

    renderAt('/registrar/applications/a1');

    expect(await screen.findByRole('button', { name: 'Review' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Review' }));

    expect(await screen.findByRole('dialog')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Return' }));
    await user.click(screen.getByRole('button', { name: 'Apply decision' }));

    expect(
      await screen.findByText('A comment is required for reject and return decisions.'),
    ).toBeInTheDocument();
  });

  it('shows the registrar comment on the student edit page for a RETURNED application', async () => {
    stubApi({
      'GET /api/auth/me': { id: 's1', name: 'Abebe Bikila', role: 'student' },
      'GET /api/applications/a1': RETURNED,
      'GET /api/documents': [],
    });
    localStorage.setItem(TOKEN_KEY, 'student-token');

    renderAt('/student/applications/a1/edit');

    expect(await screen.findByText('Registrar comment')).toBeInTheDocument();
    expect(screen.getAllByText('Please add the ID card').length).toBeGreaterThan(0);
    expect(await screen.findByText('Status timeline')).toBeInTheDocument();
  });
});
