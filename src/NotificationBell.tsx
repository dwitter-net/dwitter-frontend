import React, {
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from 'react';
import { Link } from 'react-router-dom';
import { Dropdown, DropdownMenu, DropdownToggle } from 'reactstrap';
import {
  clearNotifications,
  deleteNotification,
  getNotifications,
  getUnreadNotificationCount,
  markNotificationsRead,
  Notification,
  setDweetFollowed,
} from './api';
import { Context } from './Context';

// Ask for the count again when the tab is looked at, but not more often than this
const RECHECK_AFTER_MS = 60 * 1000;

// What the user did, to go between their name and the dweet the entry opens
export function whatHappened(notification: Notification) {
  switch (notification.kind) {
    case 'comment':
      return 'commented on your dweet';
    case 'mention':
      return 'mentioned you on';
    case 'remix':
      return 'remixed your dweet as';
    case 'followed_comment':
      return 'commented on';
    case 'followed_remix':
      return 'remixed d/' + notification.followed_dweet_id + ' as';
    default:
      return 'did something on';
  }
}

// Awesomes come as a count for the dweet, never with who gave them
export function newAwesomes(count: number) {
  return count + ' new awesome' + (count === 1 ? '' : 's');
}

export function timeAgo(created: string, now: number = Date.now()) {
  const minutes = Math.floor((now - new Date(created).getTime()) / 60000);
  if (minutes < 1) {
    return 'just now';
  }
  if (minutes < 60) {
    return minutes + 'm ago';
  }
  if (minutes < 60 * 24) {
    return Math.floor(minutes / 60) + 'h ago';
  }
  return Math.floor(minutes / (60 * 24)) + 'd ago';
}

// The bell in the header: a badge with the number of unread notifications, and a
// list of the latest ones that opens on a click. A notification is read when it
// is followed or when "Mark all as seen" is used, and gone when it is cleared.
// Shows nothing until the server has answered, so a backend without notifications
// leaves the header as it was.
export const NotificationBell: React.FC = () => {
  const [context] = useContext(Context);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[] | null>(
    null
  );
  // The dweets unfollowed from this list, so that it can be undone
  const [unfollowed, setUnfollowed] = useState<number[]>([]);
  const lastCheck = useRef(0);

  const checkCount = useCallback(() => {
    lastCheck.current = Date.now();
    getUnreadNotificationCount()
      .then((result) => setUnreadCount(result.unread_count))
      .catch(() => {});
  }, []);

  useEffect(() => {
    checkCount();
    const onVisible = () => {
      if (
        document.visibilityState === 'visible' &&
        Date.now() - lastCheck.current > RECHECK_AFTER_MS
      ) {
        checkCount();
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => document.removeEventListener('visibilitychange', onVisible);
  }, [checkCount]);

  // An installed app also shows the number on its icon. Nothing happens in a
  // browser that cannot do that.
  useEffect(() => {
    const badge = navigator as Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    if (!badge.setAppBadge || !badge.clearAppBadge || unreadCount === null) {
      return;
    }
    (unreadCount > 0
      ? badge.setAppBadge(unreadCount)
      : badge.clearAppBadge()
    ).catch(() => {});
    // Logging out takes the bell away, and the number with it
    return () => {
      badge.clearAppBadge!().catch(() => {});
    };
  }, [unreadCount]);

  if (unreadCount === null) {
    return null;
  }

  const load = async () => {
    try {
      const result = await getNotifications();
      setNotifications(result.results);
      setUnreadCount(result.unread_count);
    } catch {
      setNotifications([]);
    }
  };

  const open = () => {
    setIsOpen(true);
    load();
  };

  // Runs a change on the server and shows the list as it is afterwards. The
  // change is made up to the newest notification shown, so that one which
  // arrives meanwhile is not marked or cleared unseen.
  const change = async (action: () => Promise<unknown>) => {
    try {
      await action();
    } catch {}
    await load();
  };
  const newest =
    notifications && notifications.length ? notifications[0].id : 0;

  return (
    <Dropdown
      isOpen={isOpen}
      toggle={() => (isOpen ? setIsOpen(false) : open())}
      className="notification-bell"
      style={{ minWidth: 0 }}
    >
      <DropdownToggle
        aria-label={
          unreadCount > 0
            ? unreadCount + ' unread notifications'
            : 'Notifications'
        }
        style={{ paddingLeft: 12, paddingRight: 12, position: 'relative' }}
      >
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          aria-hidden="true"
        >
          <path d="M18 8a6 6 0 0 0-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
          <path d="M13.7 21a2 2 0 0 1-3.4 0" />
        </svg>
        {unreadCount > 0 && (
          <span className="notification-badge">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </DropdownToggle>
      <DropdownMenu className="right notification-list">
        {notifications === null && (
          <div className="notification-empty">Loading…</div>
        )}
        {notifications !== null && notifications.length > 0 && (
          <div className="notification-actions">
            {unreadCount > 0 && (
              <button
                type="button"
                className="btn btn-link btn-sm"
                onClick={() =>
                  change(() => markNotificationsRead({ upTo: newest }))
                }
              >
                Mark all as seen
              </button>
            )}
            <div style={{ flex: 1 }} />
            <button
              type="button"
              className="btn btn-link btn-sm"
              onClick={() => change(() => clearNotifications(newest))}
            >
              Clear all
            </button>
          </div>
        )}
        {notifications !== null && notifications.length === 0 && (
          <div className="notification-empty">Nothing here</div>
        )}
        {(notifications || []).map((notification) => (
          <div
            key={notification.id}
            className="notification-row"
            style={
              notification.read
                ? {}
                : { borderLeft: '3px solid ' + context.theme.primary }
            }
          >
            <Link
              className="dropdown-item notification-item"
              to={'/d/' + notification.dweet_id}
              onClick={() => {
                setIsOpen(false);
                if (!notification.read) {
                  markNotificationsRead({ id: notification.id })
                    .then((result) => setUnreadCount(result.unread_count))
                    .catch(() => {});
                }
              }}
            >
              {notification.actor ? (
                <img
                  src={notification.actor.avatar}
                  alt=""
                  width={32}
                  height={32}
                  style={{ borderRadius: 16, flexShrink: 0 }}
                />
              ) : (
                <div
                  className="notification-awesome-icon"
                  style={{ color: context.theme.primary }}
                  aria-hidden="true"
                >
                  ★
                </div>
              )}
              <div style={{ minWidth: 0, flex: 1 }}>
                <div>
                  {notification.actor ? (
                    <>
                      <strong>u/{notification.actor.username}</strong>{' '}
                      {whatHappened(notification)}
                    </>
                  ) : (
                    <>
                      <strong>{newAwesomes(notification.awesomes || 1)}</strong>{' '}
                      on your dweet
                    </>
                  )}{' '}
                  d/{notification.dweet_id}
                  <span className="notification-time">
                    {' · '}
                    {timeAgo(notification.created)}
                  </span>
                </div>
                {notification.text && (
                  <div className="notification-text">{notification.text}</div>
                )}
              </div>
            </Link>
            <button
              type="button"
              className="notification-dismiss"
              aria-label="Clear this notification"
              title="Clear"
              onClick={() => change(() => deleteNotification(notification.id))}
            >
              ×
            </button>
            {notification.followed_dweet_id && (
              <div className="notification-follow">
                {unfollowed.includes(notification.followed_dweet_id)
                  ? 'Unfollowed d/' + notification.followed_dweet_id + '. '
                  : ''}
                <button
                  type="button"
                  className="btn btn-link btn-sm"
                  onClick={() => {
                    const dweetId = notification.followed_dweet_id!;
                    const follow = unfollowed.includes(dweetId);
                    setDweetFollowed(dweetId, follow)
                      .then(() =>
                        setUnfollowed(
                          follow
                            ? unfollowed.filter((id) => id !== dweetId)
                            : [...unfollowed, dweetId]
                        )
                      )
                      .catch(() => {});
                  }}
                >
                  {unfollowed.includes(notification.followed_dweet_id)
                    ? 'Undo'
                    : 'Unfollow dweet'}
                </button>
              </div>
            )}
          </div>
        ))}
      </DropdownMenu>
    </Dropdown>
  );
};
