import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { AuthenticatedUser } from '../middleware/auth.js';
import { forbidden, notFound } from '../lib/httpError.js';
import type {
  NotificationRecord,
  NotificationsRepository,
} from '../repositories/notifications.repository.js';

const markReadSchema = z.object({ read: z.literal(true) });

const broadcastSchema = z.object({
  userIds: z.array(z.string().uuid()).min(1, 'At least one recipient is required').max(500),
  message: z.string().trim().min(1, 'Message is required').max(1000),
});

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

  async broadcast(
    principal: AuthenticatedUser,
    input: unknown,
  ): Promise<{ sent: number }> {
    if (principal.role !== 'admin') {
      throw forbidden('Only admins can send broadcast announcements');
    }
    const body = broadcastSchema.parse(input);
    const uniqueIds = [...new Set(body.userIds)];
    const now = new Date();
    const batchId = randomUUID();
    let sent = 0;

    for (const userId of uniqueIds) {
      const eventId = `${batchId}:a:${userId.slice(0, 8)}`;
      const created = await this.notifications.create({
        userId,
        eventId,
        eventType: 'announcement',
        message: body.message,
        createdAt: now,
      });
      if (created) sent += 1;
    }

    return { sent };
  }
}
