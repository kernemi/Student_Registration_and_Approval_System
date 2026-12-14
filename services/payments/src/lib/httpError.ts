// Error type mapped to the shared error contract by the central error handler.
export class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string,
    public readonly details?: unknown,
  ) {
    super(message);
    this.name = 'HttpError';
  }
}

export function notFound(message = 'Fee not found'): HttpError {
  return new HttpError(404, 'NOT_FOUND', message);
}

export function forbidden(message = 'You do not have permission to access this fee'): HttpError {
  return new HttpError(403, 'FORBIDDEN', message);
}

export function conflict(code: string, message: string): HttpError {
  return new HttpError(409, code, message);
}

export function badRequest(code: string, message: string, details?: unknown): HttpError {
  return new HttpError(400, code, message, details);
}
