import jwt from 'jsonwebtoken';

export type Role = 'student' | 'registrar' | 'admin' | 'it';

export interface TokenClaims {
  sub: string;
  role: Role;
  name?: string;
}

export interface AuthenticatedUser {
  id: string;
  role: Role;
  name?: string;
}

export interface SignTokenOptions {
  secret: string;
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
    (decoded.role !== 'student' &&
      decoded.role !== 'registrar' &&
      decoded.role !== 'admin' &&
      decoded.role !== 'it')
  ) {
    throw new TokenError('Token is invalid', 'invalid');
  }

  return {
    sub: decoded.sub,
    role: decoded.role,
    name: typeof decoded.name === 'string' ? decoded.name : undefined,
  };
}
