import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { signToken, type AuthenticatedUser, type Role } from '@uniflow/auth-middleware';
import { HttpError, unauthorized } from '../lib/httpError.js';
import {
  DuplicateEmailError,
  type UserRecord,
  type UsersRepository,
} from '../repositories/users.repository.js';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const roleSchema = z.enum(['student', 'registrar', 'admin']);

const createUserSchema = z.object({
  name: z.string().trim().min(2, 'Name is required').max(100),
  email: z.string().trim().toLowerCase().email('Valid email is required'),
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
  role: roleSchema,
});

const updateRoleSchema = z.object({
  role: roleSchema,
});

const updateStatusSchema = z.object({
  active: z.boolean(),
});

const uuidSchema = z.string().uuid();

export type LoginInput = z.infer<typeof loginSchema>;

export interface PublicUser {
  id: string;
  name: string;
  role: UserRecord['role'];
}

export interface AdminUserView {
  id: string;
  name: string;
  email: string;
  role: Role;
  active: boolean;
}

export interface LoginResult {
  token: string;
  user: PublicUser;
}

const DUMMY_HASH = bcrypt.hashSync('not-a-real-password', 10);

function toPublicUser(user: UserRecord): PublicUser {
  return { id: user.id, name: user.name, role: user.role };
}

function toAdminUserView(user: UserRecord): AdminUserView {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    active: user.active,
  };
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

    if (!user.active) {
      throw new HttpError(403, 'ACCOUNT_DISABLED', 'Your account has been deactivated. Contact an administrator.');
    }

    await this.users.clearRevocation(user.id);

    const token = signToken(
      { id: user.id, role: user.role, name: user.name },
      { secret: this.jwtSecret, expiresIn: this.jwtExpiresIn },
    );

    return { token, user: toPublicUser(user) };
  }

  async me(principal: AuthenticatedUser): Promise<PublicUser> {
    const user = await this.users.findById(principal.id);
    if (!user || user.revokedAt || !user.active) throw unauthorized();
    return toPublicUser(user);
  }

  async logout(principal: AuthenticatedUser): Promise<void> {
    await this.users.revoke(principal.id);
  }

  async loadPrincipal(id: string): Promise<AuthenticatedUser | null> {
    const user = await this.users.findById(id);
    if (!user || user.revokedAt || !user.active) return null;
    return { id: user.id, role: user.role, name: user.name };
  }

  async listUsers(): Promise<AdminUserView[]> {
    const all = await this.users.listAll();
    return all.map(toAdminUserView);
  }

  async createUser(input: unknown): Promise<AdminUserView> {
    const parsed = createUserSchema.safeParse(input);
    if (!parsed.success) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid user payload', parsed.error.flatten());
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    try {
      const created = await this.users.create({
        name: parsed.data.name,
        email: parsed.data.email,
        passwordHash,
        role: parsed.data.role,
      });
      return toAdminUserView(created);
    } catch (error) {
      if (error instanceof DuplicateEmailError) {
        throw new HttpError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }
      throw error;
    }
  }

  async updateUserRole(actorId: string, targetId: string, input: unknown): Promise<AdminUserView> {
    const id = uuidSchema.parse(targetId);
    const parsed = updateRoleSchema.safeParse(input);
    if (!parsed.success) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid role payload', parsed.error.flatten());
    }

    if (actorId === id && parsed.data.role !== 'admin') {
      throw new HttpError(400, 'SELF_DEMOTION_NOT_ALLOWED', 'You cannot remove your own admin role');
    }

    const updated = await this.users.updateRole(id, parsed.data.role);
    if (!updated) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    return toAdminUserView(updated);
  }

  async setUserActive(actorId: string, targetId: string, input: unknown): Promise<AdminUserView> {
    const id = uuidSchema.parse(targetId);
    const parsed = updateStatusSchema.safeParse(input);
    if (!parsed.success) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid status payload', parsed.error.flatten());
    }

    if (actorId === id && !parsed.data.active) {
      throw new HttpError(400, 'SELF_DEACTIVATION_NOT_ALLOWED', 'You cannot deactivate your own account');
    }

    const updated = await this.users.setActive(id, parsed.data.active);
    if (!updated) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    return toAdminUserView(updated);
  }
}
