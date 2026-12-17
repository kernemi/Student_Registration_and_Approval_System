// Standalone JWT verification middleware for the Notification microservice.
// Keeps `notification/` decoupled from `backend/auth-middleware` so it can be
// built, tested, and deployed independently.
import type { Request, RequestHandler, Response } from 'express';
import jwt from 'jsonwebtoken';

export type Role = 'student' | 'registrar';

export interface AuthenticatedUser {
  id: string;
  role: Role;
  name?: string;
}

declare module 'express-serve-static-core' {
  interface Request {
    auth?: AuthenticatedUser;
  }
}

export function signToken(
  user: AuthenticatedUser,
  options: { secret: string; expiresIn?: string | number },
): string {
  const payload: Record<string, unknown> = { role: user.role };
  if (user.name !== undefined) payload.name = user.name;
  return jwt.sign(payload, options.secret, {
    subject: user.id,
    expiresIn: (options.expiresIn ?? '8h') as jwt.SignOptions['expiresIn'],
    algorithm: 'HS256',
  });
}

function readBearerToken(req: Request): string | null {
  const header = req.header('authorization');
  if (!header) return null;
  const [scheme, ...rest] = header.split(' ');
  if (scheme?.toLowerCase() !== 'bearer') return null;
  const token = rest.join(' ').trim();
  return token.length > 0 ? token : null;
}

export function requireAuth(options: { secret: string }): RequestHandler {
  return (req: Request, res: Response, next) => {
    const token = readBearerToken(req);
    if (!token) {
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
      return;
    }

    try {
      const decoded = jwt.verify(token, options.secret, { algorithms: ['HS256'] });
      if (
        typeof decoded !== 'object' ||
        decoded === null ||
        typeof decoded.sub !== 'string' ||
        (decoded.role !== 'student' && decoded.role !== 'registrar')
      ) {
        res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid token' } });
        return;
      }
      req.auth = {
        id: decoded.sub,
        role: decoded.role,
        name: typeof decoded.name === 'string' ? decoded.name : undefined,
      };
      next();
    } catch (error) {
      const message =
        error instanceof jwt.TokenExpiredError ? 'Token has expired' : 'Invalid token';
      res.status(401).json({ error: { code: 'UNAUTHORIZED', message } });
    }
  };
}

