import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useAuth } from '../state/AuthContext.js';
import { LoadingScreen } from './Loading.js';

/** Route guard for pages both roles may see (e.g. notifications). */
export function RequireAuth({ children }: { children: ReactNode }) {
  const { status, user } = useAuth();

  if (status === 'loading') {
    return <LoadingScreen label="Restoring your session…" />;
  }
  if (status !== 'authenticated' || !user) {
    return <Navigate to="/login" replace />;
  }
  return <>{children}</>;
}
