import { z } from 'zod';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { forbidden, notFound } from '../lib/httpError.js';
import type {
  NotificationRecord,
  NotificationsRepository,
} from '../repositories/notifications.repository.js';

const markReadSchema = z.object({ read: z.literal(true) });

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

  async list(principal: AuthenticatedUser): Promise<NotificationView[]> {
    const records = await this.notifications.listByUser(principal.id);
    return records.map(toNotificationView);
  }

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

