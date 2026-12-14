import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Button } from '@p7/design-system';
import { homePathForRole, useAuth } from '../state/AuthContext.js';
import { NotificationsBell } from './NotificationsBell.js';

const navLinkClasses = ({ isActive }: { isActive: boolean }) =>
  [
    'rounded-md px-2.5 py-1.5 text-sm font-semibold transition-colors',
    isActive ? 'bg-indigo-50 text-blue-700' : 'text-slate-500 hover:text-slate-700',
  ].join(' ');

export function AppShell() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [signingOut, setSigningOut] = useState(false);

  const onSignOut = async () => {
    setSigningOut(true);
    try {
      await logout();
    } finally {
      setSigningOut(false);
      navigate('/login', { replace: true });
    }
  };

  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex flex-wrap items-center gap-4 border-b border-slate-200 bg-white px-6 py-3">
        <div className="text-base font-extrabold">
          <Link to="/" className="text-blue-700 no-underline">
            P7 Registration
          </Link>
        </div>

        {user && (
          <nav className="flex items-center gap-1" aria-label="Primary">
            <NavLink to={homePathForRole(user.role)} end className={navLinkClasses}>
              {user.role === 'registrar' ? 'Queue' : 'Dashboard'}
            </NavLink>
            {user.role === 'student' && (
              <NavLink to="/student/fees" className={navLinkClasses}>
                Fees
              </NavLink>
            )}
            {user.role === 'registrar' && (
              <NavLink to="/registrar/reports" className={navLinkClasses}>
                Reports
              </NavLink>
            )}
          </nav>
        )}

        {user && (
          <div className="ml-auto flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
            <NotificationsBell />
            <span className="flex flex-col text-sm font-semibold leading-tight text-slate-800">
              {user.name}
              <span className="text-xs uppercase tracking-wide text-slate-500">
                {user.role}
              </span>
            </span>
            <Button variant="secondary" onClick={onSignOut} loading={signingOut}>
              Sign out
            </Button>
          </div>
        )}
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-7">
        <Outlet />
      </main>

      <footer className="py-4 text-center text-xs text-slate-500">
        SWEG5107 · Student Registration and Approval System
      </footer>
    </div>
  );
}
