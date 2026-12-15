// Auth domain logic: credential verification, JWT issuance, current-user
// resolution and logout (Requirements 1.1, 1.2, 1.5, 1.7).
import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { signToken, type AuthenticatedUser } from '@uniflow/auth-middleware';
import { HttpError, unauthorized } from '../lib/httpError.js';
import type { UserRecord, UsersRepository } from '../repositories/users.repository.js';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

export type LoginInput = z.infer<typeof loginSchema>;

export interface PublicUser {
  id: string;
  name: string;
  role: UserRecord['role'];
}

export interface LoginResult {
  token: string;
  user: PublicUser;
}

// A real bcrypt hash compared against when the email is unknown, so login
// latency does not reveal whether an account exists.
const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

function toPublicUser(user: UserRecord): PublicUser {
  return { id: user.id, name: user.name, role: user.role };
}

function parseLoginInput(input: unknown): LoginInput {
  const parsed = loginSchema.safeParse(input);
  if (!parsed.success) {
    throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid login payload', parsed.error.flatten());
  }
  return parsed.data;
}

export class AuthService {
  constructor(
    private readonly users: UsersRepository,
    private readonly jwtSecret: string,
    private readonly jwtExpiresIn: string | number = '8h',
  ) {}

  async login(input: unknown): Promise<LoginResult> {
    const { email, password } = parseLoginInput(input);
    const user = await this.users.findByEmail(email);

    const matches = await bcrypt.compare(password, user?.passwordHash ?? DUMMY_HASH);
    if (!user || !matches) {
      throw new HttpError(401, 'INVALID_CREDENTIALS', 'Email or password is incorrect');
    }

    // Clear any previous logout revocation: this login starts a new session.
    await this.users.clearRevocation(user.id);

    const token = signToken(
      { id: user.id, role: user.role, name: user.name },
      { secret: this.jwtSecret, expiresIn: this.jwtExpiresIn },
    );

    return { token, user: toPublicUser(user) };
  }

  /** Resolve the current user, rejecting deleted or revoked accounts. */
  async me(principal: AuthenticatedUser): Promise<PublicUser> {
    const user = await this.users.findById(principal.id);
    if (!user || user.revokedAt) throw unauthorized();
    return toPublicUser(user);
  }

  async logout(principal: AuthenticatedUser): Promise<void> {
    await this.users.revoke(principal.id);
  }

  /** Revocation-aware lookup injected into `requireAuth`. */
  async loadPrincipal(id: string): Promise<AuthenticatedUser | null> {
    const user = await this.users.findById(id);
    if (!user || user.revokedAt) return null;
    return { id: user.id, role: user.role, name: user.name };
  }
}

