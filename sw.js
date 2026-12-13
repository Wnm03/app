// Service Worker - Keluarga W
// S1818: cache only static app assets; keep navigations fresh when online.
const CACHE_NAME = 'kw-cache-v3321';
const CACHE_PREFIX = 'kw-cache-';
// P1 (S3086): versi build dibaca dari CACHE_NAME; aset JS/CSS ber-?v=<versi aktif> bersifat immutable per build.
const BUILD_VERSION = CACHE_NAME.replace(CACHE_PREFIX + 'v', '');
// S3196: batas tunggu jaringan untuk navigasi sebelum shell cache ditampilkan lebih dulu.
const NAV_NETWORK_TIMEOUT_MS = 3000;
const PRECACHE_URLS = [
  './index.html',
  './app_production.html',
  './styles.css',
  './modern-ui-layer.css',
  './minimal-ui-theme.css',
  './pwa-ui-layer.css',
  './tokens.css',
  './app-bundle-a.min.js',
  './app-bundle-b.min.js',
  './nav-scroll.js',
  './laporan-lengkap.js',
  './sheets-laporan.js',
  './modules/shared/boot-early.js',
  './modules/shared/segmented-control.js',
  './modules/shared/list-clamp.js',
  './modules/shared/bundle-load-guard.js',
  './modules/shared/modal-write.js',
  './manifest.json',
  './icon-192.svg',
  './icon-512.svg',
  './logo-app.svg',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

function isSameOriginStatic(request) {
  if (request.method !== 'GET') return false;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return false;
  const path = url.pathname.toLowerCase();
  return /\.(?:html?|css|js|mjs|json|svg|png|jpe?g|webp|woff2?|ico)$/.test(path);
}

// P1: hanya JS/CSS dengan ?v= persis sama dengan build aktif yang boleh cache-first.
// ?v= lain (halaman lama) atau tanpa ?v= tetap lewat jalur network-first S1930.
function isVersionedCurrentAsset(request) {
  const url = new URL(request.url);
  if (url.search !== '?v=' + BUILD_VERSION) return false;
  return /\.(?:css|m?js)$/.test(url.pathname.toLowerCase());
}

function isNavigation(request) {
  return request.mode === 'navigate' ||
    (request.method === 'GET' && request.headers.get('accept')?.includes('text/html'));
}

self.addEventListener('install', (event) => {
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS).catch(async (err) => {
        // S2897: addAll atomik — satu URL gagal mengosongkan seluruh cache. Isi satu per satu agar sisanya tetap tersedia offline.
        console.warn('[SW] Precache addAll gagal, isi satu per satu:', err);
        await Promise.all(PRECACHE_URLS.map((u) => cache.add(u).catch(() => {})));
      }))
      .catch((err) => console.warn('[SW] Precache gagal:', err))
  );
});

// S3198: hangatkan cache SW untuk modul Shop (lazy, bukan PRECACHE). Muat pertama kali SEBELUM SW mengontrol halaman
// (instal pertama / sesudah hapus data situs) tidak lewat fetch handler di bawah, jadi 22 file Shop tidak masuk cache dan
// Shop gagal saat offline sampai dimuat ulang online. Halaman mengirim daftar URL setelah Shop termuat; SW hanya menerima
// URL same-origin /modules/shop/*.js ber-?v= PERSIS build aktif (immutable per build), satu per satu, yang belum ada di cache.
const WARM_MAX_URLS = 40;
function isWarmableShopUrl(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.search !== '?v=' + BUILD_VERSION) return false;
  return /\/modules\/shop\/[A-Za-z0-9_\-./]+\.js$/.test(url.pathname) && url.pathname.indexOf('..') === -1;
}
async function warmShopCache(urls) {
  try {
    const cache = await caches.open(CACHE_NAME);
    for (const raw of urls.slice(0, WARM_MAX_URLS)) {
      let url;
      try { url = new URL(String(raw), self.location.href); } catch (_e) { continue; }
      if (!isWarmableShopUrl(url)) continue;
      try {
        if (await caches.match(url.href)) continue;
        const response = await fetch(url.href);
        if (response && response.ok) await cache.put(url.href, response);
      } catch (_e) { /* offline/gagal: lewati, dicoba lagi pada pemuatan Shop berikutnya */ }
    }
  } catch (_e) { /* cache tidak tersedia: abaikan */ }
}
self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (!data || data.type !== 'KW_WARM_SHOP' || !Array.isArray(data.urls)) return;
  event.waitUntil(warmShopCache(data.urls));
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys().then(async (keys) => {
      // S2897: jangan hapus cache lama bila cache baru kosong (precache gagal total); biarkan cache lama jadi cadangan offline.
      let baruTerisi = true;
      try { baruTerisi = (await (await caches.open(CACHE_NAME)).keys()).length > 0; } catch (_e) { baruTerisi = true; }
      if (!baruTerisi) return;
      await Promise.all(keys.filter((key) => key.startsWith(CACHE_PREFIX) && key !== CACHE_NAME).map((key) => caches.delete(key)));
    }).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') return;
  const request = event.request;
  if (!isSameOriginStatic(request)) return;

  // HTML navigations should prefer the newest deployed shell while online.
  if (isNavigation(request)) {
    // S3196 (audit buka-pertama): tetap network-first (versi baru tetap diprioritaskan), tetapi kalau jaringan
    // belum menjawab dalam NAV_NETWORK_TIMEOUT_MS dan shell sudah ada di cache, tampilkan cache DULU. Dulu di sinyal
    // lemah app menunggu fetch sampai habis sebelum layar apa pun muncul. Fetch tetap jalan dan mengisi cache,
    // jadi buka berikutnya sudah versi terbaru. Tanpa cache (instal pertama) tetap menunggu jaringan.
    const networkNav = fetch(request).then(async (response) => {
      if (response.ok) {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
        return response;
      }
      // SPA deep-link/reload hardening: a hosting layer may answer an app
      // route with HTTP 404/5xx even though the cached shell is valid.
      if (response.status >= 400) {
        const shell = await caches.match('./index.html');
        if (shell) return shell;
      }
      return response;
    });
    const cachedNav = async () => {
      const cached = await caches.match(event.request);
      if (cached) return cached;
      // S2897: precache tanpa ?v=, halaman meminta ?v=<build>; cadangan abaikan query.
      const loose = await caches.match(event.request, { ignoreSearch: true });
      if (loose) return loose;
      return caches.match('./index.html');
    };
    const offlineResponse = () => {
      return new Response('Offline atau resource tidak tersedia', {
        status: 503,
        statusText: 'Service Unavailable'
      });
    };
    event.respondWith(new Promise((resolve) => {
      let settled = false;
      const done = (r) => { if (settled) return; settled = true; clearTimeout(timer); resolve(r); };
      const timer = setTimeout(() => {
        cachedNav().then((c) => { if (c) done(c); }).catch(() => {});
      }, NAV_NETWORK_TIMEOUT_MS);
      networkNav.then(done).catch(async () => {
        const c = await cachedNav().catch(() => undefined);
        done(c || offlineResponse());
      });
    }));
    return;
  }

  // S1930 — online update hardening: do NOT let an old cached JS/CSS asset
  // survive a deployment that accidentally reuses the same query version.
  // Fetch the newest same-origin static asset first (with HTTP-cache
  // revalidation), then refresh the SW cache. If offline, fall back to the
  // cached copy so the PWA remains usable without a network.
  // P1 (S3086): aset ber-?v= build aktif dilayani dari cache bila ada (tanpa revalidasi
  // 4,1 MB tiap buka). Cache miss jatuh ke jalur network-first di bawah dan mengisi cache.
  const versionedHit = isVersionedCurrentAsset(request)
    ? caches.match(request).catch(() => undefined)
    : Promise.resolve(undefined);

  event.respondWith(versionedHit.then((hit) => hit || fetch(request, { cache: 'no-cache' }).then((response) => {
      if (response.ok) {
        const clone = response.clone();
        caches.open(CACHE_NAME).then((cache) => cache.put(request, clone)).catch(() => {});
      }
      return response;
    }).catch(async () => {
      const cached = await caches.match(request);
      if (cached) return cached;
      // S2897: cadangan abaikan query (?v=) agar aset precache tetap terpakai offline.
      const loose = await caches.match(request, { ignoreSearch: true });
      if (loose) return loose;
      return new Response('Resource tidak tersedia', {
        status: 503,
        statusText: 'Service Unavailable'
      });
    })));
});
