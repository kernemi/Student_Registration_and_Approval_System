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

export function unauthorized(message = 'Session is no longer valid'): HttpError {
  return new HttpError(401, 'UNAUTHORIZED', message);
}
