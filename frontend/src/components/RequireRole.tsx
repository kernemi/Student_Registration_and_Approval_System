import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { getStoredToken } from '../lib/api.js';
import { homePathForRole, useAuth, type Role } from '../state/AuthContext.js';
import { LoadingScreen } from './Loading.js';

export function RequireRole({
  role,
  roles,
  children,
}: {
  role?: Role;
  roles?: Role[];
  children: ReactNode;
}) {
  const { status, user } = useAuth();

  if (!getStoredToken()) {
    return <Navigate to="/login" replace />;
  }

  if (status === 'loading') {
    return <LoadingScreen label="Restoring your session…" />;
  }

  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" replace />;
  }

  const allowed = roles ?? (role ? [role] : []);
  if (allowed.length > 0 && !allowed.includes(user.role)) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }

  return <>{children}</>;
}
