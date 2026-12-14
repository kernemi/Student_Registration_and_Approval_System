import { randomUUID } from 'node:crypto';
import type {
  CreateNotificationData,
  EventType,
  NotificationRecord,
  NotificationsRepository,
} from '../../src/repositories/notifications.repository.js';

export interface SeedNotificationInput {
  id?: string;
  userId: string;
  eventId?: string;
  eventType?: EventType;
  message?: string;
  read?: boolean;
  createdAt?: Date;
}

/** In-memory repository so API/property tests need no PostgreSQL. */
export class InMemoryNotificationsRepository implements NotificationsRepository {
  private readonly byId = new Map<string, NotificationRecord>();
  private readonly byEvent = new Map<string, NotificationRecord>();

  seed(input: SeedNotificationInput): NotificationRecord {
    const record: NotificationRecord = {
      id: input.id ?? randomUUID(),
      userId: input.userId,
      eventId: input.eventId ?? `evt-${randomUUID()}`,
      eventType: input.eventType ?? 'payment.completed',
      message: input.message ?? 'Payment received.',
      read: input.read ?? false,
      createdAt: input.createdAt ?? new Date(),
    };
    this.byId.set(record.id, record);
    this.byEvent.set(record.eventId, record);
    return record;
  }

  get all(): NotificationRecord[] {
    return [...this.byId.values()];
  }

  get events(): Set<string> {
    return new Set(this.byEvent.keys());
  }

  async create(data: CreateNotificationData): Promise<NotificationRecord | null> {
    if (this.byEvent.has(data.eventId)) return null;
    const record: NotificationRecord = {
      id: randomUUID(),
      userId: data.userId,
      eventId: data.eventId,
      eventType: data.eventType,
      message: data.message,
      read: false,
      createdAt: data.createdAt,
    };
    this.byId.set(record.id, record);
    this.byEvent.set(record.eventId, record);
    return record;
  }

  async listByUser(userId: string): Promise<NotificationRecord[]> {
    return [...this.byId.values()]
      .filter((record) => record.userId === userId)
      .sort(
        (a, b) =>
          b.createdAt.getTime() - a.createdAt.getTime() ||
          (a.id < b.id ? 1 : a.id > b.id ? -1 : 0),
      );
  }

  async findById(id: string): Promise<NotificationRecord | null> {
    return this.byId.get(id) ?? null;
  }

  async markRead(id: string, read: boolean): Promise<NotificationRecord | null> {
    const record = this.byId.get(id);
    if (!record) return null;
    record.read = read;
    return record;
  }
}
