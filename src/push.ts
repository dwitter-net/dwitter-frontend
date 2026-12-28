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

// Asks the browser for permission, subscribes it and tells the server.
// Throws when the user says no.
export async function enablePush(publicKey: string) {
  if ((await Notification.requestPermission()) !== 'granted') {
    throw new Error('Notifications were not allowed');
  }
  const registration = await navigator.serviceWorker.register(SERVICE_WORKER);
  await navigator.serviceWorker.ready;
  const options = {
    userVisibleOnly: true,
    applicationServerKey: keyBytes(publicKey),
  };
  let subscription: PushSubscription;
  try {
    subscription = await registration.pushManager.subscribe(options);
  } catch (error) {
    // A subscription made for another server key is in the way
    const old = await registration.pushManager.getSubscription();
    if (!old) {
      throw error;
    }
    await old.unsubscribe();
    subscription = await registration.pushManager.subscribe(options);
  }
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
