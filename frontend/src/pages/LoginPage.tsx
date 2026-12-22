import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { Button, Input } from '../design-system/index.js';
import { homePathForRole, useAuth } from '../state/AuthContext.js';
import { ApiError } from '../lib/api.js';

function BrandMark({ className = 'h-11 w-11', iconClassName = 'h-5 w-5' }: { className?: string; iconClassName?: string }) {
  return (
    <span className={`inline-flex items-center justify-center rounded-xl ${className}`} aria-hidden="true">
      <svg viewBox="0 0 24 24" className={iconClassName} fill="none" stroke="currentColor" strokeWidth="1.8">
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 7c4-4 8-4 12 0s8 4 4 10" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M4 17c4-4 8-4 12 0" opacity="0.75" />
        <path strokeLinecap="round" strokeLinejoin="round" d="M7 7h3v3M17 17h-3v-3" />
      </svg>
    </span>
  );
}

export function LoginPage() {
  const { status, user, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  if (status === 'authenticated' && user) {
    return <Navigate to={homePathForRole(user.role)} replace />;
  }

  const onSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (!email.trim() || !password) {
      setError('Enter your email and password.');
      return;
    }

    setSubmitting(true);
    try {
      const signedIn = await login(email.trim(), password);
      navigate(homePathForRole(signedIn.role), { replace: true });
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 429) {
        setError('Too many attempts. Please wait a few minutes and try again.');
      } else if (cause instanceof ApiError) {
        setError(cause.message);
      } else {
        setError('Unable to sign in right now. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F0FDFA] px-4 py-8">
      <div className="mx-auto flex min-h-[calc(100vh-4rem)] w-full max-w-6xl items-center justify-center">
        <div className="grid w-full overflow-hidden rounded-[2rem] border border-teal-100 bg-white shadow-[0_20px_60px_rgba(19,78,74,0.10)] lg:grid-cols-2">
          <div className="relative hidden bg-[#134E4A] p-10 text-white lg:flex lg:flex-col lg:justify-between">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_top_right,_rgba(13,148,136,0.45),_transparent_45%),radial-gradient(circle_at_bottom_left,_rgba(255,255,255,0.12),_transparent_35%)]" />
            <div className="relative">
              <Link to="/" className="inline-flex items-center gap-3 no-underline">
                <BrandMark className="h-11 w-11 bg-white/10 text-white ring-1 ring-white/20" />
                <span className="text-sm font-semibold tracking-tight text-white">UniFlow</span>
              </Link>
              <p className="mt-16 text-sm font-semibold uppercase tracking-[0.18em] text-teal-200">Welcome back</p>
              <h1 className="mt-4 max-w-md text-4xl font-bold leading-tight tracking-tight">
                Manage your registration with confidence.
              </h1>
              <p className="mt-4 max-w-md text-sm leading-7 text-teal-50/85">
                Access your applications, documents, review updates, and payment status from one secure portal.
              </p>
            </div>
            <div className="relative space-y-3 text-sm text-teal-50/90">
              <div className="flex items-center gap-3">
                <span className="h-1.5 w-1.5 rounded-full bg-[#5EEAD4]" />
                Clear application tracking
              </div>
              <div className="flex items-center gap-3">
                <span className="h-1.5 w-1.5 rounded-full bg-[#5EEAD4]" />
                Secure document handling
              </div>
              <div className="flex items-center gap-3">
                <span className="h-1.5 w-1.5 rounded-full bg-[#5EEAD4]" />
                Simple payment and notifications
              </div>
            </div>
          </div>

          <div className="flex items-center justify-center p-6 sm:p-10">
            <div className="w-full max-w-md">
              <div className="mb-8 lg:hidden">
                <Link to="/" className="inline-flex items-center gap-3 no-underline">
                  <BrandMark className="h-10 w-10 bg-[#134E4A] text-white" />
                  <span className="text-sm font-semibold text-[#134E4A]">UniFlow</span>
                </Link>
              </div>

              <div className="mb-8">
                <p className="text-sm font-semibold uppercase tracking-[0.18em] text-[#0D9488]">Welcome back</p>
                <h2 className="mt-3 text-3xl font-bold tracking-tight text-[#1F2937]">Sign in</h2>
                <p className="mt-2 text-sm leading-6 text-slate-500">
                  Use your account credentials to continue.
                </p>
              </div>

              <form className="flex flex-col gap-5" onSubmit={onSubmit} noValidate>
                <Input
                  label="Email"
                  name="email"
                  type="email"
                  autoComplete="username"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                />
                <Input
                  label="Password"
                  name="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="Enter your password"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  rightElement={
                    <button
                      type="button"
                      onClick={() => setShowPassword((current) => !current)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="rounded p-1 text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus:outline-none focus:ring-2 focus:ring-teal-100"
                    >
                      {showPassword ? (
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M3 3l18 18" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M10.58 10.58a2 2 0 102.83 2.83" />
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9.88 5.09A9.77 9.77 0 0112 5c5 0 9 4 10 7a11.77 11.77 0 01-3.16 4.53M6.1 6.1A11.83 11.83 0 002 12c1 3 5 7 10 7a9.74 9.74 0 005.12-1.45" />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                          <path strokeLinecap="round" strokeLinejoin="round" d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" />
                          <circle cx="12" cy="12" r="3" />
                        </svg>
                      )}
                    </button>
                  }
                />

                {error && (
                  <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">
                    {error}
                  </div>
                )}

                <Button type="submit" loading={submitting} className="w-full">
                  Sign in
                </Button>
              </form>

              <p className="mt-6 text-center text-sm text-slate-500">
                <Link to="/" className="font-semibold text-[#134E4A] underline-offset-4 hover:underline">
                  Back to home
                </Link>
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

