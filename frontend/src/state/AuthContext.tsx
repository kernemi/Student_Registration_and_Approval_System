import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  TOKEN_KEY,
  apiRequest,
  clearStoredToken,
  getStoredToken,
  setStoredToken,
  setUnauthorizedHandler,
} from '../lib/api.js';

export type Role = 'student' | 'registrar' | 'admin' | 'it';

export interface AuthUser {
  id: string;
  name: string;
  role: Role;
}

export type AuthStatus = 'loading' | 'authenticated' | 'anonymous';

interface LoginResponse {
  token: string;
  user: AuthUser;
}

interface AuthContextValue {
  user: AuthUser | null;
  status: AuthStatus;
  login(email: string, password: string): Promise<AuthUser>;
  logout(): Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export function homePathForRole(role: Role): string {
  if (role === 'admin') return '/admin';
  if (role === 'it') return '/it';
  return role === 'registrar' ? '/registrar' : '/student';
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [status, setStatus] = useState<AuthStatus>(() =>
    getStoredToken() ? 'loading' : 'anonymous',
  );

  useEffect(() => {
    const token = getStoredToken();
    if (!token) {
      setStatus('anonymous');
      return;
    }

    let cancelled = false;
    apiRequest<AuthUser>('/api/auth/me')
      .then((current) => {
        if (cancelled) return;
        setUser(current);
        setStatus('authenticated');
      })
      .catch(() => {
        if (cancelled) return;
        clearStoredToken();
        setUser(null);
        setStatus('anonymous');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(
    () =>
      setUnauthorizedHandler(() => {
        clearStoredToken();
        setUser(null);
        setStatus('anonymous');
      }),
    [],
  );

  useEffect(() => {
    const clearIfLoggedOut = () => {
      if (!getStoredToken()) {
        setUser(null);
        setStatus('anonymous');
        if (window.location.pathname !== '/login' && window.location.pathname !== '/') {
          window.location.replace('/login');
        }
      }
    };

    const onPageShow = (event: PageTransitionEvent) => {
      if (event.persisted) clearIfLoggedOut();
    };

    const onStorage = (event: StorageEvent) => {
      if (event.key === TOKEN_KEY && !event.newValue) {
        clearIfLoggedOut();
      }
    };

    window.addEventListener('pageshow', onPageShow);
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener('pageshow', onPageShow);
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  const login = useCallback(async (email: string, password: string): Promise<AuthUser> => {
    const result = await apiRequest<LoginResponse>('/api/auth/login', {
      method: 'POST',
      token: null,
      body: { email, password },
    });
    setStoredToken(result.token);
    setUser(result.user);
    setStatus('authenticated');
    return result.user;
  }, []);

  const logout = useCallback(async (): Promise<void> => {
    try {
      await apiRequest<void>('/api/auth/logout', { method: 'POST' });
    } catch {
      // Clear the local session even if the Auth service is unavailable.
    } finally {
      clearStoredToken();
      try {
        window.sessionStorage.clear();
      } catch {
        // Ignore storage restrictions.
      }
      setUser(null);
      setStatus('anonymous');
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({ user, status, login, logout }),
    [user, status, login, logout],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const context = useContext(AuthContext);
  if (!context) throw new Error('useAuth must be used inside <AuthProvider>');
  return context;
}
