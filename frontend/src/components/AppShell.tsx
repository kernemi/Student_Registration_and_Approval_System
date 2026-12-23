import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { Button } from '../design-system/index.js';
import { homePathForRole, useAuth } from '../state/AuthContext.js';
import { NotificationsBell } from './NotificationsBell.js';

const navLinkClasses = ({ isActive }: { isActive: boolean }) =>
  [
    'whitespace-nowrap rounded-lg px-3 py-2 text-sm font-semibold transition-colors',
    isActive ? 'bg-teal-50 text-[#134E4A]' : 'text-slate-500 hover:bg-[#F0FDFA] hover:text-[#1F2937]',
  ].join(' ');

function BrandMark({ className = 'h-9 w-9' }: { className?: string }) {
  return (
    <span
      className={`inline-flex items-center justify-center rounded-xl bg-[#134E4A] text-white shadow-sm ${className}`}
      aria-hidden="true"
    >
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7c4-4 8-4 12 0s8 4 4 10" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 17c4-4 8-4 12 0" opacity="0.75" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h3v3M17 17h-3v-3" />
      </svg>
    </span>
  );
}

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
      if (typeof window !== 'undefined' && import.meta.env.MODE !== 'test') {
        window.location.replace('/login');
      } else {
        navigate('/login', { replace: true });
      }
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F0FDFA]">
      <header className="sticky top-0 z-30 border-b border-teal-100/80 bg-white/90 backdrop-blur">
        <div className="mx-auto flex w-full max-w-6xl flex-wrap items-center gap-3 px-4 py-3 sm:gap-4 sm:px-6">
          <Link to="/" className="flex items-center gap-3 no-underline">
            <BrandMark />
            <div className="leading-tight">
              <p className="m-0 text-sm font-bold tracking-tight text-[#134E4A]">UniFlow</p>
              <p className="m-0 hidden text-[11px] text-slate-500 sm:block">Student registration portal</p>
            </div>
          </Link>

          {user && (
            <nav className="flex flex-wrap items-center gap-1" aria-label="Primary">
              <NavLink to={homePathForRole(user.role)} end className={navLinkClasses}>
                {user.role === 'admin'
                  ? 'Admin'
                  : user.role === 'it'
                    ? 'IT Console'
                    : user.role === 'registrar'
                      ? 'Queue'
                      : 'Dashboard'}
              </NavLink>
              {user.role === 'student' && (
                <>
                  <NavLink to="/student/fees" className={navLinkClasses}>
                    Fees
                  </NavLink>
                  <NavLink to="/student/help" className={navLinkClasses}>
                    Help
                  </NavLink>
                </>
              )}
              {(user.role === 'registrar' || user.role === 'admin') && (
                <NavLink to="/registrar/reports" className={navLinkClasses}>
                  Reports
                </NavLink>
              )}
            </nav>
          )}

          {user && (
            <div className="ml-auto flex w-full items-center justify-between gap-3 sm:w-auto sm:justify-end">
              <NotificationsBell />
              <div className="hidden flex-col text-right sm:flex">
                <span className="text-sm font-semibold leading-tight text-[#1F2937]">{user.name}</span>
                <span className="text-[11px] font-medium uppercase tracking-[0.14em] text-[#0D9488]">
                  {user.role}
                </span>
              </div>
              <Button variant="secondary" onClick={onSignOut} loading={signingOut}>
                Sign out
              </Button>
            </div>
          )}
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 sm:py-8">
        <Outlet />
      </main>

      <footer className="border-t border-teal-100/80 bg-white/60 px-4 py-5 sm:px-6">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-1 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p className="m-0">UniFlow · Student Registration &amp; Approval System</p>
          <p className="m-0">Need help? Contact your registrar office.</p>
        </div>
      </footer>
    </div>
  );
}

