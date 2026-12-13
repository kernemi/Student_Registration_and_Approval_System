import { Navigate } from 'react-router-dom';
import { homePathForRole, useAuth } from '../state/AuthContext.js';
import { LoadingScreen } from './Loading.js';

/** `/` sends signed-in users to their role home and everyone else to /login. */
export function IndexRedirect() {
  const { status, user } = useAuth();

  if (status === 'loading') {
    return <LoadingScreen label="Restoring your session…" />;
  }

  const target = status === 'authenticated' && user ? homePathForRole(user.role) : '/login';
  return <Navigate to={target} replace />;
}
