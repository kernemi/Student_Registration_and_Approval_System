import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { homePathForRole, useAuth, type Role } from '../state/AuthContext.js';
import { LoadingScreen } from './Loading.js';

/**
 * Route guard: unauthenticated users go to /login, and authenticated users
 * with the wrong role are bounced to their own home instead of seeing a
 * half-rendered page.
 */
export function RequireRole({ role, children }: { role: Role; children: ReactNode }) {
  const { status, user } = useAuth();

  if (status === 'loading') {
    return <LoadingScreen label="Restoring your session…" />;
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" replace />;
  }

  if (user.role !== role) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }

  return <>{children}</>;
}
