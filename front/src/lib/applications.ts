// Application API types and calls. Field names mirror
// contracts/openapi/openapi.yaml (snake_case) so the portal adds no translation
// layer between the contract and the UI.
import { api } from './api.js';

export type ApplicationStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'REJECTED'
  | 'RETURNED'
  | 'APPROVED'
  | 'AWAITING_PAYMENT'
  | 'REGISTERED';

export interface PersonalData {
  first_name?: string;
  last_name?: string;
  phone?: string;
  address?: string;
  [key: string]: unknown;
}

export interface Application {
  id: string;
  student_id: string;
  status: ApplicationStatus;
  department: string;
  semester: string;
  personal_data: PersonalData;
  submitted_at: string | null;
  updated_at: string;
  review_comment: string | null;
}

export interface ApplicationInput {
  department: string;
  semester: string;
  personal_data: PersonalData;
}

export function applicantName(application: Application): string {
  const first = application.personal_data.first_name?.trim();
  const last = application.personal_data.last_name?.trim();
  const name = [first, last].filter(Boolean).join(' ');
  return name || 'Unnamed applicant';
}

export function formatTimestamp(value: string | null): string {
  if (!value) return '—';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '—';
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(date);
}

export function isEditable(status: ApplicationStatus): boolean {
  return status === 'DRAFT' || status === 'RETURNED';
}

export function listMyApplications(): Promise<Application[]> {
  return api.get<Application[]>('/api/applications/me');
}

export function listApplications(filters: { status?: ApplicationStatus } = {}): Promise<
  Application[]
> {
  const query = new URLSearchParams();
  if (filters.status) query.set('status', filters.status);
  const suffix = query.size > 0 ? `?${query.toString()}` : '';
  return api.get<Application[]>(`/api/applications${suffix}`);
}

export function getApplication(id: string): Promise<Application> {
  return api.get<Application>(`/api/applications/${encodeURIComponent(id)}`);
}

export function createApplication(input: ApplicationInput): Promise<Application> {
  return api.post<Application>('/api/applications', input);
}

export function updateApplication(
  id: string,
  input: Partial<ApplicationInput>,
): Promise<Application> {
  return api.put<Application>(`/api/applications/${encodeURIComponent(id)}`, input);
}

export function submitApplication(id: string): Promise<Application> {
  return api.post<Application>(`/api/applications/${encodeURIComponent(id)}/submit`);
}

export type ReviewDecision = 'approve' | 'reject' | 'return';

export function startReviewApplication(id: string): Promise<Application> {
  return api.post<Application>(`/api/applications/${encodeURIComponent(id)}/start-review`);
}

export function reviewApplication(
  id: string,
  decision: ReviewDecision,
  comment?: string,
): Promise<Application> {
  return api.post<Application>(`/api/applications/${encodeURIComponent(id)}/review`, {
    decision,
    comment,
  });
}
