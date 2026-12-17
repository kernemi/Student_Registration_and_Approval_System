import bcrypt from 'bcryptjs';
import type { Role } from '@uniflow/auth-middleware';
import type { UserRecord, UsersRepository } from '../../src/repositories/users.repository.js';

export interface SeedUserInput {
  id: string;
  name: string;
  email: string;
  password: string;
  role: Role;
  revokedAt?: Date | null;
}

/** Small in-memory UsersRepository so API tests need no PostgreSQL. */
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
  ]);
}

