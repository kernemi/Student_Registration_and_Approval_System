// Shared-secret guard for service-to-service endpoints. These routes are not
// proxied by the gateway and never accept a user JWT; the Applications approval
// hook sends INTERNAL_API_KEY in X-Internal-API-Key (design.md §3.2).
import { timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, RequestHandler, Response } from 'express';

function equalSecrets(provided: string, expected: string): boolean {
  const left = Buffer.from(provided);
  const right = Buffer.from(expected);
  if (left.length !== right.length) return false;
  return timingSafeEqual(left, right);
}

export function requireInternalKey(expected: string): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const header = req.header('x-internal-api-key') ?? '';
    if (!header || !equalSecrets(header, expected)) {
      res.status(401).json({
        error: { code: 'UNAUTHORIZED', message: 'A valid internal API key is required' },
      });
      return;
    }
    next();
  };
}
