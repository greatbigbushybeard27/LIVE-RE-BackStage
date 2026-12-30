/* Backstage PWA recovery worker.
 * Network-first while online, cached fallback offline, and scoped cache cleanup.
 */
const CACHE_NAME = 'backstage-pwa-v57';
// Photos from the private regency-photos bucket. Files are named by content
// hash and never change, so a cached copy is always right (and works offline).
const PHOTO_CACHE = 'regency-photos-v1';
// The on-device text reader for "Scan quote" (large, never changes): fetched on
// first use, then kept so scanning works offline.
const OCR_CACHE = 'regency-ocr-v1';
const CORE = [
  './',
  './index.html',
  './sleek-ui.css?v=3',
  './V71.77B-CREW-WORKFLOW.js?v=71.77B3',
  './notification-header.js?v=transparent-header-icons-2-nofreeze',
  './equipment-profiles.js?v=1',
  './timesheet-period-fix-v4.js?v=4',
  './equipment-qr-labels.js?v=3',
  './dry-hire.js?v=4',
  './customer-documents.js?v=1',
  './customer-supplier-directory.js?v=1',
  './enhanced-pay-rates.js?v=71.80',
  './account-approvals.js?v=2',
  './photo-storage.js?v=1',
  './cloud-records.js?v=2',
  './quote-scan.js?v=9',
  './app-tutorials.js?v=3',
  './crew-join.js?v=3',
  './quote-inbox.js?v=10',
  './regency-label-logo-onblack.png',
  './regency-label-logo-onwhite.png',
  './manifest.webmanifest',
  './casual-induction.html',
  './regency-banner.webp',
  './regency-banner-day.webp',
  './regency-app-logo.png',
  './apple-touch-icon.png'
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    await Promise.allSettled(CORE.map(async url => {
      const response = await fetch(new Request(url, { cache: 'reload' }));
      if (response.ok) await cache.put(url, response);
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(key => key.startsWith('backstage-') && key !== CACHE_NAME)
      .map(key => caches.delete(key)));
    await self.clients.claim();
  })());
});

// Network-first so updates arrive straight away, using the browser's normal
// HTTP cache (unchanged files come back as a quick "not modified"), with the
// offline cache as a fallback. The page is served as-is: it loads its own
// feature scripts and styles.
self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.pathname.includes('/storage/v1/object/sign/regency-photos/photos/')) {
    event.respondWith((async () => {
      const cache = await caches.open(PHOTO_CACHE);
      const key = url.origin + url.pathname; // the signed token changes; the file does not
      const hit = await cache.match(key);
      if (hit) return hit;
      const fresh = await fetch(request.url, { mode: 'cors', credentials: 'omit' });
      if (fresh.ok) cache.put(key, fresh.clone()).catch(() => {});
      return fresh;
    })());
    return;
  }
  if (url.origin === self.location.origin && /\/ocr\/(core|lang)\/|\/ocr\/(tesseract|worker)\.min\.js$|\/pdfjs\/pdf(\.worker)?\.min\.js$/.test(url.pathname)) {
    event.respondWith((async () => {
      const cache = await caches.open(OCR_CACHE);
      const hit = await cache.match(url.pathname);
      if (hit) return hit;
      const fresh = await fetch(request.url);
      if (fresh.ok) cache.put(url.pathname, fresh.clone()).catch(() => {});
      return fresh;
    })());
    return;
  }
  if (url.origin !== self.location.origin) return;
  if (url.pathname.includes('/tutorials/')) return;   // videos need range requests: let the browser fetch them directly

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    try {
      const fresh = await fetch(request);
      if (fresh && fresh.ok) cache.put(request, fresh.clone()).catch(() => {});
      return fresh;
    } catch (error) {
      const cached = await caches.match(request) ||
        (request.mode === 'navigate' ? await caches.match('./index.html') || await caches.match('./') : null);
      return cached || Response.error();
    }
  })());
});

self.addEventListener('push', event => {
  let payload = { title: 'Backstage', body: 'You have a new notification.', url: './' };
  try { if (event.data) payload = { ...payload, ...event.data.json() }; }
  catch (e) { try { payload.body = event.data?.text() || payload.body; } catch (_) {} }
  event.waitUntil(self.registration.showNotification(payload.title || 'Backstage', {
    body: payload.body || 'You have a new notification.',
    icon: './regency-app-logo.png',
    badge: './regency-app-logo.png',
    tag: payload.tag || 'backstage-' + Date.now(),
    data: { url: payload.url || './' },
    renotify: false
  }));
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  const target = new URL(event.notification.data?.url || './', self.location.origin).href;
  event.waitUntil((async () => {
    const clientsList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of clientsList) {
      if ('focus' in client) {
        await client.focus();
        if ('navigate' in client) await client.navigate(target);
        return;
      }
    }
    if (self.clients.openWindow) await self.clients.openWindow(target);
  })());
});
