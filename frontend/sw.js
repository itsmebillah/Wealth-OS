const WEALTH_OS_CACHE = 'wealth-os-shell-v14-local-supabase-client';
const SHELL_ASSETS = [
  './',
  './index.html',
  './css/styles.css',
  './js/config.js',
  './js/vendor/supabase.js',
  './js/asset-ranking.js',
  './js/supabase.js',
  './js/financial-accounts.service.js',
  './js/contracts.service.js',
  './js/investments.service.js',
  './js/valuations.service.js',
  './js/number-format.service.js',
  './js/performance.service.js',
  './js/portfolio.service.js',
  './js/analytics.service.js',
  './js/assets.service.js',
  './js/transactions.service.js',
  './js/recurring.service.js',
  './js/budget.service.js',
  './js/search.service.js',
  './js/utils.js',
  './js/app.js',
  './js/search.js',
  './js/native-notifications.js',
  './js/notifications.js',
  './js/documents.js',
  './js/pwa-install.js',
  './manifest.webmanifest'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(WEALTH_OS_CACHE)
      .then(cache => cache.addAll(SHELL_ASSETS))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(key => key !== WEALTH_OS_CACHE).map(key => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  const requestUrl = new URL(request.url);

  if(request.method !== 'GET' || requestUrl.origin !== self.location.origin) return;

  if(request.mode === 'navigate') {
    event.respondWith(
      fetch(request).catch(() => caches.match('./index.html'))
    );
    return;
  }

  if(['script', 'style', 'worker'].includes(request.destination) || request.destination === '') {
    event.respondWith(
      fetch(request)
        .then(response => {
          const copy = response.clone();
          caches.open(WEALTH_OS_CACHE).then(cache => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then(cached => cached || fetch(request))
  );
});

self.addEventListener('message', event => {
  if(!event.data || event.data.type !== 'WEALTH_OS_SHOW_NOTIFICATION') return;
  const notification = event.data.notification || {};
  if(!notification.id || !notification.title) return;
  event.waitUntil(self.registration.showNotification(notification.title, notification.options || {}));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const notification = event.notification.data || {};
  const route = new URL('./', self.registration.scope);
  route.searchParams.set('notification', notification.id || 'native');
  route.searchParams.set('actionType', notification.actionType || 'page');
  route.searchParams.set('targetId', notification.targetId || notification.fallbackPage || 'notifications');
  if(notification.fallbackPage) route.searchParams.set('fallbackPage', notification.fallbackPage);
  if(notification.periodType) route.searchParams.set('periodType', notification.periodType);

  event.waitUntil(clients.matchAll({ type: 'window', includeUncontrolled: true }).then(windowClients => {
    const existing = windowClients.find(client => 'focus' in client);
    if(existing) {
      existing.postMessage({ type: 'WEALTH_OS_NOTIFICATION_CLICK', notification });
      return existing.focus();
    }
    return clients.openWindow(route.href);
  }));
});
