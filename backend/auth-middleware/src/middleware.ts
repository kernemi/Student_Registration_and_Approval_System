// Shared Express middleware: `requireAuth` (401 on missing/invalid/expired/
// revoked token) and `requireRole` (403 on a role violation). All responses use
// the project-wide error contract `{ error: { code, message } }`.
import type { Request, RequestHandler, Response } from 'express';
import { verifyToken, TokenError, type AuthenticatedUser, type Role } from './tokens.js';

// Make `req.auth` visible to every service that installs this middleware.
declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthenticatedUser;
  }
}

export interface RequireAuthOptions {
  secret: string;
  /**
   * Optional revocation lookup. Return `null` when the user no longer exists or
   * the session was revoked (logout sets `auth.users.revoked_at`). Without it,
   * `requireAuth` only validates the token itself.
   */
  loadUser?: (id: string) => Promise<AuthenticatedUser | null> | AuthenticatedUser | null;
}

function unauthorized(res: Response, message: string): void {
  res.status(401).json({ error: { code: 'UNAUTHORIZED', message } });
}

function forbidden(res: Response, message: string): void {
  res.status(403).json({ error: { code: 'FORBIDDEN', message } });
}

function readBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const [scheme, ...rest] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer') return null;
  const token = rest.join(' ').trim();
  return token.length > 0 ? token : null;
}

export function requireAuth(options: RequireAuthOptions): RequestHandler {
  return (req, res, next) => {
    const token = readBearerToken(req);
    if (!token) {
      unauthorized(res, 'Authentication required');
      return;
    }

    let claims;
    try {
      claims = verifyToken(token, options.secret);
    } catch (error) {
      const message =
        error instanceof TokenError && error.reason === 'expired'
          ? 'Token has expired'
          : 'Invalid token';
      unauthorized(res, message);
      return;
    }

    if (!options.loadUser) {
      req.auth = { id: claims.sub, role: claims.role, name: claims.name };
      next();
      return;
    }

    Promise.resolve()
      .then(() => options.loadUser!(claims.sub))
      .then((user) => {
        if (!user) {
          unauthorized(res, 'Session is no longer valid');
          return;
        }
        if (user.role !== claims.role) {
          unauthorized(res, 'Token is invalid');
          return;
        }
        req.auth = user;
        next();
      })
      .catch(next);
  };
}

export function requireRole(role: Role): RequestHandler {
  return (req, res, next) => {
    if (!req.auth) {
      unauthorized(res, 'Authentication required');
      return;
    }
    if (req.auth.role !== role) {
      forbidden(res, 'You do not have permission to perform this action');
      return;
    }
    next();
  };
}
