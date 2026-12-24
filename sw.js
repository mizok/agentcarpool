// Kahpoo's service worker: notifications, and the page for when there's no connection.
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

// ---------- offline: the page and its own code, as one version ----------
// The server puts SHELL_VERSION and SHELL (the page's own files) at the top of this file, so any change to them is a
// new service worker. Online, the page always comes from the server and an update reaches phones at once; with no
// connection the last complete version opens, its code from that same version. Nothing personal is kept here:
// /api, /files, the invite link and anything with a query beyond the version are left alone.
const SHELL_CACHE = 'shell-' + SHELL_VERSION;
self.addEventListener('install', e => {
  // all or nothing: if any file fails, this version isn't installed and the last complete one stays
  e.waitUntil(caches.open(SHELL_CACHE)
    .then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' }))))
    .catch(err => caches.delete(SHELL_CACHE).then(() => { throw err; }))
    .then(() => self.skipWaiting()));  // safe: a page already open has all its code; it only matters for the next one
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('shell-') && k !== SHELL_CACHE).map(k => caches.delete(k))))  // never 'kahpoo' (the name)
    .then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin) return;
  if (r.mode === 'navigate') {
    if (u.pathname !== '/' || u.search) return;
    // the server first; no answer within 6 s (a tunnel that's down can hang), none at all, or an error page from
    // the tunnel (502/503): the kept page
    const kept = () => caches.open(SHELL_CACHE).then(c => c.match('/'));
    e.respondWith(new Promise(resolve => {
      let done = false;
      const fallback = () => kept().then(hit => { if (!done) { done = true; resolve(hit || Response.error()); } });
      const t = setTimeout(fallback, 6000);
      fetch(r).then(res => {
        clearTimeout(t);
        if (res.ok) { if (!done) { done = true; resolve(res); } }
        else kept().then(hit => { if (!done) { done = true; resolve(hit || res); } });
      }, () => { clearTimeout(t); fallback(); });
    }));
    return;
  }
  if (SHELL.includes(u.pathname + u.search)) e.respondWith(caches.match(r, { cacheName: SHELL_CACHE }).then(hit => hit || fetch(r)));
});
