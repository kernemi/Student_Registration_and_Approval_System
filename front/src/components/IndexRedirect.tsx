import { Navigate } from 'react-router-dom';
import { homePathForRole, useAuth } from '../state/AuthContext.js';
import { LoadingScreen } from './Loading.js';
import { LandingPage } from '../pages/LandingPage.js';

export function IndexRedirect() {
  const { status, user } = useAuth();

  if (status === 'loading') {
    return <LoadingScreen label="Loading..." />;
  }

  if (status === 'authenticated' && user) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }

  return <LandingPage />;
}
