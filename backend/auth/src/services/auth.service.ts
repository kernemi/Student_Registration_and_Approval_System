import bcrypt from 'bcryptjs';
import { z } from 'zod';
import { signToken, type AuthenticatedUser, type Role } from '@uniflow/auth-middleware';
import { HttpError, unauthorized } from '../lib/httpError.js';
import {
  DuplicateEmailError,
  type AuditLogRecord,
  type UserRecord,
  type UsersRepository,
} from '../repositories/users.repository.js';

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email(),
  password: z.string().min(1),
});

const roleSchema = z.enum(['student', 'registrar', 'admin', 'it']);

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

const resetPasswordSchema = z.object({
  password: z.string().min(8, 'Password must be at least 8 characters').max(128),
});

const createAuditSchema = z.object({
  action: z.string().trim().min(1).max(80),
  targetType: z.string().trim().min(1).max(40),
  targetId: z.string().trim().max(100).optional(),
  details: z.record(z.unknown()).optional(),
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

export interface AuditLogView {
  id: string;
  actor_id: string | null;
  actor_role: string;
  action: string;
  target_type: string;
  target_id: string | null;
  details: Record<string, unknown>;
  created_at: string;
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

function toAuditLogView(row: AuditLogRecord): AuditLogView {
  return {
    id: row.id,
    actor_id: row.actorId,
    actor_role: row.actorRole,
    action: row.action,
    target_type: row.targetType,
    target_id: row.targetId,
    details: row.details,
    created_at: row.createdAt.toISOString(),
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
      throw new HttpError(
        403,
        'ACCOUNT_DISABLED',
        'Your account has been deactivated. Contact an administrator.',
      );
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

  async createUser(actor: AuthenticatedUser, input: unknown): Promise<AdminUserView> {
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
      await this.audit(actor, 'user.created', 'user', created.id, {
        email: created.email,
        role: created.role,
      });
      return toAdminUserView(created);
    } catch (error) {
      if (error instanceof DuplicateEmailError) {
        throw new HttpError(409, 'EMAIL_EXISTS', 'An account with this email already exists');
      }
      throw error;
    }
  }

  async updateUserRole(
    actor: AuthenticatedUser,
    targetId: string,
    input: unknown,
  ): Promise<AdminUserView> {
    const id = uuidSchema.parse(targetId);
    const parsed = updateRoleSchema.safeParse(input);
    if (!parsed.success) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid role payload', parsed.error.flatten());
    }

    if (actor.id === id && parsed.data.role !== 'admin') {
      throw new HttpError(400, 'SELF_DEMOTION_NOT_ALLOWED', 'You cannot remove your own admin role');
    }

    const updated = await this.users.updateRole(id, parsed.data.role);
    if (!updated) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    await this.audit(actor, 'user.role_updated', 'user', updated.id, {
      email: updated.email,
      role: updated.role,
    });
    return toAdminUserView(updated);
  }

  async setUserActive(
    actor: AuthenticatedUser,
    targetId: string,
    input: unknown,
  ): Promise<AdminUserView> {
    const id = uuidSchema.parse(targetId);
    const parsed = updateStatusSchema.safeParse(input);
    if (!parsed.success) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid status payload', parsed.error.flatten());
    }

    if (actor.id === id && !parsed.data.active) {
      throw new HttpError(400, 'SELF_DEACTIVATION_NOT_ALLOWED', 'You cannot deactivate your own account');
    }

    const updated = await this.users.setActive(id, parsed.data.active);
    if (!updated) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    await this.audit(actor, updated.active ? 'user.reactivated' : 'user.deactivated', 'user', updated.id, {
      email: updated.email,
    });
    return toAdminUserView(updated);
  }

  async resetUserPassword(
    actor: AuthenticatedUser,
    targetId: string,
    input: unknown,
  ): Promise<AdminUserView> {
    const id = uuidSchema.parse(targetId);
    const parsed = resetPasswordSchema.safeParse(input);
    if (!parsed.success) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid password payload', parsed.error.flatten());
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const updated = await this.users.updatePassword(id, passwordHash);
    if (!updated) throw new HttpError(404, 'NOT_FOUND', 'User not found');
    await this.audit(actor, 'user.password_reset', 'user', updated.id, {
      email: updated.email,
    });
    return toAdminUserView(updated);
  }

  async listAuditLogs(limit?: number): Promise<AuditLogView[]> {
    if (!this.users.listAuditLogs) return [];
    const rows = await this.users.listAuditLogs(limit);
    return rows.map(toAuditLogView);
  }

  async recordExternalAudit(actor: AuthenticatedUser, input: unknown): Promise<void> {
    const parsed = createAuditSchema.safeParse(input);
    if (!parsed.success) {
      throw new HttpError(400, 'VALIDATION_ERROR', 'Invalid audit log payload', parsed.error.flatten());
    }
    await this.audit(
      actor,
      parsed.data.action,
      parsed.data.targetType,
      parsed.data.targetId ?? null,
      parsed.data.details,
    );
  }

  private async audit(
    actor: AuthenticatedUser,
    action: string,
    targetType: string,
    targetId: string | null,
    details?: Record<string, unknown>,
  ): Promise<void> {
    if (!this.users.recordAuditLog) return;
    await this.users
      .recordAuditLog({
        actorId: actor.id,
        actorRole: actor.role,
        action,
        targetType,
        targetId,
        details,
      })
      .catch(() => undefined);
  }
}
