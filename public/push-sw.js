// The service worker for push notifications. It is registered only when a
// user switches push notifications on in their settings. It shows what the
// server sends and opens the dweet when the notification is clicked. It has
// no fetch handler: it does not cache or change any request of the site.

self.addEventListener('push', (event) => {
  let message = {};
  try {
    message = event.data ? event.data.json() : {};
  } catch (error) {}
  // Something for the bell: mark the icon of an installed app. The app puts
  // the exact number there when it is opened. A push about a new dweet is not
  // in the bell, so it leaves the icon alone.
  const forTheBell = String(message.tag || '').startsWith('notification-');
  const marked =
    forTheBell && self.navigator.setAppBadge
      ? self.navigator.setAppBadge().catch(() => {})
      : Promise.resolve();
  event.waitUntil(
    Promise.all([
      marked,
      self.registration.showNotification(message.title || 'Dwitter', {
        body: message.body || '',
        tag: message.tag,
        icon: '/favicon-light/android-chrome-192x192.png',
        data: { url: message.url || '/' },
      }),
    ])
  );
});

self.addEventListener('notificationclick', (event) => {
  event.notification.close();
  const url = new URL(
    (event.notification.data && event.notification.data.url) || '/',
    self.location.origin
  );
  // Only ever open pages of this site
  const target = url.origin === self.location.origin ? url.href : '/';
  event.waitUntil(
    self.clients
      .matchAll({ type: 'window', includeUncontrolled: true })
      .then((windows) => {
        for (const client of windows) {
          if ('navigate' in client && 'focus' in client) {
            return client.navigate(target).then((c) => (c || client).focus());
          }
        }
        return self.clients.openWindow(target);
      })
      .catch(() => self.clients.openWindow(target))
  );
});
