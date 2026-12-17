// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { AppRoutes } from '../src/App.js';
import { AuthProvider } from '../src/state/AuthContext.js';
import { ServiceStatusProvider } from '../src/state/ServiceStatus.js';
import { setStoredToken } from '../src/lib/api.js';
import { stubApi } from './helpers/mockApi.js';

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

const DOCUMENT = {
  id: 'd1',
  application_id: 'a1',
  doc_type: 'transcript',
  type: 'pdf',
  size_bytes: 2048,
  uploaded_at: '2026-12-12T10:05:00.000Z',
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
  setStoredToken('student-token');
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.unstubAllGlobals();
});

describe('application document checklist', () => {
  it('lists attached documents on the application form', async () => {
    stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/a1': DRAFT,
      'GET /api/documents': [DOCUMENT],
    });

    renderAt('/student/applications/a1/edit');

    expect(await screen.findByText('Supporting documents')).toBeInTheDocument();
    expect(await screen.findByRole('cell', { name: 'Transcript' })).toBeInTheDocument();
    expect(screen.getByText('2.0 KB')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Download Transcript' }),
    ).toBeInTheDocument();
  });

  it('uploads a PDF as multipart form data and refreshes the list', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/a1': DRAFT,
      'GET /api/documents': [],
      'POST /api/documents': DOCUMENT,
    });

    renderAt('/student/applications/a1/edit');

    const file = new File([new Uint8Array([0x25, 0x50, 0x44, 0x46, 0x2d])], 'transcript.pdf', {
      type: 'application/pdf',
    });
    await user.upload(await screen.findByLabelText('Choose file'), file);
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    expect(await screen.findByText('Transcript uploaded.')).toBeInTheDocument();
    const table = await screen.findByRole('table');
    expect(within(table).getByRole('cell', { name: 'Transcript' })).toBeInTheDocument();

    const uploadCall = fetchMock.mock.calls.find(
      ([input, init]) => String(input) === '/api/documents' && init?.method === 'POST',
    );
    expect(uploadCall).toBeDefined();
    const body = uploadCall?.[1]?.body;
    expect(body).toBeInstanceOf(FormData);
    expect((body as FormData).get('applicationId')).toBe('a1');
    expect((body as FormData).get('docType')).toBe('transcript');
    expect(((body as FormData).get('file') as File).name).toBe('transcript.pdf');
  });

  it('rejects an .exe inline without calling the API', async () => {
    const user = userEvent.setup({ applyAccept: false });
    const fetchMock = stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/a1': DRAFT,
      'GET /api/documents': [],
    });

    renderAt('/student/applications/a1/edit');

    const file = new File([new Uint8Array([0x4d, 0x5a])], 'malware.exe', {
      type: 'application/x-msdownload',
    });
    await user.upload(await screen.findByLabelText('Choose file'), file);
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    expect(await screen.findByText('Only PDF, JPG or PNG files are accepted.')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) => String(input) === '/api/documents' && init?.method === 'POST',
      ),
    ).toBe(false);
  });

  it('rejects a file over 5 MB inline without calling the API', async () => {
    const user = userEvent.setup();
    const fetchMock = stubApi({
      'GET /api/auth/me': STUDENT,
      'GET /api/applications/a1': DRAFT,
      'GET /api/documents': [],
    });

    renderAt('/student/applications/a1/edit');

    const oversized = new File(
      [new Uint8Array(5 * 1024 * 1024 + 1)],
      'huge.pdf',
      { type: 'application/pdf' },
    );
    await user.upload(await screen.findByLabelText('Choose file'), oversized);
    await user.click(screen.getByRole('button', { name: 'Upload' }));

    expect(await screen.findByText('The file exceeds the 5 MB limit.')).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(
        ([input, init]) => String(input) === '/api/documents' && init?.method === 'POST',
      ),
    ).toBe(false);
  });
});

describe('registrar applicant detail', () => {
  it('shows the applicant data and document download links', async () => {
    localStorage.setItem('uniflow.token', 'registrar-token');
    stubApi({
      'GET /api/auth/me': REGISTRAR,
      'GET /api/applications/a1': SUBMITTED,
      'GET /api/documents': [DOCUMENT],
    });

    renderAt('/registrar/applications/a1');

    expect(await screen.findByText('Applicant: Abebe Bikila')).toBeInTheDocument();
    expect(screen.getByText('+251900000001')).toBeInTheDocument();
    expect(screen.getByText('Submitted', { selector: '[data-status]' })).toBeInTheDocument();
    expect(
      await screen.findByRole('button', { name: 'Download Transcript' }),
    ).toBeInTheDocument();
    // Registrars download but never upload or delete (Req 3.4).
    expect(screen.queryByRole('button', { name: 'Upload' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete Transcript' })).not.toBeInTheDocument();
  });

  it('opens the detail page from the queue', async () => {
    const user = userEvent.setup();
    localStorage.setItem('uniflow.token', 'registrar-token');
    stubApi({
      'GET /api/auth/me': REGISTRAR,
      'GET /api/applications': [SUBMITTED],
      'GET /api/applications/a1': SUBMITTED,
      'GET /api/documents': [DOCUMENT],
    });

    renderAt('/registrar');

    await user.click(await screen.findByRole('link', { name: 'Open Abebe Bikila application' }));

    expect(await screen.findByText('Applicant: Abebe Bikila')).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Download Transcript' })).toBeInTheDocument(),
    );
  });
});

