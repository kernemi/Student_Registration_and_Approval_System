import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { getStoredToken } from '../lib/api.js';
import { useAuth } from '../state/AuthContext.js';
import { LoadingScreen } from './Loading.js';

export function RequireAuth({ children }: { children: ReactNode }) {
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
  return <>{children}</>;
}
