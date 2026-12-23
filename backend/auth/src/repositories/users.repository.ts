import type { Pool } from 'pg';
import type { Role } from '@uniflow/auth-middleware';

export interface UserRecord {
  id: string;
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
  active: boolean;
  revokedAt: Date | null;
}

export interface CreateUserData {
  name: string;
  email: string;
  passwordHash: string;
  role: Role;
}

export class DuplicateEmailError extends Error {
  constructor() {
    super('An account with this email already exists');
    this.name = 'DuplicateEmailError';
  }
}

export interface UsersRepository {
  findByEmail(email: string): Promise<UserRecord | null>;
  findById(id: string): Promise<UserRecord | null>;
  listAll(): Promise<UserRecord[]>;
  create(data: CreateUserData): Promise<UserRecord>;
  updateRole(id: string, role: Role): Promise<UserRecord | null>;
  setActive(id: string, active: boolean): Promise<UserRecord | null>;
  clearRevocation(id: string): Promise<void>;
  revoke(id: string): Promise<void>;
}

interface UserRow {
  id: string;
  name: string;
  email: string;
  password_hash: string;
  role: Role;
  active: boolean;
  revoked_at: Date | null;
}

const COLUMNS = 'id, name, email, password_hash, role, active, revoked_at';

function toRecord(row: UserRow): UserRecord {
  return {
    id: row.id,
    name: row.name,
    email: row.email,
    passwordHash: row.password_hash,
    role: row.role,
    active: row.active,
    revokedAt: row.revoked_at,
  };
}

function isUniqueViolation(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    'code' in error &&
    (error as { code?: unknown }).code === '23505'
  );
}

export class PgUsersRepository implements UsersRepository {
  constructor(private readonly pool: Pool) {}

  async findByEmail(email: string): Promise<UserRecord | null> {
    const { rows } = await this.pool.query<UserRow>(
      `SELECT ${COLUMNS} FROM auth.users WHERE email = $1 LIMIT 1`,
      [email],
    );
    return rows[0] ? toRecord(rows[0]) : null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const { rows } = await this.pool.query<UserRow>(
      `SELECT ${COLUMNS} FROM auth.users WHERE id = $1 LIMIT 1`,
      [id],
    );
    return rows[0] ? toRecord(rows[0]) : null;
  }

  async listAll(): Promise<UserRecord[]> {
    const { rows } = await this.pool.query<UserRow>(
      `SELECT ${COLUMNS} FROM auth.users ORDER BY role ASC, name ASC`,
    );
    return rows.map(toRecord);
  }

  async create(data: CreateUserData): Promise<UserRecord> {
    try {
      const { rows } = await this.pool.query<UserRow>(
        `INSERT INTO auth.users (name, email, password_hash, role)
         VALUES ($1, $2, $3, $4)
         RETURNING ${COLUMNS}`,
        [data.name, data.email, data.passwordHash, data.role],
      );
      return toRecord(rows[0]!);
    } catch (error) {
      if (isUniqueViolation(error)) throw new DuplicateEmailError();
      throw error;
    }
  }

  async updateRole(id: string, role: Role): Promise<UserRecord | null> {
    const { rows } = await this.pool.query<UserRow>(
      `UPDATE auth.users
          SET role = $2
        WHERE id = $1
        RETURNING ${COLUMNS}`,
      [id, role],
    );
    return rows[0] ? toRecord(rows[0]) : null;
  }

  async setActive(id: string, active: boolean): Promise<UserRecord | null> {
    const { rows } = await this.pool.query<UserRow>(
      active
        ? `UPDATE auth.users SET active = true WHERE id = $1 RETURNING ${COLUMNS}`
        : `UPDATE auth.users SET active = false, revoked_at = now() WHERE id = $1 RETURNING ${COLUMNS}`,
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
