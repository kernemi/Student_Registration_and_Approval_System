// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  ApiError,
  ServiceUnavailableError,
  apiRequest,
  clearStoredToken,
  getStoredToken,
  setServiceUnavailableHandler,
  setStoredToken,
  setUnauthorizedHandler,
} from '../src/lib/api.js';

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

beforeEach(() => {
  clearStoredToken();
});

afterEach(() => {
  vi.unstubAllGlobals();
  clearStoredToken();
});

describe('apiRequest', () => {
  it('attaches the stored bearer token and parses JSON', async () => {
    setStoredToken('stored-token');
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ id: 'u1', role: 'student' }));
    vi.stubGlobal('fetch', fetchMock);

    const result = await apiRequest<{ id: string }>('/api/auth/me');

    expect(result).toEqual({ id: 'u1', role: 'student' });
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe('/api/auth/me');
    expect(new Headers(init.headers).get('Authorization')).toBe('Bearer stored-token');
  });

  it('sends no Authorization header when token is explicitly null', async () => {
    setStoredToken('stored-token');
    const fetchMock = vi.fn().mockResolvedValue(jsonResponse({ token: 'new' }));
    vi.stubGlobal('fetch', fetchMock);

    await apiRequest('/api/auth/login', { method: 'POST', token: null, body: { email: 'a' } });

    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(new Headers(init.headers).get('Authorization')).toBeNull();
    expect(init.body).toBe(JSON.stringify({ email: 'a' }));
  });

  it('maps 502/503 to ServiceUnavailableError and raises the global banner signal', async () => {
    const onUnavailable = vi.fn();
    const off = setServiceUnavailableHandler(onUnavailable);
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('bad gateway', { status: 502 })));

    await expect(apiRequest('/api/applications')).rejects.toBeInstanceOf(ServiceUnavailableError);
    expect(onUnavailable).toHaveBeenCalledWith(true);
    off();
  });

  it('maps network failures to ServiceUnavailableError', async () => {
    const onUnavailable = vi.fn();
    const off = setServiceUnavailableHandler(onUnavailable);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('network down')));

    await expect(apiRequest('/api/fees/me')).rejects.toBeInstanceOf(ServiceUnavailableError);
    expect(onUnavailable).toHaveBeenCalledWith(true);
    off();
  });

  it('keeps the banner on when another service succeeds after a 503', async () => {
    const onUnavailable = vi.fn();
    const off = setServiceUnavailableHandler(onUnavailable);
    const fetchMock = vi.fn(async (input: RequestInfo | URL) =>
      String(input) === '/api/applications'
        ? new Response('service down', { status: 503 })
        : jsonResponse({ ok: true }),
    );
    vi.stubGlobal('fetch', fetchMock);

    await expect(apiRequest('/api/applications')).rejects.toBeInstanceOf(ServiceUnavailableError);
    await expect(apiRequest('/api/fees/me')).resolves.toEqual({ ok: true });
    expect(onUnavailable).toHaveBeenLastCalledWith(true);

    fetchMock.mockImplementation(async () => jsonResponse({ ok: true }));
    await expect(apiRequest('/api/applications')).resolves.toEqual({ ok: true });
    expect(onUnavailable).toHaveBeenLastCalledWith(false);
    off();
  });

  it('surfaces the shared error contract as ApiError', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ error: { code: 'FORBIDDEN', message: 'Not allowed', details: { role: 'student' } } }, 403),
      ),
    );

    const error = await apiRequest('/api/reports').catch((cause: unknown) => cause);

    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 403,
      code: 'FORBIDDEN',
      message: 'Not allowed',
      details: { role: 'student' },
    });
  });

  it('clears the session through the unauthorized handler on a 401', async () => {
    setStoredToken('expired-token');
    const onUnauthorized = vi.fn();
    const off = setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue(
        jsonResponse({ error: { code: 'UNAUTHORIZED', message: 'Session expired' } }, 401),
      ),
    );

    await expect(apiRequest('/api/auth/me')).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledOnce();
    off();
  });

  it('returns undefined for 204 responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(null, { status: 204 })));
    await expect(apiRequest('/api/auth/logout', { method: 'POST' })).resolves.toBeUndefined();
  });
});

describe('token storage', () => {
  it('round-trips the token', () => {
    expect(getStoredToken()).toBeNull();
    setStoredToken('abc');
    expect(getStoredToken()).toBe('abc');
    clearStoredToken();
    expect(getStoredToken()).toBeNull();
  });
});
