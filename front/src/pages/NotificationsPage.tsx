import { useCallback, useEffect, useState } from 'react';
import {
  formatNotificationTime,
  listNotifications,
  markNotificationRead,
  notifyNotificationsChanged,
  type Notification,
} from '../lib/notifications.js';
import { ApiError } from '../lib/api.js';
import { Button } from '../design-system/index.js';

const eventLabels: Record<Notification['event_type'], string> = {
  'payment.completed': 'Payment',
  'application.reviewed': 'Review',
};

/**
 * Full notification list for both roles: newest first, with an unread filter
 * and per-row mark-read (Requirements 6.3, 6.4, 6.5).
 */
export function NotificationsPage() {
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setNotifications(await listNotifications());
      setError(null);
    } catch (cause) {
      setNotifications((current) => current ?? []);
      setError(
        cause instanceof ApiError ? cause.message : 'Could not load your notifications.',
      );
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const onMarkRead = async (notification: Notification) => {
    setBusyId(notification.id);
    try {
      const updated = await markNotificationRead(notification.id);
      setNotifications(
        (current) =>
          current?.map((item) => (item.id === updated.id ? updated : item)) ?? current,
      );
      setError(null);
      notifyNotificationsChanged();
    } catch (cause) {
      setError(
        cause instanceof ApiError ? cause.message : 'Could not update the notification.',
      );
    } finally {
      setBusyId(null);
    }
  };

  const unread = notifications?.filter((notification) => !notification.read).length ?? 0;

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-[#1F2937]">Notifications</h1>
          <p className="text-sm text-slate-600">
            {unread > 0
              ? `${unread} unread of ${notifications?.length ?? 0}`
              : 'You are all caught up.'}
          </p>
        </div>
        <Button variant="secondary" onClick={() => void load()}>
          Refresh
        </Button>
      </div>

      {error && (
        <p role="alert" className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
          {error}
        </p>
      )}

      {notifications === null ? (
        <p className="text-sm text-slate-500">Loading your notifications…</p>
      ) : notifications.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-500">
          No notifications yet. You will be notified when an application is reviewed or a
          payment is received.
        </div>
      ) : (
        <ul className="space-y-2">
          {notifications.map((notification) => (
            <li
              key={notification.id}
              data-read={notification.read}
              className={[
                'flex flex-wrap items-start justify-between gap-3 rounded-xl border px-4 py-3',
                notification.read
                  ? 'border-teal-100/80 bg-white'
                  : 'border-teal-200 bg-teal-50',
              ].join(' ')}
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full bg-slate-900 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-white">
                    {eventLabels[notification.event_type]}
                  </span>
                  {!notification.read && (
                    <span className="rounded-full bg-red-600 px-2 py-0.5 text-[0.65rem] font-bold uppercase tracking-wide text-white">
                      Unread
                    </span>
                  )}
                </div>
                <p className="mt-1 font-medium text-[#1F2937]">{notification.message}</p>
                <p className="mt-1 text-xs text-slate-500">
                  {formatNotificationTime(notification.created_at)}
                </p>
              </div>
              {!notification.read && (
                <Button
                  variant="secondary"
                  loading={busyId === notification.id}
                  aria-label={`Mark read: ${notification.message}`}
                  onClick={() => void onMarkRead(notification)}
                >
                  Mark read
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}


