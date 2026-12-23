// Kahpoo's service worker: only notifications. No fetch handler, so the page is never served from a stale cache.
// Pushes carry no content (nothing private passes through Apple's or Google's servers); every push says the same.
// The name is the one this person gave their assistant, which the page leaves in the Cache API (account.js).
self.addEventListener('push', e => {
  const zh = /^zh/i.test(self.navigator.language || '');
  e.waitUntil(caches.open('kahpoo').then(c => c.match('/bot-name')).then(r => r ? r.text() : '').catch(() => '').then(name => {
    const n = name || (zh ? '卡噗' : 'Kahpoo');
    return self.registration.showNotification(n, {
      body: zh ? `${n}回覆你了，點開來看看。` : `${n} replied. Tap to see.`,
      icon: '/icon.png?v=4', tag: 'reply', renotify: true,
    });
  }));
});
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true })
    .then(list => list.length ? list[0].focus() : clients.openWindow('/')));
});
