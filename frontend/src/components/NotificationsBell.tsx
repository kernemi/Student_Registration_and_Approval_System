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
        className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-teal-100 bg-white text-[#134E4A] transition-colors hover:bg-teal-50"
      >
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
          <path strokeLinecap="round" strokeLinejoin="round" d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75V9a6 6 0 10-12 0v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0" />
        </svg>
        {unread > 0 && (
          <span
            data-unread={unread}
            className="absolute -right-1 -top-1 inline-flex min-w-5 items-center justify-center rounded-full bg-[#0D9488] px-1 text-[0.65rem] font-bold leading-5 text-white ring-2 ring-white"
          >
            {unread > 9 ? '9+' : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="region"
          aria-label="Recent notifications"
          className="absolute right-0 z-20 mt-2 w-80 rounded-2xl border border-teal-100 bg-white p-3 shadow-[0_12px_32px_rgba(19,78,74,0.12)]"
        >
          <div className="mb-2 flex items-center justify-between">
            <h2 className="text-sm font-bold text-[#1F2937]">Notifications</h2>
            <Link
              to="/notifications"
              className="text-xs font-semibold text-[#0D9488] hover:underline"
              onClick={() => setOpen(false)}
            >
              View all
            </Link>
          </div>

          {error && <p role="alert" className="mb-2 text-xs text-red-700">{error}</p>}

          {notifications === null ? (
            <p className="text-sm text-slate-500">Loading...</p>
          ) : notifications.length === 0 ? (
            <p className="text-sm text-slate-500">No notifications yet.</p>
          ) : (
            <ul className="max-h-72 space-y-2 overflow-y-auto">
              {notifications.slice(0, 5).map((notification) => (
                <li
                  key={notification.id}
                  className={[
                    'rounded-xl border px-3 py-2 text-sm',
                    notification.read
                      ? 'border-slate-100 bg-white text-slate-600'
                      : 'border-teal-100 bg-[#F0FDFA] text-[#1F2937]',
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
                        className="font-semibold text-[#0D9488] hover:underline"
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
