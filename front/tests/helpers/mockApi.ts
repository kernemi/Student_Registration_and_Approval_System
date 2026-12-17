import { vi } from 'vitest';

export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });
}

type RouteValue = unknown | Response | ((init: RequestInit) => unknown | Promise<unknown>);

/**
 * Stubs `fetch` with route-aware responses. Keys are `METHOD /path` (query
 * strings are ignored). Values may be plain payloads, Responses, or functions.
 */
export function stubApi(
  routes: Record<string, RouteValue>,
  fallback: Response = jsonResponse({ error: { code: 'NOT_FOUND', message: 'no stub' } }, 404),
) {
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const raw = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    const path = raw.startsWith('http') ? new URL(raw).pathname : raw.split('?')[0];
    const method = (init.method ?? 'GET').toUpperCase();
    const handler = routes[`${method} ${path}`];

    if (handler === undefined) return fallback;
    if (typeof handler === 'function') {
      const result = await (handler as (init: RequestInit) => unknown)(init);
      return result instanceof Response ? result : jsonResponse(result);
    }
    return handler instanceof Response ? handler : jsonResponse(handler);
  });

  vi.stubGlobal('fetch', fetchMock);
  return fetchMock;
}
