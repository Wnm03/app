// Service Worker - Keluarga W
// S1818: cache only static app assets; keep navigations fresh when online.
const CACHE_NAME = 'kw-cache-v3561';
const CACHE_PREFIX = 'kw-cache-';
// P1 (S3086): versi build dibaca dari CACHE_NAME; aset JS/CSS ber-?v=<versi aktif> bersifat immutable per build.
const BUILD_VERSION = CACHE_NAME.replace(CACHE_PREFIX + 'v', '');
// S3196: batas tunggu jaringan untuk navigasi sebelum shell cache ditampilkan lebih dulu.
const NAV_NETWORK_TIMEOUT_MS = 3000;
// S3368: halaman cadangan bila navigasi gagal TOTAL (offline dan shell tidak ada di cache, mis. cache dibuang browser).
const OFFLINE_URL = './offline.html';
// S3368: cache runtime untuk pustaka CDN BERVERSI-PIN (jsPDF, html2canvas, XLSX, ZXing, pdf.js, Tesseract). Sengaja TIDAK
// ikut CACHE_NAME: pustaka pin tidak berubah antar build app, jadi tidak perlu diunduh ulang (Tesseract ~MB) tiap rilis.
// Prefiks 'kw-runtime-' berbeda dari 'kw-cache-' agar pembersihan cache lama saat aktivasi tidak menyentuhnya.
const RUNTIME_CACHE = 'kw-runtime-v1';
const RUNTIME_PREFIX = 'kw-runtime-';
const RUNTIME_MAX_ENTRIES = 24;
const RUNTIME_MAX_ENTRY_BYTES = 24 * 1024 * 1024;
// Hanya URL ber-versi PERSIS yang dipakai app (lihat boot-early.js). Versi lain/host lain/GSI (tanpa versi) TIDAK disentuh.
const RUNTIME_CDN_ALLOW = [
  /^https:\/\/cdnjs\.cloudflare\.com\/ajax\/libs\/(?:jspdf\/2\.5\.1|html2canvas\/1\.4\.1|xlsx\/0\.18\.5)\/[A-Za-z0-9_\-./]+\.js$/,
  /^https:\/\/cdn\.jsdelivr\.net\/npm\/(?:tesseract\.js@v?5\.1\.1|tesseract\.js-core@v?5\.\d+\.\d+|@zxing\/library@0\.21\.3|pdfjs-dist@3\.11\.174)\/[A-Za-z0-9_\-./]+\.(?:js|wasm)$/,
  // Data bahasa Tesseract (createWorker('eng') memakai langPath bawaan). Dua salinan (IndexedDB milik tesseract.js + ini) sengaja:
  // jalur offline tidak bergantung pada perilaku internal pustaka.
  /^https:\/\/tessdata\.projectnaptha\.com\/4\.0\.0\/[a-z]{3}(?:_[a-z]+)?\.traineddata(?:\.gz)?$/
];
const PRECACHE_URLS = [
  './index.html',
  './offline.html',
  './app_production.html',
  './app.css',
  './app-bundle-a.min.js',
  './app-bundle-b.min.js',
  './modules/finance/financial-audit-engine.js',
  './modules/finance/financial-audit-annotations.js',
  './modules/finance/financial-audit-presenter.js',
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
// S3396: JS/CSS diprecache dengan URL yang sama dengan yang diminta halaman (?v=build). Tanpa ini bundel diunduh dua
// kali saat pasang/naik versi, dan salinan tanpa ?v tidak pernah cocok dengan permintaan halaman saat online.
PRECACHE_URLS.forEach((u, i) => { if (/\.(js|css)$/.test(u)) PRECACHE_URLS[i] = `${u}?v=${BUILD_VERSION}`; });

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

function isRuntimeCdnUrl(href) {
  const h = String(href);
  return h.indexOf('..') === -1 && RUNTIME_CDN_ALLOW.some((re) => re.test(h));
}

// S3368: simpan respons CDN ber-versi-pin ke RUNTIME_CACHE (batas ukuran per entri + jumlah entri, FIFO).
async function runtimePut(href, response) {
  try {
    if (!response || !response.ok || (response.type !== 'cors' && response.type !== 'basic')) return false;
    const blob = await response.clone().blob();
    if (blob.size === 0 || blob.size > RUNTIME_MAX_ENTRY_BYTES) return false;
    const cache = await caches.open(RUNTIME_CACHE);
    await cache.put(href, response);
    const keys = await cache.keys();
    for (let i = 0; i < keys.length - RUNTIME_MAX_ENTRIES; i++) await cache.delete(keys[i]);
    return true;
  } catch (_e) { return false; }
}
// Selalu ambil dengan mode cors (respons opaque memakan kuota besar dan tidak bisa dicek ukurannya); bila CDN tidak
// mengirim CORS, jatuh ke permintaan asli tanpa menyimpannya.
async function runtimeFetch(request) {
  try {
    const response = await fetch(request.url, { mode: 'cors', credentials: 'omit' });
    return response;
  } catch (_e) { return fetch(request); }
}
async function runtimeCacheFirst(event) {
  const request = event.request;
  try {
    const cache = await caches.open(RUNTIME_CACHE);
    const hit = await cache.match(request.url);
    if (hit) return hit;
  } catch (_e) { /* cache tidak tersedia: lanjut jaringan */ }
  const response = await runtimeFetch(request);
  if (response && response.ok) event.waitUntil(runtimePut(request.url, response.clone()));
  return response;
}
async function warmRuntimeCache(urls) {
  try {
    const cache = await caches.open(RUNTIME_CACHE);
    for (const raw of urls.slice(0, 8)) {
      const href = String(raw);
      if (!isRuntimeCdnUrl(href)) continue;
      try {
        if (await cache.match(href)) continue;
        const response = await fetch(href, { mode: 'cors', credentials: 'omit' });
        await runtimePut(href, response);
      } catch (_e) { /* offline/CDN gagal: dicoba lagi pada boot berikutnya */ }
    }
  } catch (_e) { /* cache tidak tersedia: abaikan */ }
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
// S3368: warm SEMUA grup fitur lazy (kendaraan/katalog, Honda PDF, Data Health, Laporan, Shop PDF, Renovasi, Sewa Kios, BI)
// supaya tersedia offline tanpa harus dibuka online dulu. Halaman mengirim daftar URL saat idle setelah boot. Hanya JS
// same-origin di root/modules/ dalam scope SW, query kosong atau ?v=<angka> (build aktif atau penanda lama seperti ?v=1568).
// Kunci cache = URL persis seperti yang diminta halaman, jadi muat lazy berikutnya (online maupun offline) kena cache.
const WARM_FEATURE_MAX_URLS = 90;
const WARM_FEATURE_CONCURRENCY = 4;
function isWarmableFeatureUrl(url) {
  if (url.origin !== self.location.origin) return false;
  if (url.search && !/^\?v=\d{1,8}$/.test(url.search)) return false;
  const scope = new URL('./', self.location.href).pathname;
  if (url.pathname.indexOf(scope) !== 0) return false;
  const rel = url.pathname.slice(scope.length);
  if (rel.indexOf('..') !== -1 || rel === 'sw.js') return false;
  if (rel.indexOf('/') !== -1 && rel.indexOf('modules/') !== 0) return false;
  return /^(?:[A-Za-z0-9_-]+\/)*[A-Za-z0-9_.-]+\.js$/.test(rel);
}
async function warmFeatureCache(urls) {
  try {
    const cache = await caches.open(CACHE_NAME);
    const queue = [];
    for (const raw of urls.slice(0, WARM_FEATURE_MAX_URLS)) {
      let url;
      try { url = new URL(String(raw), self.location.href); } catch (_e) { continue; }
      if (isWarmableFeatureUrl(url)) queue.push(url.href);
    }
    const worker = async () => {
      while (queue.length) {
        const href = queue.shift();
        try {
          if (await cache.match(href)) continue;
          const response = await fetch(href, { cache: 'no-cache' });
          if (response && response.ok) await cache.put(href, response);
        } catch (_e) { /* offline/gagal: lewati, dicoba lagi pada boot berikutnya */ }
      }
    };
    await Promise.all(Array.from({ length: WARM_FEATURE_CONCURRENCY }, worker));
  } catch (_e) { /* cache tidak tersedia: abaikan */ }
}
self.addEventListener('message', (event) => {
  const data = event && event.data;
  if (!data) return;
  if (data.type === 'KW_WARM_SHOP' && Array.isArray(data.urls)) {
    event.waitUntil(warmShopCache(data.urls));
  } else if (data.type === 'KW_WARM' && (Array.isArray(data.urls) || Array.isArray(data.cdn))) {
    const jobs = [];
    if (Array.isArray(data.urls)) jobs.push(warmFeatureCache(data.urls));
    if (Array.isArray(data.cdn)) jobs.push(warmRuntimeCache(data.cdn));
    event.waitUntil(Promise.all(jobs));
  }
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      // S3368: Navigation Preload — permintaan HTML berjalan paralel dengan boot SW (hemat saat SW tidur). Hasilnya dipakai
      // di jalur navigasi (event.preloadResponse); tidak didukung = diabaikan.
      try { if (self.registration && self.registration.navigationPreload) await self.registration.navigationPreload.enable(); } catch (_e) { /* opsional */ }
    })().then(() => caches.keys()).then(async (keys) => {
      // S3368: cache runtime versi lama (bila suatu saat RUNTIME_CACHE dirotasi) dibuang; yang aktif dipertahankan lintas build.
      await Promise.all(keys.filter((key) => key.startsWith(RUNTIME_PREFIX) && key !== RUNTIME_CACHE).map((key) => caches.delete(key)));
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
  // S3368: pustaka CDN pin (jsPDF, Tesseract, dst.) cache-first di RUNTIME_CACHE agar OCR/PDF/XLSX jalan offline.
  if (isRuntimeCdnUrl(request.url)) { event.respondWith(runtimeCacheFirst(event)); return; }
  if (!isSameOriginStatic(request)) return;

  // HTML navigations should prefer the newest deployed shell while online.
  if (isNavigation(request)) {
    // S3196 (audit buka-pertama): tetap network-first (versi baru tetap diprioritaskan), tetapi kalau jaringan
    // belum menjawab dalam NAV_NETWORK_TIMEOUT_MS dan shell sudah ada di cache, tampilkan cache DULU. Dulu di sinyal
    // lemah app menunggu fetch sampai habis sebelum layar apa pun muncul. Fetch tetap jalan dan mengisi cache,
    // jadi buka berikutnya sudah versi terbaru. Tanpa cache (instal pertama) tetap menunggu jaringan.
    // S3368: pakai respons Navigation Preload bila ada (permintaan sudah berjalan sejak SW dibangunkan); selain itu fetch biasa.
    const preloaded = Promise.resolve(event.preloadResponse).catch(() => undefined);
    const networkNav = preloaded.then((pre) => pre || fetch(request)).then(async (response) => {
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
        // S3368: shell tidak ada di cache sama sekali -> halaman offline.html (Indonesia + tombol coba lagi), bukan teks polos.
        const off = c || await caches.match(OFFLINE_URL).catch(() => undefined);
        done(off || offlineResponse());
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
