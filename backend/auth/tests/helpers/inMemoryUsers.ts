import { randomUUID } from 'node:crypto';
import bcrypt from 'bcryptjs';
import type { Role } from '@uniflow/auth-middleware';
import {
  DuplicateEmailError,
  type CreateUserData,
  type UserRecord,
  type UsersRepository,
} from '../../src/repositories/users.repository.js';

export interface SeedUserInput {
  id: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  active?: boolean;
  revokedAt?: Date | null;
}

export class InMemoryUsersRepository implements UsersRepository {
  private readonly users = new Map<string, UserRecord>();

  constructor(seeds: SeedUserInput[] = []) {
    for (const seed of seeds) this.insert(seed);
  }

  insert(seed: SeedUserInput): UserRecord {
    const record: UserRecord = {
      id: seed.id,
      name: seed.name,
      email: seed.email.toLowerCase(),
      passwordHash: bcrypt.hashSync(seed.password, 4),
      role: seed.role,
      active: seed.active ?? true,
      revokedAt: seed.revokedAt ?? null,
    };
    this.users.set(record.id, record);
    return record;
  }

  async findByEmail(email: string): Promise<UserRecord | null> {
    const wanted = email.toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === wanted) return { ...user };
    }
    return null;
  }

  async findById(id: string): Promise<UserRecord | null> {
    const user = this.users.get(id);
    return user ? { ...user } : null;
  }

  async listAll(): Promise<UserRecord[]> {
    return [...this.users.values()].map((u) => ({ ...u }));
  }

  async create(data: CreateUserData): Promise<UserRecord> {
    const wanted = data.email.toLowerCase();
    for (const user of this.users.values()) {
      if (user.email === wanted) throw new DuplicateEmailError();
    }
    const record: UserRecord = {
      id: randomUUID(),
      name: data.name,
      email: wanted,
      passwordHash: data.passwordHash,
      role: data.role,
      active: true,
      revokedAt: null,
    };
    this.users.set(record.id, record);
    return { ...record };
  }

  async updateRole(id: string, role: Role): Promise<UserRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    user.role = role;
    return { ...user };
  }

  async setActive(id: string, active: boolean): Promise<UserRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    user.active = active;
    if (!active) user.revokedAt = new Date();
    return { ...user };
  }

  async updatePassword(id: string, passwordHash: string): Promise<UserRecord | null> {
    const user = this.users.get(id);
    if (!user) return null;
    user.passwordHash = passwordHash;
    user.revokedAt = new Date();
    return { ...user };
  }

  async clearRevocation(id: string): Promise<void> {
    const user = this.users.get(id);
    if (user) user.revokedAt = null;
  }

  async revoke(id: string): Promise<void> {
    const user = this.users.get(id);
    if (user) user.revokedAt = new Date();
  }
}

export const STUDENT_ID = '11111111-1111-4111-8111-111111111111';
export const REGISTRAR_ID = '33333333-3333-4333-8333-333333333333';
export const ADMIN_ID = '66666666-6666-4666-8666-666666666666';

export function seededUsers(): InMemoryUsersRepository {
  return new InMemoryUsersRepository([
    {
      id: STUDENT_ID,
      name: 'Abebe Bikila',
      email: 'student1@example.com',
      password: 'password123',
      role: 'student',
    },
    {
      id: REGISTRAR_ID,
      name: 'Registrar Ruth',
      email: 'registrar@example.com',
      password: 'password123',
      role: 'registrar',
    },
    {
      id: ADMIN_ID,
      name: 'System Admin',
      email: 'admin@example.com',
      password: 'password123',
      role: 'admin',
    },
  ]);
}
