import { createHmac } from 'node:crypto';

export const BASE_URL =
  process.env.UNIFLOW_BASE_URL ?? `http://localhost:${process.env.GATEWAY_PORT || '8080'}`;
export const PASSWORD = 'password123';
export const STUDENT_EMAIL = 'student1@example.com';
export const REGISTRAR_EMAIL = 'registrar@example.com';
export const SIGNING_SECRET = process.env.PAYMENT_SIGNING_SECRET ?? 'dev-only-insecure-payment-secret';

export interface ApiResponse<T> {
  status: number;
  body: T;
}

export async function api<T>(
  path: string,
  options: {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
    token?: string;
    body?: unknown;
    form?: FormData;
    headers?: Record<string, string>;
  } = {},
): Promise<ApiResponse<T>> {
  const headers = new Headers(options.headers);
  if (options.token) headers.set('Authorization', `Bearer ${options.token}`);
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');

  const response = await fetch(`${BASE_URL}${path}`, {
    method: options.method ?? 'GET',
    headers,
    body: options.form ?? (options.body === undefined ? undefined : JSON.stringify(options.body)),
  });

  const text = await response.text();
  let body: T;
  try {
    body = (text ? JSON.parse(text) : {}) as T;
  } catch {
    body = text as T;
  }
  return { status: response.status, body };
}

export interface Session {
  token: string;
  user: { id: string; name: string; role: 'student' | 'registrar' };
}

export async function login(email: string): Promise<Session> {
  const result = await api<{ token: string; user: Session['user'] }>('/api/auth/login', {
    method: 'POST',
    body: { email, password: PASSWORD },
  });
  if (result.status !== 200) {
    throw new Error(`Login failed for ${email}: ${result.status} ${JSON.stringify(result.body)}`);
  }
  return result.body;
}

export interface Application {
  id: string;
  student_id: string;
  status: string;
  department: string;
  semester: string;
  personal_data: Record<string, string>;
  submitted_at: string | null;
  updated_at: string;
  review_comment: string | null;
}

export async function createSubmittedApplication(studentToken: string): Promise<Application> {
  const created = await api<Application>('/api/applications', {
    method: 'POST',
    token: studentToken,
    body: {
      department: 'Integration Testing',
      semester: '2026-Fall',
      personal_data: { first_name: 'Synthetic', last_name: 'Student' },
    },
  });
  if (created.status !== 201) {
    throw new Error(`Create failed: ${created.status} ${JSON.stringify(created.body)}`);
  }

  const submitted = await api<Application>(`/api/applications/${created.body.id}/submit`, {
    method: 'POST',
    token: studentToken,
  });
  if (submitted.status !== 200) {
    throw new Error(`Submit failed: ${submitted.status} ${JSON.stringify(submitted.body)}`);
  }
  return submitted.body;
}

export async function approveApplication(
  registrarToken: string,
  applicationId: string,
): Promise<Application> {
  const started = await api<Application>(`/api/applications/${applicationId}/start-review`, {
    method: 'POST',
    token: registrarToken,
  });
  if (started.status !== 200) {
    throw new Error(`Start review failed: ${started.status} ${JSON.stringify(started.body)}`);
  }

  const reviewed = await api<Application>(`/api/applications/${applicationId}/review`, {
    method: 'POST',
    token: registrarToken,
    body: { decision: 'approve', comment: 'Synthetic integration approval' },
  });
  if (reviewed.status !== 200) {
    throw new Error(`Approve failed: ${reviewed.status} ${JSON.stringify(reviewed.body)}`);
  }
  return reviewed.body;
}

export async function poll<T>(
  load: () => Promise<T>,
  ready: (value: T) => boolean,
  timeoutMs = 15_000,
): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  let last: T | undefined;
  while (Date.now() < deadline) {
    last = await load();
    if (ready(last)) return last;
    await new Promise((resolve) => setTimeout(resolve, 250));
  }
  throw new Error(`Timed out waiting for condition; last value: ${JSON.stringify(last)}`);
}

export function signReference(reference: string, amount: number): string {
  return createHmac('sha256', SIGNING_SECRET)
    .update(`${reference}|${amount.toFixed(2)}`)
    .digest('hex');
}

