// Kahpoo's service worker: only notifications. No fetch handler, so the page is never served from a stale cache.
// Pushes carry no content (nothing private passes through Apple's or Google's servers); every push says the same.
self.addEventListener('push', e => {
  const zh = /^zh/i.test(self.navigator.language || '');
  e.waitUntil(self.registration.showNotification(zh ? '卡噗' : 'Kahpoo', {
    body: zh ? '卡噗回覆你了，點開來看看。' : 'Kahpoo replied. Tap to see.',
    icon: '/icon.png', tag: 'reply', renotify: true,
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then(list => list.length ? list[0].focus() : clients.openWindow('/')));
});
