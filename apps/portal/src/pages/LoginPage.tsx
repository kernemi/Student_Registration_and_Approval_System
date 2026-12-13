import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { Button, Card, Input } from '@p7/design-system';
import { homePathForRole, useAuth } from '../state/AuthContext.js';
import { ApiError } from '../lib/api.js';
import { CenteredPage } from '../components/Loading.js';

export function LoginPage() {
  const { status, user, login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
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
    <CenteredPage>
      <div className="w-full max-w-md">
        <Card title="Sign in" subtitle="Student Registration and Approval System">
          <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
            <Input
              label="Email"
              name="email"
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              required
            />
            <Input
              label="Password"
              name="password"
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
            />

            {error && (
              <p className="text-sm font-semibold text-red-700" role="alert">
                {error}
              </p>
            )}

            <Button type="submit" loading={submitting}>
              Sign in
            </Button>
          </form>

          <p className="mt-4 text-xs text-slate-500">
            Demo accounts — student1@example.com or registrar@example.com, password{' '}
            <code className="rounded bg-slate-100 px-1 py-0.5">password123</code>
          </p>
        </Card>
      </div>
    </CenteredPage>
  );
}
