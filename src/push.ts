import { subscribeToPush, unsubscribeFromPush } from './api';

// Push notifications of the browser: asking for them, and stopping them.
// Nothing here runs until the user switches them on in the settings, which is
// also the only place where the browser's permission question is asked.

const SERVICE_WORKER = '/push-sw.js';

export function pushSupported() {
  return (
    'serviceWorker' in navigator &&
    'PushManager' in window &&
    'Notification' in window
  );
}

// True when the user has told the browser to block notifications from the site
export function pushBlocked() {
  return pushSupported() && Notification.permission === 'denied';
}

// The subscription of this browser, when it has one
export async function pushSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) {
    return null;
  }
  const registration =
    await navigator.serviceWorker.getRegistration(SERVICE_WORKER);
  return registration ? registration.pushManager.getSubscription() : null;
}

function keyBytes(key: string) {
  const base64 = (key + '='.repeat((4 - (key.length % 4)) % 4))
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  return Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
}

// Thrown when the user, or the browser for them, says no to notifications
export class PushNotAllowed extends Error {}

const SUBSCRIBE_ATTEMPTS = 4;

// Subscribing can fail the first few times while the browser is still setting
// up its connection to the push service, so it is tried again after a pause.
async function subscribe(
  registration: ServiceWorkerRegistration,
  publicKey: string
) {
  const options = {
    userVisibleOnly: true,
    applicationServerKey: keyBytes(publicKey),
  };
  for (let attempt = 1; ; attempt++) {
    try {
      return await registration.pushManager.subscribe(options);
    } catch (error) {
      console.warn('Subscribing to push notifications failed', error);
      if (attempt === SUBSCRIBE_ATTEMPTS) {
        throw error;
      }
      // A subscription made for another server key may be in the way
      const old = await registration.pushManager.getSubscription();
      if (old) {
        await old.unsubscribe();
      }
      await new Promise((resolve) => setTimeout(resolve, attempt * 1000));
    }
  }
}

// Asks the browser for permission, subscribes it and tells the server.
// Throws PushNotAllowed when the answer is no.
export async function enablePush(publicKey: string) {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new PushNotAllowed();
  }
  await navigator.serviceWorker.register(SERVICE_WORKER);
  // Resolves once the service worker is active, which subscribing needs
  const registration = await navigator.serviceWorker.ready;
  const subscription = await subscribe(registration, publicKey);
  await subscribeToPush(subscription.toJSON());
}

// Tells the server again about the subscription this browser already has, in
// case the server lost it or it belonged to another account
export async function refreshPush(subscription: PushSubscription) {
  await subscribeToPush(subscription.toJSON());
}

export async function disablePush() {
  const subscription = await pushSubscription();
  if (!subscription) {
    return;
  }
  try {
    await unsubscribeFromPush(subscription.endpoint);
  } catch {}
  await subscription.unsubscribe();
}
