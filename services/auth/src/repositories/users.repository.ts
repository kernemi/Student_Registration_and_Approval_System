// Data access for `auth.users`. The interface keeps the service layer free of
// PostgreSQL so it can be unit-tested with an in-memory implementation.
import type { Pool } from 'pg';
import type { Role } from '@uniflow/auth-middleware';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  revokedAt: Date | null;
}

export interface UsersRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  /** Called on successful login: a fresh session clears any previous revocation. */
  clearRevocation(id: string): Promise<void>;
  /** Called on logout: invalidates every token issued for this user. */
  revoke(id: string): Promise<void>;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  revoked_at: Date | null;
}

function toRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    revokedAt: row.revoked_at,
  };
}

export class PgUsersRepository implements UsersRepository {
  constructor(private readonly pool: Pool) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    const { rows } = await this.pool.query<UserRow>(
      `SELECT id, name, email, password_hash, role, revoked_at
         FROM auth.users
        WHERE email = $1
        LIMIT 1`,
      [email],
    );
    return rows[0] ? toRecord(rows[0]) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const { rows } = await this.pool.query<UserRow>(
      `SELECT id, name, email, password_hash, role, revoked_at
         FROM auth.users
        WHERE id = $1
        LIMIT 1`,
      [id],
    );
    return rows[0] ? toRecord(rows[0]) : null;
  }

  async clearRevocation(id: string): Promise<void> {
    await this.pool.query('UPDATE auth.users SET revoked_at = NULL WHERE id = $1', [id]);
  }

  async revoke(id: string): Promise<void> {
    await this.pool.query('UPDATE auth.users SET revoked_at = now() WHERE id = $1', [id]);
  }
}

