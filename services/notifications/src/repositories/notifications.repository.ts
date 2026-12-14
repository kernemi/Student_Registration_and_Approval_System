// Data access for the Notification service. `event_id` is UNIQUE, so an
// INSERT ... ON CONFLICT DO NOTHING is the exactly-once gate for redelivered
// events (Requirements 6.1, 7.3).
import type { Pool } from 'pg';

export type EventType = 'payment.completed' | 'application.reviewed';

export interface NotificationRecord {
  id: string;
  userId: string;
  eventId: string;
  eventType: EventType;
  message: string;
  read: boolean;
  createdAt: Date;
}

export interface CreateNotificationData {
  userId: string;
  eventId: string;
  eventType: EventType;
  message: string;
  createdAt: Date;
}

export interface NotificationsRepository {
  /** Returns null when `event_id` was already stored (dedup). */
  create(data: CreateNotificationData): Promise<NotificationRecord | null>;
  listByUser(userId: string): Promise<NotificationRecord[]>;
  findById(id: string): Promise<NotificationRecord | null>;
  markRead(id: string, read: boolean): Promise<NotificationRecord | null>;
}

interface NotificationRow {
  id: string;
  user_id: string;
  event_id: string;
  event_type: EventType;
  message: string;
  read: boolean;
  created_at: Date | string;
}

const COLUMNS = 'id, user_id, event_id, event_type, message, "read", created_at';

function toNotification(row: NotificationRow): NotificationRecord {
  return {
    id: row.id,
    userId: row.user_id,
    eventId: row.event_id,
    eventType: row.event_type,
    message: row.message,
    read: row.read,
    createdAt: new Date(row.created_at),
  };
}

export class PgNotificationsRepository implements NotificationsRepository {
  constructor(private readonly pool: Pool) {}

  async create(data: CreateNotificationData): Promise<NotificationRecord | null> {
    const { rows } = await this.pool.query<NotificationRow>(
      `INSERT INTO notifications.notifications
         (user_id, event_id, event_type, message, created_at)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (event_id) DO NOTHING
       RETURNING ${COLUMNS}`,
      [data.userId, data.eventId, data.eventType, data.message, data.createdAt],
    );
    return rows[0] ? toNotification(rows[0]) : null;
  }

  async listByUser(userId: string): Promise<NotificationRecord[]> {
    const { rows } = await this.pool.query<NotificationRow>(
      `SELECT ${COLUMNS} FROM notifications.notifications
       WHERE user_id = $1
       ORDER BY created_at DESC, id DESC`,
      [userId],
    );
    return rows.map(toNotification);
  }

  async findById(id: string): Promise<NotificationRecord | null> {
    const { rows } = await this.pool.query<NotificationRow>(
      `SELECT ${COLUMNS} FROM notifications.notifications WHERE id = $1`,
      [id],
    );
    return rows[0] ? toNotification(rows[0]) : null;
  }

  async markRead(id: string, read: boolean): Promise<NotificationRecord | null> {
    const { rows } = await this.pool.query<NotificationRow>(
      `UPDATE notifications.notifications
       SET "read" = $2
       WHERE id = $1
       RETURNING ${COLUMNS}`,
      [id, read],
    );
    return rows[0] ? toNotification(rows[0]) : null;
  }
}
