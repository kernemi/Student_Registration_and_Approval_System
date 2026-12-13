import { randomUUID } from 'node:crypto';
import type { Status } from '../../src/stateMachine.js';
import type {
  ApplicationFilters,
  ApplicationRecord,
  ApplicationsRepository,
  CreateApplicationData,
  StatusUpdateOptions,
  UpdateApplicationData,
} from '../../src/repositories/applications.repository.js';

export interface SeedApplicationInput {
  id?: string;
  studentId: string;
  status?: Status;
  department?: string;
  semester?: string;
  personalData?: Record<string, unknown>;
  submittedAt?: Date | null;
  updatedAt?: Date;
  reviewComment?: string | null;
}

/** Small in-memory repository so API/property tests need no PostgreSQL. */
export class InMemoryApplicationsRepository implements ApplicationsRepository {
  private readonly applications = new Map<string, ApplicationRecord>();

  seed(input: SeedApplicationInput): ApplicationRecord {
    const record: ApplicationRecord = {
      id: input.id ?? randomUUID(),
      studentId: input.studentId,
      status: input.status ?? 'DRAFT',
      department: input.department ?? 'Software Engineering',
      semester: input.semester ?? '2026-Fall',
      personalData: input.personalData ?? {
        first_name: 'Abebe',
        last_name: 'Bikila',
        phone: '+251900000001',
        address: 'Addis Ababa',
      },
      submittedAt: input.submittedAt ?? null,
      updatedAt: input.updatedAt ?? new Date('2026-12-12T00:00:00.000Z'),
      reviewComment: input.reviewComment ?? null,
    };
    this.applications.set(record.id, record);
    return { ...record };
  }

  async create(studentId: string, data: CreateApplicationData): Promise<ApplicationRecord> {
    return this.seed({
      studentId,
      ...data,
      status: 'DRAFT',
      updatedAt: new Date(),
    });
  }

  async findById(id: string): Promise<ApplicationRecord | null> {
    const record = this.applications.get(id);
    return record ? { ...record } : null;
  }

  async findByStudent(studentId: string): Promise<ApplicationRecord[]> {
    return [...this.applications.values()]
      .filter((record) => record.studentId === studentId)
      .map((record) => ({ ...record }));
  }

  async list(filters: ApplicationFilters): Promise<ApplicationRecord[]> {
    return [...this.applications.values()]
      .filter((record) => filters.status === undefined || record.status === filters.status)
      .filter(
        (record) =>
          filters.department === undefined || record.department === filters.department,
      )
      .map((record) => ({ ...record }));
  }

  async update(id: string, data: UpdateApplicationData): Promise<ApplicationRecord | null> {
    const record = this.applications.get(id);
    if (!record) return null;

    if (data.department !== undefined) record.department = data.department;
    if (data.semester !== undefined) record.semester = data.semester;
    if (data.personalData !== undefined) record.personalData = data.personalData;
    record.updatedAt = new Date();
    return { ...record };
  }

  async updateStatus(
    id: string,
    status: Status,
    options: StatusUpdateOptions = {},
  ): Promise<ApplicationRecord | null> {
    const record = this.applications.get(id);
    if (!record) return null;

    record.status = status;
    if (options.submittedAt !== undefined) record.submittedAt = options.submittedAt;
    if (options.reviewComment !== undefined) record.reviewComment = options.reviewComment;
    record.updatedAt = new Date();
    return { ...record };
  }
}
