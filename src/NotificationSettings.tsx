import React, { useContext, useEffect, useState } from 'react';
import {
  getNotificationSettings,
  NotificationEmail,
  NotificationSettings as Settings,
  changeNotificationSettings,
  Newsletter,
  setAwesomeNotifications,
  setNotificationEmail,
} from './api';
import { Context } from './Context';
import {
  disablePush,
  enablePush,
  PushNotAllowed,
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
  const [sentAgain, setSentAgain] = useState(false);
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
  const wantsMail =
    settings.email !== 'none' || (settings.newsletter || 'none') !== 'none';

  const change = async (
    action: () => Promise<void>,
    failure: string | ((error: unknown) => string)
  ) => {
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (error) {
      setError(typeof failure === 'string' ? failure : failure(error));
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

  const confirmNote = wantsMail && hasEmail && !settings.email_confirmed && (
    <div className="mb-3" id="notify-email-unconfirmed">
      No emails are sent yet. We sent you an email with a link to confirm that
      the address is yours.{' '}
      <button
        className="btn btn-link p-0 align-baseline"
        disabled={busy}
        onClick={() => {
          // Saving a choice of emails again sends the email again
          const again =
            settings.email !== 'none'
              ? { email: settings.email }
              : { newsletter: settings.newsletter };
          change(async () => {
            setSettings(await changeNotificationSettings(again));
            setSentAgain(true);
          }, 'Could not send the email. Please try again.');
        }}
      >
        Send it again
      </button>
      {sentAgain && (
        <span className="text-muted">
          {' '}
          Sent, unless one went out in the last hour.
        </span>
      )}
    </div>
  );

  return (
    <div className="card p-3 mt-3">
      <div style={{ fontWeight: 'bold', marginBottom: 16 }}>Notifications</div>

      <div className="notification-settings-group">
        Your dweets and mentions
      </div>
      <p>
        The bell at the top of the page shows when someone comments on, remixes
        or mentions you on a dweet. You can also be told by email or with push
        notifications.
      </p>

      {settings.awesomes !== undefined && (
        <div className="custom-control custom-checkbox mb-3">
          <input
            className="custom-control-input"
            type="checkbox"
            id="notify-awesomes"
            checked={settings.awesomes}
            disabled={busy}
            onChange={(e) => {
              const on = e.target.checked;
              change(
                async () => setSettings(await setAwesomeNotifications(on)),
                'Could not save the setting. Please try again.'
              );
            }}
          />
          <label className="custom-control-label" htmlFor="notify-awesomes">
            Tell me about awesomes on my dweets
            <div className="text-muted small">
              One notification per dweet, with how many it gained.
            </div>
          </label>
        </div>
      )}

      <div className="form-group mb-3">
        <label htmlFor="notify-email">By email</label>
        <select
          className="custom-select notification-email-choice"
          id="notify-email"
          style={{ maxWidth: 260, display: 'block' }}
          value={settings.email}
          disabled={busy || !hasEmail}
          onChange={(e) => {
            const choice = e.target.value as NotificationEmail;
            change(
              async () => setSettings(await setNotificationEmail(choice)),
              'Could not save the setting. Please try again.'
            );
          }}
        >
          <option value="none">Never</option>
          <option value="instantly">Right away</option>
          <option value="daily">Once a day</option>
          <option value="weekly">Once a week</option>
        </select>
        <div className="text-muted small mt-1">
          {hasEmail
            ? 'Sent to ' +
              (email || 'the email address of your account') +
              ', only when there is something new.'
            : 'Set an email address first.'}
        </div>
      </div>
      {settings.email !== 'none' && confirmNote}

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
                  ? (error) =>
                      error instanceof PushNotAllowed
                        ? 'Push notifications were not switched on. The browser has to allow them.'
                        : 'Could not set up push notifications in this browser. Please try again.'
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

      {settings.newsletter !== undefined && (
        <div className="notification-settings-group notification-settings-next">
          New dweets from everyone
        </div>
      )}

      {settings.newsletter !== undefined && (
        <div className="form-group mb-3">
          <label htmlFor="notify-newsletter">
            Newsletter with the top new dweets
          </label>
          <select
            className="custom-select notification-email-choice"
            id="notify-newsletter"
            style={{ maxWidth: 260, display: 'block' }}
            value={settings.newsletter}
            disabled={busy || !hasEmail}
            onChange={(e) => {
              const newsletter = e.target.value as Newsletter;
              change(
                async () =>
                  setSettings(await changeNotificationSettings({ newsletter })),
                'Could not save the setting. Please try again.'
              );
            }}
          >
            <option value="none">Never</option>
            <option value="daily">Every day</option>
            <option value="weekly">Every week</option>
            <option value="monthly">Every month</option>
          </select>
          <div className="text-muted small mt-1">
            {hasEmail
              ? 'An email with links to the 20 most awesomed new dweets.'
              : 'Set an email address first.'}
          </div>
        </div>
      )}
      {settings.email === 'none' && confirmNote}

      {settings.push_public_key &&
        push &&
        settings.new_dweets_push !== undefined && (
          <div className="custom-control custom-checkbox">
            <input
              className="custom-control-input"
              type="checkbox"
              id="notify-new-dweets"
              checked={settings.new_dweets_push}
              disabled={busy}
              onChange={(e) => {
                const on = e.target.checked;
                change(
                  async () =>
                    setSettings(
                      await changeNotificationSettings({ new_dweets_push: on })
                    ),
                  'Could not save the setting. Please try again.'
                );
              }}
            />
            <label className="custom-control-label" htmlFor="notify-new-dweets">
              A push notification for every new dweet
              <div className="text-muted small">
                On every device where you switched push notifications on. Not
                available by email.
              </div>
            </label>
          </div>
        )}

      {error && <div className="text-danger mt-3">{error}</div>}
    </div>
  );
};
