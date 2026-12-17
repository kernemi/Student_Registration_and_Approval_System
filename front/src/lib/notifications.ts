// Notification API types/calls. Field names mirror
// contracts/openapi/openapi.yaml (snake_case).
import { api } from './api.js';

export type NotificationEventType = 'payment.completed' | 'application.reviewed';

export interface Notification {
  id: string;
  user_id: string;
  event_id: string;
  event_type: NotificationEventType;
  message: string;
  read: boolean;
  created_at: string;
}

export function listNotifications(): Promise<Notification[]> {
  return api.get<Notification[]>('/api/notifications');
}

export function markNotificationRead(id: string, read = true): Promise<Notification> {
  return api.patch<Notification>(`/api/notifications/${encodeURIComponent(id)}`, { read });
}

/** Fired after a mark-read so the header bell refreshes without a reload. */
export const NOTIFICATIONS_CHANGED = 'uniflow:notifications-changed';

export function notifyNotificationsChanged(): void {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new Event(NOTIFICATIONS_CHANGED));
  }
}

export function formatNotificationTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
}
