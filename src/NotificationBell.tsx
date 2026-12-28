import React, { useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Dropdown, DropdownMenu, DropdownToggle } from 'reactstrap';
import {
  getNotifications,
  getUnreadNotificationCount,
  markNotificationsRead,
  Notification,
} from './api';
import { Context } from './Context';

// Ask for the count again when the tab is looked at, but not more often than this
const RECHECK_AFTER_MS = 60 * 1000;

const whatHappened: { [kind: string]: string } = {
  comment: 'commented on your dweet',
  mention: 'mentioned you on',
  remix: 'remixed your dweet as',
};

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
// list of the latest ones that opens on a click. Opening the list marks them read.
// Shows nothing until the server has answered, so a backend without notifications
// leaves the header as it was.
export const NotificationBell: React.FC = () => {
  const [context] = useContext(Context);
  const [unreadCount, setUnreadCount] = useState<number | null>(null);
  const [isOpen, setIsOpen] = useState(false);
  const [notifications, setNotifications] = useState<Notification[] | null>(
    null
  );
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

  if (unreadCount === null) {
    return null;
  }

  const open = async () => {
    setIsOpen(true);
    try {
      const result = await getNotifications();
      // Kept as they were, so the ones that are new stay marked while the list is open
      setNotifications(result.results);
      setUnreadCount(result.unread_count);
      if (result.unread_count > 0 && result.results.length > 0) {
        // Up to the newest one shown: one that arrives meanwhile stays unread
        const marked = await markNotificationsRead(result.results[0].id);
        setUnreadCount(marked.unread_count);
      }
    } catch {
      setNotifications([]);
    }
  };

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
        {notifications !== null && notifications.length === 0 && (
          <div className="notification-empty">
            Nothing yet. You'll see it here when someone comments on, remixes
            or mentions you on a dweet.
          </div>
        )}
        {(notifications || []).map((notification) => (
          <Link
            key={notification.id}
            className="dropdown-item notification-item"
            to={'/d/' + notification.dweet_id}
            onClick={() => setIsOpen(false)}
            style={
              notification.read
                ? {}
                : { borderLeft: '3px solid ' + context.theme.primary }
            }
          >
            <img
              src={notification.actor.avatar}
              alt=""
              width={32}
              height={32}
              style={{ borderRadius: 16, flexShrink: 0 }}
            />
            <div style={{ minWidth: 0, flex: 1 }}>
              <div>
                <strong>u/{notification.actor.username}</strong>{' '}
                {whatHappened[notification.kind] || 'did something on'} d/
                {notification.dweet_id}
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
        ))}
      </DropdownMenu>
    </Dropdown>
  );
};
