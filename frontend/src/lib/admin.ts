import { api } from './api.js';
import type { Role } from '../state/AuthContext.js';
import type { Application } from './applications.js';

export interface AdminUser {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
}

export interface CreateAdminUserInput {
  name: string;
  email: string;
  password: string;
  role: Role;
}

export interface ServiceHealthStatus {
  name: string;
  url: string;
  status: 'up' | 'down' | 'unconfigured';
  latencyMs?: number;
}

export interface SystemHealthResponse {
  checkedAt: string;
  users: {
    total: number;
    active: number;
    students: number;
    registrars: number;
    admins: number;
    it: number;
  };
  services: ServiceHealthStatus[];
}

export interface AuditLogEntry {
  id: string;
  actor_id: string | null;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
}

export interface SystemSettings {
  registration_fee_amount: number;
  active_semester: string;
  departments: string[];
  updated_at: string;
}

export interface FeeOverviewRow {
  id: string;
  student_id: string;
  application_id: string;
  amount: number;
  description: string;
  status: 'pending' | 'paid';
  latest_reference: string | null;
  latest_provider: string | null;
  latest_payment_status: string | null;
  paid_at: string | null;
}

export interface PaymentsOverviewResponse {
  fees: FeeOverviewRow[];
  summary: {
    total_fees: number;
    paid_count: number;
    pending_count: number;
    total_collected: number;
    total_pending: number;
  };
}

export function listUsers(): Promise<AdminUser[]> {
  return api.get<AdminUser[]>('/api/auth/admin/users');
}

export function listUsersForIt(): Promise<AdminUser[]> {
  return api.get<AdminUser[]>('/api/auth/it/users');
}

export function createUser(input: CreateAdminUserInput): Promise<AdminUser> {
  return api.post<AdminUser>('/api/auth/admin/users', input);
}

export function updateUserRole(id: string, role: Role): Promise<AdminUser> {
  return api.patch<AdminUser>(`/api/auth/admin/users/${encodeURIComponent(id)}/role`, { role });
}

export function updateUserStatus(id: string, active: boolean): Promise<AdminUser> {
  return api.patch<AdminUser>(`/api/auth/admin/users/${encodeURIComponent(id)}/status`, { active });
}

export function resetUserPassword(id: string, password: string): Promise<AdminUser> {
  return api.patch<AdminUser>(`/api/auth/it/users/${encodeURIComponent(id)}/password`, { password });
}

export function getSystemHealth(): Promise<SystemHealthResponse> {
  return api.get<SystemHealthResponse>('/api/auth/it/health');
}

export function listAuditLogs(limit = 100): Promise<AuditLogEntry[]> {
  return api.get<AuditLogEntry[]>(`/api/auth/admin/audit-logs?limit=${limit}`);
}

export function recordAudit(input: {
  action: string;
  targetType: string;
  targetId?: string;
  details?: Record<string, unknown>;
}): Promise<{ ok: boolean }> {
  return api.post<{ ok: boolean }>('/api/auth/audit', input);
}

export function getSystemSettings(): Promise<SystemSettings> {
  return api.get<SystemSettings>('/api/applications/settings');
}

export function updateSystemSettings(input: {
  registration_fee_amount: number;
  active_semester: string;
  departments: string[];
}): Promise<SystemSettings> {
  return api.put<SystemSettings>('/api/applications/admin/settings', input);
}

export function listAllApplications(): Promise<Application[]> {
  return api.get<Application[]>('/api/applications');
}

export function getPaymentsOverview(): Promise<PaymentsOverviewResponse> {
  return api.get<PaymentsOverviewResponse>('/api/payments/admin/overview');
}

export function adminVerifyPayment(reference: string): Promise<{ ok: boolean; reference: string }> {
  return api.post<{ ok: boolean; reference: string }>('/api/payments/admin/verify', { reference });
}

export function broadcastAnnouncement(input: {
  userIds: string[];
  message: string;
}): Promise<{ sent: number }> {
  return api.post<{ sent: number }>('/api/notifications/admin/broadcast', input);
}
