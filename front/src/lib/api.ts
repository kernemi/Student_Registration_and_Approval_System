// Thin fetch wrapper: attaches the Bearer token, normalises errors, and reports
// downstream-unavailable (502/503) and session-expiry (401) to the app shell so
// the portal can degrade instead of crashing (Requirements 9.8, 1.3).

export const TOKEN_KEY = 'uniflow.token';

const API_BASE = (import.meta.env?.VITE_API_BASE_URL as string | undefined) ?? '';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export class ServiceUnavailableError extends ApiError {
  constructor(message = 'A required service is currently unavailable. Please try again shortly.') {
    super(503, 'SERVICE_UNAVAILABLE', message);
    this.name = 'ServiceUnavailableError';
  }
}

type UnavailableHandler = (unavailable: boolean) => void;
type UnauthorizedHandler = () => void;

let unavailableHandler: UnavailableHandler | null = null;
let unauthorizedHandler: UnauthorizedHandler | null = null;

/**
 * One failed service must not be hidden by a later success from another
 * service, so availability is tracked per gateway prefix. A service clears its
 * own flag only when that same service responds successfully again.
 */
const unavailableServices = new Set<string>();

function serviceKey(path: string): string {
  return /^\/api\/([^/?]+)/.exec(path)?.[1] ?? 'other';
}

function reportServiceUnavailable(path: string, unavailable: boolean): void {
  const key = serviceKey(path);
  if (unavailable) unavailableServices.add(key);
  else unavailableServices.delete(key);
  unavailableHandler?.(unavailableServices.size > 0);
}

export function setServiceUnavailableHandler(handler: UnavailableHandler): () => void {
  unavailableServices.clear();
  unavailableHandler = handler;
  return () => {
    if (unavailableHandler === handler) unavailableHandler = null;
  };
}

export function setUnauthorizedHandler(handler: UnauthorizedHandler): () => void {
  unauthorizedHandler = handler;
  return () => {
    if (unauthorizedHandler === handler) unauthorizedHandler = null;
  };
}

function storage(): Storage | null {
  try {
    return typeof globalThis.localStorage === 'undefined' ? null : globalThis.localStorage;
  } catch {
    return null;
  }
}

export function getStoredToken(): string | null {
  return storage()?.getItem(TOKEN_KEY) ?? null;
}

export function setStoredToken(token: string): void {
  storage()?.setItem(TOKEN_KEY, token);
}

export function clearStoredToken(): void {
  storage()?.removeItem(TOKEN_KEY);
}

export interface ApiRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Overrides the stored token; pass `null` to send no Authorization header. */
  token?: string | null;
  signal?: AbortSignal;
}

function isFormData(body: unknown): body is FormData {
  return typeof FormData !== 'undefined' && body instanceof FormData;
}

export async function apiRequest<T>(path: string, options: ApiRequestOptions = {}): Promise<T> {
  const { method = 'GET', body, signal } = options;
  const token = options.token === undefined ? getStoredToken() : options.token;
  const multipart = isFormData(body);

  const headers = new Headers();
  if (body !== undefined && !multipart) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      signal,
      body: body === undefined ? undefined : multipart ? body : JSON.stringify(body),
    });
  } catch (error) {
    if ((error as { name?: string }).name === 'AbortError') throw error;
    reportServiceUnavailable(path, true);
    throw new ServiceUnavailableError('Cannot reach the server. Check your connection.');
  }

  if (response.status === 502 || response.status === 503) {
    reportServiceUnavailable(path, true);
    throw new ServiceUnavailableError();
  }
  reportServiceUnavailable(path, false);

  if (response.status === 204) return undefined as T;

  const text = await response.text();
  let payload: unknown = undefined;
  if (text) {
    try {
      payload = JSON.parse(text);
    } catch {
      payload = undefined;
    }
  }

  if (!response.ok) {
    if (response.status === 401 && token) unauthorizedHandler?.();
    const contract = (payload as { error?: { code?: string; message?: string; details?: unknown } } | null)
      ?.error;
    throw new ApiError(
      response.status,
      contract?.code ?? 'REQUEST_FAILED',
      contract?.message ?? `Request failed with status ${response.status}`,
      contract?.details,
    );
  }

  return payload as T;
}

export interface DownloadedFile {
  blob: Blob;
  filename: string | null;
}

/**
 * Fetch a binary response (document download) with the same auth, 401 and
 * degradation handling as JSON requests.
 */
export async function apiDownload(path: string): Promise<DownloadedFile> {
  const token = getStoredToken();
  const headers = new Headers();
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, { headers });
  } catch (error) {
    if ((error as { name?: string }).name === 'AbortError') throw error;
    reportServiceUnavailable(path, true);
    throw new ServiceUnavailableError('Cannot reach the server. Check your connection.');
  }

  if (response.status === 502 || response.status === 503) {
    reportServiceUnavailable(path, true);
    throw new ServiceUnavailableError();
  }
  reportServiceUnavailable(path, false);

  if (!response.ok) {
    if (response.status === 401 && token) unauthorizedHandler?.();
    const text = await response.text();
    let contract: { code?: string; message?: string; details?: unknown } | undefined;
    try {
      contract = (JSON.parse(text) as { error?: typeof contract }).error;
    } catch {
      contract = undefined;
    }
    throw new ApiError(
      response.status,
      contract?.code ?? 'REQUEST_FAILED',
      contract?.message ?? `Download failed with status ${response.status}`,
      contract?.details,
    );
  }

  const disposition = response.headers.get('Content-Disposition');
  const match = disposition ? /filename="([^"]+)"/i.exec(disposition) : null;
  return { blob: await response.blob(), filename: match?.[1] ?? null };
}


export const api = {
  get: <T>(path: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'GET' }),
  post: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'POST', body }),
  put: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PUT', body }),
  patch: <T>(path: string, body?: unknown, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'PATCH', body }),
  delete: <T>(path: string, options?: Omit<ApiRequestOptions, 'method' | 'body'>) =>
    apiRequest<T>(path, { ...options, method: 'DELETE' }),
};

