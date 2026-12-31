// Shows the notifications that the site sends about new auction servers.
// It handles nothing else, so pages load exactly as without it.

/* global clients, registration -- a service worker has these */
addEventListener('push', (event) => {
  const message = event.data?.json() ?? {};

  event.waitUntil(
    registration.showNotification(message.title ?? 'Hetzstats', {
      body: message.body ?? '',
      data: { url: message.url ?? '/auction' },
      tag: message.tag,
    }),
  );
});

addEventListener('notificationclick', (event) => {
  event.notification.close();
  event.waitUntil(clients.openWindow(event.notification.data.url));
});
