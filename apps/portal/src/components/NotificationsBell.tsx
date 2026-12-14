import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  formatNotificationTime,
  listNotifications,
  markNotificationRead,
  NOTIFICATIONS_CHANGED,
  notifyNotificationsChanged,
  type Notification,
} from '../lib/notifications.js';
import { ApiError } from '../lib/api.js';

function unreadLabel(unread: number): string {
  return unread > 0 ? `Notifications (${unread} unread)` : 'Notifications';
}

/**
 * Header bell: unread badge, a short dropdown, and mark-read. A failed load or
 * mark-read leaves the badge alone instead of crashing the shell
 * (Requirements 6.3, 9.8).
 */
export function NotificationsBell() {
  const [notifications, setNotifications] = useState<Notification[] | null>(null);
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const result = await listNotifications();
      setNotifications(result);
      setError(null);
    } catch (cause) {
      setNotifications((current) => current ?? []);
      if (cause instanceof ApiError && cause.status !== 503) {
        setError(cause.message);
      }
    }
  }, []);

  useEffect(() => {
    void load();
    const onChange = () => void load();
    window.addEventListener(NOTIFICATIONS_CHANGED, onChange);
    return () => window.removeEventListener(NOTIFICATIONS_CHANGED, onChange);
  }, [load]);

  const unread = notifications?.filter((notification) => !notification.read).length ?? 0;

  const onMarkRead = async (notification: Notification) => {
    try {
      const updated = await markNotificationRead(notification.id);
      setNotifications((current) =>
        current?.map((item) => (item.id === updated.id ? updated : item)) ?? current,
      );
      setError(null);
      notifyNotificationsChanged();
    } catch (cause) {
      setError(cause instanceof ApiError ? cause.message : 'Could not update the notification.');
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        aria-label={unreadLabel(unread)}
        aria-expanded={open}
        onClick={() => {
          setOpen((current) => !current);
          void load();
        }}
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-300 bg-white text-slate-600 hover:bg-slate-100"
      >
        <span aria-hidden="true" className="text-base">
          🔔
        </span>
        {unread > 0 && (
          <span
            data-unread={unread}
            className="absolute -right-1 -top-1 inline-flex min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[0.65rem] font-bold leading-4 text-white"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Recent notifications"
          className="absolute right-0 z-20 mt-2 w-80 rounded-xl border border-slate-200 bg-white p-3 shadow-lg"
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-slate-900">Notifications</h2>
            <Link
              to="/notifications"
              className="text-xs font-semibold text-blue-700 hover:underline"
              onClick={() => setOpen(false)}
            >
              View all
            </Link>
          </div>

          {error && (
            <p role="alert" className="mb-2 text-xs text-red-700">
              {error}
            </p>
          )}

          {notifications === null ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : notifications.length === 0 ? (
            <p className="text-sm text-slate-500">No notifications yet.</p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {notifications.slice(0, 5).map((notification) => (
                <li
                  key={notification.id}
                  className={[
                    'rounded-lg border px-2 py-2 text-sm',
                    notification.read
                      ? 'border-slate-100 bg-white text-slate-600'
                      : 'border-blue-100 bg-blue-50 text-slate-800',
                  ].join(' ')}
                >
                  <p className="font-medium">{notification.message}</p>
                  <div className="mt-1 flex items-center justify-between gap-2 text-xs text-slate-500">
                    <span>{formatNotificationTime(notification.created_at)}</span>
                    {!notification.read && (
                      <button
                        type="button"
                        aria-label={`Mark read: ${notification.message}`}
                        onClick={() => void onMarkRead(notification)}
                        className="font-semibold text-blue-700 hover:underline"
                      >
                        Mark read
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
