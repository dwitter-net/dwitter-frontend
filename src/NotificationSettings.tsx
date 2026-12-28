import React, { useContext, useEffect, useState } from 'react';
import {
  getNotificationSettings,
  NotificationSettings as Settings,
  setEmailDigest,
} from './api';
import { Context } from './Context';
import {
  disablePush,
  enablePush,
  pushBlocked,
  pushSubscription,
  pushSupported,
  refreshPush,
} from './push';

// The card on the settings page where a user chooses to also get their
// notifications by email or as push notifications. Both are off until chosen
// here. Shows nothing when the server has no notification settings.
export const NotificationSettings: React.FC = () => {
  const [context] = useContext(Context);
  const [settings, setSettings] = useState<Settings | null>(null);
  const [push, setPush] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const email = context.user?.email;
  // The server knows best; the page may have a newer address than it had then
  const hasEmail = !!email || !!settings?.has_email;

  useEffect(() => {
    getNotificationSettings()
      .then(setSettings)
      .catch(() => {});
    pushSubscription()
      .then((subscription) => {
        if (subscription && Notification.permission === 'granted') {
          setPush(true);
          refreshPush(subscription).catch(() => {});
        }
      })
      .catch(() => {});
  }, []);

  if (!settings) {
    return null;
  }

  const change = async (action: () => Promise<void>, failure: string) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch {
      setError(failure);
    } finally {
      setBusy(false);
    }
  };

  let pushNote = 'On this device, also when Dwitter is not open.';
  if (!pushSupported()) {
    pushNote =
      'This browser does not support push notifications. On an iPhone or ' +
      'iPad, add Dwitter to the Home Screen first and open it from there.';
  } else if (pushBlocked()) {
    pushNote =
      'Notifications from Dwitter are blocked in the settings of this browser.';
  }

  return (
    <div className="card p-3 mt-3">
      <div style={{ fontWeight: 'bold', marginBottom: 16 }}>Notifications</div>
      <p>
        The bell at the top of the page shows when someone comments on, remixes
        or mentions you on a dweet. You can also be told:
      </p>

      <div className="custom-control custom-checkbox mb-3">
        <input
          className="custom-control-input"
          type="checkbox"
          id="notify-email"
          checked={settings.email_digest}
          disabled={busy || !hasEmail}
          onChange={(e) => {
            const on = e.target.checked;
            change(
              async () => setSettings(await setEmailDigest(on)),
              'Could not save the setting. Please try again.'
            );
          }}
        />
        <label className="custom-control-label" htmlFor="notify-email">
          By email, at most once a day
          <div className="text-muted small">
            {hasEmail
              ? 'Sent to ' +
                (email || 'the email address of your account') +
                ', only when there is something new.'
              : 'Set an email address first.'}
          </div>
        </label>
      </div>

      {settings.push_public_key && (
        <div className="custom-control custom-checkbox">
          <input
            className="custom-control-input"
            type="checkbox"
            id="notify-push"
            checked={push}
            disabled={busy || !pushSupported() || pushBlocked()}
            onChange={(e) => {
              const on = e.target.checked;
              const key = settings.push_public_key!;
              change(
                async () => {
                  await (on ? enablePush(key) : disablePush());
                  setPush(on);
                },
                on
                  ? 'Push notifications were not switched on. The browser has to allow them.'
                  : 'Could not switch push notifications off. Please try again.'
              );
            }}
          />
          <label className="custom-control-label" htmlFor="notify-push">
            As push notifications in this browser
            <div className="text-muted small">{pushNote}</div>
          </label>
        </div>
      )}

      {error && <div className="text-danger mt-3">{error}</div>}
    </div>
  );
};
