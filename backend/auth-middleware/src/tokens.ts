// JWT primitives shared by the Auth service (issuer) and every service that
// verifies tokens. Keeping sign/verify in one place means the claim shape and
// the verification rules can never drift apart (Requirements 1.3, 1.7).
import jwt from 'jsonwebtoken';

export type Role = 'student' | 'registrar';

/** Claims carried inside the JWT. `sub` is the user's uuid. */
export interface TokenClaims {
  sub: string;
  role: Role;
  name?: string;
}

/** The authenticated principal attached to a request by `requireAuth`. */
export interface AuthenticatedUser {
  id: string;
  role: Role;
  name?: string;
}

export interface SignTokenOptions {
  secret: string;
  /** Defaults to 8h (design.md §3.2). */
  expiresIn?: string | number;
}

export type TokenFailure = 'invalid' | 'expired';

export class TokenError extends Error {
  constructor(
    message: string,
    public readonly reason: TokenFailure,
  ) {
    super(message);
    this.name = 'TokenError';
  }
}

export function signToken(user: AuthenticatedUser, options: SignTokenOptions): string {
  const payload: Record<string, unknown> = { role: user.role };
  if (user.name !== undefined) payload.name = user.name;

  return jwt.sign(payload, options.secret, {
    subject: user.id,
    expiresIn: (options.expiresIn ?? '8h') as jwt.SignOptions['expiresIn'],
    algorithm: 'HS256',
  });
}

/**
 * Verify a token's signature, algorithm and expiry, then narrow the payload to
 * `TokenClaims`. Throws `TokenError` for anything that is not a valid token.
 */
export function verifyToken(token: string, secret: string): TokenClaims {
  let decoded: string | jwt.JwtPayload;
  try {
    decoded = jwt.verify(token, secret, { algorithms: ['HS256'] });
  } catch (error) {
    if (error instanceof jwt.TokenExpiredError) {
      throw new TokenError('Token has expired', 'expired');
    }
    throw new TokenError('Token is invalid', 'invalid');
  }

  if (
    typeof decoded !== 'object' ||
    decoded === null ||
    typeof decoded.sub !== 'string' ||
    (decoded.role !== 'student' && decoded.role !== 'registrar')
  ) {
    throw new TokenError('Token is invalid', 'invalid');
  }

  return {
    sub: decoded.sub,
    role: decoded.role,
    name: typeof decoded.name === 'string' ? decoded.name : undefined,
  };
}
