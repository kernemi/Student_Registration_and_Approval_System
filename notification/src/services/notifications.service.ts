// Notification list/mark-read rules (Requirements 6.3, 6.4, 9.11).
import { z } from 'zod';
import type { AuthenticatedUser } from '@uniflow/auth-middleware';
import { forbidden, notFound } from '../lib/httpError.js';
import type {
  NotificationRecord,
  NotificationsRepository,
} from '../repositories/notifications.repository.js';

const markReadSchema = z.object({ read: z.literal(true) });

/** Snake_case representation from contracts/openapi/openapi.yaml. */
export interface NotificationView {
  id: string;
  user_id: string;
  event_id: string;
  event_type: NotificationRecord['eventType'];
  message: string;
  read: boolean;
  created_at: string;
}

export function toNotificationView(record: NotificationRecord): NotificationView {
  return {
    id: record.id,
    user_id: record.userId,
    event_id: record.eventId,
    event_type: record.eventType,
    message: record.message,
    read: record.read,
    created_at: record.createdAt.toISOString(),
  };
}

export class NotificationsService {
  constructor(private readonly notifications: NotificationsRepository) {}

  /** Own notifications, newest first (Requirements 6.3). */
  async list(principal: AuthenticatedUser): Promise<NotificationView[]> {
    const records = await this.notifications.listByUser(principal.id);
    return records.map(toNotificationView);
  }

  /** Mark one of the caller's notifications read/unread (Requirements 6.4). */
  async markRead(
    principal: AuthenticatedUser,
    id: string,
    input: unknown,
  ): Promise<NotificationView> {
    const body = markReadSchema.parse(input);

    const existing = await this.notifications.findById(id);
    if (!existing) throw notFound();
    if (existing.userId !== principal.id) throw forbidden();

    const updated = await this.notifications.markRead(id, body.read);
    if (!updated) throw notFound();
    return toNotificationView(updated);
  }
}

