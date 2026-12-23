import { api } from './api.js';
import type { Role } from '../state/AuthContext.js';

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

export function listUsers(): Promise<AdminUser[]> {
  return api.get<AdminUser[]>('/api/auth/admin/users');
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
