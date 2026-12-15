'use strict';
// S3368: offline lengkap — offline.html, cache runtime pustaka CDN pin, warm semua grup lazy, Navigation Preload.
// Perilaku sw.js diuji dengan menjalankannya di VM (self/caches/fetch palsu), bukan pencocokan teks semata.
// Uji di Chromium sungguhan: e2e/s3368-offline-lengkap.js.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const { loadBundlesVm, evalIn } = require('./helpers/loadBundleVm');
// Versi cache dibaca dari sw.js (build menaikkan CACHE_NAME tiap `npm run build`), bukan di-hardcode.
const SW_CACHE = /CACHE_NAME\s*=\s*'([^']+)'/.exec(fs.readFileSync(path.join(__dirname, '..', 'sw.js'), 'utf8'))[1];

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const SW_SRC = read('sw.js');
const ORIGIN = 'https://app.test';

function fakeResponse(body = 'x', { type = 'cors', ok = true, size } = {}) {
  const n = size === undefined ? String(body).length || 1 : size;
  const r = { ok, type, status: ok ? 200 : 500, body, clone() { return r; }, async blob() { return { size: n }; } };
  return r;
}

function makeCaches() {
  const stores = new Map();
  const open = async (name) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const m = stores.get(name);
    const keyOf = (r) => new URL(typeof r === 'string' ? r : r.url, ORIGIN + '/sw.js').href;
    return {
      async match(req, opts) {
        const k = keyOf(req);
        if (m.has(k)) return m.get(k);
        if (opts && opts.ignoreSearch) { const b = k.split('?')[0]; for (const [kk, v] of m) if (kk.split('?')[0] === b) return v; }
        return undefined;
      },
      async put(req, res) { m.set(keyOf(req), res); },
      async delete(req) { return m.delete(keyOf(req)); },
      async keys() { return [...m.keys()].map((url) => ({ url })); },
      async addAll(urls) { for (const u of urls) m.set(u, fakeResponse('pre:' + u)); },
      async add(u) { m.set(u, fakeResponse('pre:' + u)); },
    };
  };
  return {
    stores,
    open,
    async keys() { return [...stores.keys()]; },
    async delete(name) { return stores.delete(name); },
    async match(req, opts) {
      for (const name of stores.keys()) { const hit = await (await open(name)).match(req, opts); if (hit) return hit; }
      return undefined;
    },
  };
}

function loadSw({ fetchImpl, preload } = {}) {
  const listeners = {};
  const caches = makeCaches();
  const calls = [];
  const sandbox = {
    console: { log() {}, warn() {}, error() {} },
    URL, Response, Promise, setTimeout, clearTimeout, Array, Math,
    location: new URL(ORIGIN + '/sw.js'),
    caches,
    fetch: (...a) => { calls.push(a); return (fetchImpl || (() => Promise.reject(new Error('offline'))))(...a); },
    skipWaiting() {},
    clients: { claim: async () => {} },
    registration: { navigationPreload: { enabled: false, async enable() { this.enabled = true; } } },
    addEventListener: (type, fn) => { listeners[type] = fn; },
  };
  sandbox.self = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(SW_SRC, sandbox, { filename: 'sw.js' });
  const waits = [];
  const dispatch = (type, ev) => { ev.waitUntil = (p) => { waits.push(p); }; listeners[type](ev); return Promise.all(waits); };
  return { sandbox, caches, calls, listeners, dispatch, waits, preload };
}

function navEvent(url, preloadResponse) {
  let responded;
  const ev = {
    request: { method: 'GET', url, mode: 'navigate', headers: { get: () => 'text/html' } },
    preloadResponse,
    respondWith(p) { responded = Promise.resolve(p); },
  };
  return { ev, result: () => responded };
}

// ---------- offline.html ----------
test('S3368: offline.html — Indonesia, tombol coba lagi, tanpa script/sumber luar, dan ada di precache', () => {
  const html = read('offline.html');
  assert.match(html, /<html lang="id">/);
  assert.match(html, /Coba lagi/);
  assert.doesNotMatch(html, /<script/i, 'halaman cadangan tanpa JS');
  assert.doesNotMatch(html, /https?:\/\//i, 'tanpa sumber luar');
  assert.match(html, /prefers-color-scheme:dark/);
  assert.match(SW_SRC, /PRECACHE_URLS = \[[\s\S]*'\.\/offline\.html'[\s\S]*\];/);
  assert.match(SW_SRC, /OFFLINE_URL = '\.\/offline\.html'/);
});

test('S3368: navigasi gagal total tanpa cache shell -> offline.html (bukan teks polos); shell ada -> shell tetap menang', async () => {
  const t = loadSw();
  const cache = await t.caches.open(SW_CACHE);
  await cache.put(ORIGIN + '/offline.html', fakeResponse('OFFLINE-PAGE'));
  const a = navEvent(ORIGIN + '/app_production.html');
  t.listeners.fetch(a.ev);
  assert.equal((await a.result()).body, 'OFFLINE-PAGE');
  await cache.put(ORIGIN + '/index.html', fakeResponse('SHELL'));
  const b = navEvent(ORIGIN + '/app_production.html');
  t.listeners.fetch(b.ev);
  assert.equal((await b.result()).body, 'SHELL', 'shell di cache lebih diutamakan daripada offline.html');
});

test('S3368: tanpa offline.html dan tanpa shell tetap 503 (perilaku lama)', async () => {
  const t = loadSw();
  const a = navEvent(ORIGIN + '/app_production.html');
  t.listeners.fetch(a.ev);
  assert.equal((await a.result()).status, 503);
});

// ---------- Navigation Preload ----------
test('S3368: activate menyalakan Navigation Preload; navigasi memakai preloadResponse dan TIDAK fetch ulang', async () => {
  const t = loadSw({ fetchImpl: () => Promise.reject(new Error('seharusnya tidak dipanggil')) });
  await t.dispatch('activate', {});
  assert.equal(t.sandbox.registration.navigationPreload.enabled, true);
  const pre = fakeResponse('PRELOADED');
  const a = navEvent(ORIGIN + '/app_production.html', Promise.resolve(pre));
  t.listeners.fetch(a.ev);
  assert.equal((await a.result()).body, 'PRELOADED');
  assert.equal(t.calls.length, 0, 'tidak ada fetch tambahan bila preload tersedia');
});

test('S3368: preload tidak ada (undefined) -> fetch biasa; preload gagal -> jatuh ke fetch lalu cache', async () => {
  const t = loadSw({ fetchImpl: async () => fakeResponse('NETWORK') });
  const a = navEvent(ORIGIN + '/app_production.html', Promise.resolve(undefined));
  t.listeners.fetch(a.ev);
  assert.equal((await a.result()).body, 'NETWORK');
  const t2 = loadSw({ fetchImpl: async () => fakeResponse('NETWORK2') });
  const b = navEvent(ORIGIN + '/app_production.html', Promise.reject(new Error('preload putus')));
  t2.listeners.fetch(b.ev);
  assert.equal((await b.result()).body, 'NETWORK2');
});

test('S3368: Navigation Preload tidak didukung -> activate tidak gagal', async () => {
  const t = loadSw();
  t.sandbox.registration = {};
  await t.dispatch('activate', {});
});

// ---------- Cache runtime CDN ----------
const PINNED_OK = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/html2canvas/1.4.1/html2canvas.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/xlsx/0.18.5/xlsx.full.min.js',
  'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js',
  'https://cdn.jsdelivr.net/npm/tesseract.js@v5.1.1/dist/worker.min.js',
  'https://cdn.jsdelivr.net/npm/tesseract.js-core@v5.1.0/tesseract-core-simd-lstm.wasm.js',
  'https://cdn.jsdelivr.net/npm/@zxing/library@0.21.3/umd/index.min.js',
  'https://cdn.jsdelivr.net/npm/pdfjs-dist@3.11.174/build/pdf.worker.min.js',
  'https://tessdata.projectnaptha.com/4.0.0/eng.traineddata.gz',
  'https://tessdata.projectnaptha.com/4.0.0/ind.traineddata',
];
const PINNED_NO = [
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.4.0/jspdf.umd.min.js', // versi lain
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/latest/jspdf.umd.min.js',
  'https://cdn.jsdelivr.net/npm/tesseract.js@latest/dist/tesseract.min.js',
  'https://cdn.jsdelivr.net/npm/eruda@3.4.3',
  'https://accounts.google.com/gsi/client', // tidak berversi: tidak disentuh
  'https://evil.example/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js',
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/../../x.js',
  'http://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js', // bukan https
  'https://tessdata.projectnaptha.com/4.0.0/../x.traineddata',
  'https://tessdata.projectnaptha.com/4.0.0/eng.txt',
  'https://tessdata.projectnaptha.com/3.0.2/eng.traineddata.gz', // versi data lain
  'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/jspdf.umd.min.js?x=1', // query tidak diizinkan
];

test('S3368: daftar izin CDN hanya URL ber-versi pin persis', () => {
  const t = loadSw();
  for (const u of PINNED_OK) assert.equal(t.sandbox.isRuntimeCdnUrl(u), true, u);
  for (const u of PINNED_NO) assert.equal(t.sandbox.isRuntimeCdnUrl(u), false, u);
});

test('S3368: setiap pustaka CDN ber-pin di boot-early.js (selain Eruda & GSI) tercakup daftar izin SW', () => {
  const src = read('modules/shared/boot-early.js');
  const urls = [...src.matchAll(/_loadScriptOnce\('(https:\/\/[^']+)'/g)].map((m) => m[1])
    .filter((u) => !/eruda|accounts\.google\.com/.test(u));
  assert.ok(urls.length >= 5, 'minimal jsPDF, Tesseract, html2canvas, XLSX, ZXing ditemukan');
  const t = loadSw();
  for (const u of urls) assert.equal(t.sandbox.isRuntimeCdnUrl(u), true, 'tidak tercakup: ' + u);
  for (const [name, re] of [['pdf.js', /VEHICLE_IMPORT_PDFJS_URL = '([^']+)'/], ['pdf.js worker', /VEHICLE_IMPORT_PDFJS_WORKER_URL = '([^']+)'/]]) {
    const m = re.exec(read('modules/vehicle/vehicle-catalog-import.js'));
    assert.ok(m, name);
    assert.equal(t.sandbox.isRuntimeCdnUrl(m[1]), true, name + ' ' + m[1]);
  }
  const z = /VEHICLE_SCANNER_LIB_URL = '([^']+)'/.exec(read('modules/vehicle/vehicle-scanner.js'));
  assert.equal(t.sandbox.isRuntimeCdnUrl(z[1]), true, 'ZXing scanner');
});

test('S3368: CDN pin cache-first — miss: fetch mode cors lalu disimpan; hit: tanpa jaringan', async () => {
  const url = PINNED_OK[0];
  const t = loadSw({ fetchImpl: async () => fakeResponse('JSPDF') });
  const mk = () => { let r; const ev = { request: { method: 'GET', url, mode: 'no-cors', headers: { get: () => '*/*' } }, respondWith(p) { r = Promise.resolve(p); } }; return { ev, r: () => r }; };
  const a = mk();
  const waits = [];
  a.ev.waitUntil = (p) => waits.push(p);
  t.listeners.fetch(a.ev);
  assert.equal((await a.r()).body, 'JSPDF');
  await Promise.all(waits);
  assert.equal(t.calls.length, 1);
  assert.deepEqual({ ...t.calls[0][1] }, { mode: 'cors', credentials: 'omit' });
  assert.ok((await t.caches.keys()).includes('kw-runtime-v1'));
  const b = mk();
  b.ev.waitUntil = () => {};
  t.listeners.fetch(b.ev);
  assert.equal((await b.r()).body, 'JSPDF');
  assert.equal(t.calls.length, 1, 'hit cache tidak menyentuh jaringan');
});

test('S3368: offline + belum pernah di-cache -> error jaringan (bukan respons palsu); CDN tanpa CORS jatuh ke permintaan asli tanpa disimpan', async () => {
  const url = PINNED_OK[2];
  let n = 0;
  const t = loadSw({ fetchImpl: async (arg) => { n++; if (n === 1) throw new Error('cors ditolak'); return fakeResponse('OPAQUE', { type: 'opaque' }); } });
  let r; const waits = [];
  const ev = { request: { method: 'GET', url, mode: 'no-cors', headers: { get: () => '*/*' } }, respondWith(p) { r = Promise.resolve(p); }, waitUntil: (p) => waits.push(p) };
  t.listeners.fetch(ev);
  assert.equal((await r).type, 'opaque');
  await Promise.all(waits);
  const rc = await t.caches.open('kw-runtime-v1');
  assert.equal((await rc.keys()).length, 0, 'respons opaque tidak disimpan');
  const t2 = loadSw();
  let r2; const ev2 = { request: { method: 'GET', url, mode: 'no-cors', headers: { get: () => '*/*' } }, respondWith(p) { r2 = Promise.resolve(p); }, waitUntil() {} };
  t2.listeners.fetch(ev2);
  await assert.rejects(r2);
});

test('S3368: batas cache runtime — entri terlalu besar tidak disimpan; jumlah entri dibatasi FIFO', async () => {
  const t = loadSw();
  assert.equal(await t.sandbox.runtimePut(PINNED_OK[0], fakeResponse('big', { size: 25 * 1024 * 1024 })), false);
  assert.equal(await t.sandbox.runtimePut(PINNED_OK[0], fakeResponse('kosong', { size: 0 })), false);
  assert.equal(await t.sandbox.runtimePut(PINNED_OK[0], fakeResponse('err', { ok: false })), false);
  const max = evalSw(t, 'RUNTIME_MAX_ENTRIES');
  for (let i = 0; i < max + 5; i++) assert.equal(await t.sandbox.runtimePut('https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.1/f' + i + '.js', fakeResponse('x' + i)), true);
  const keys = (await (await t.caches.open('kw-runtime-v1')).keys()).map((k) => k.url);
  assert.equal(keys.length, max);
  assert.ok(!keys.some((u) => /\/f0\.js$/.test(u)) && keys.some((u) => u.endsWith('/f' + (max + 4) + '.js')), 'yang tertua dibuang');
});

function evalSw(t, expr) { return vm.runInContext(expr, t.sandbox); }

test('S3368: activate membuang kw-cache-* lama dan kw-runtime-* usang, TAPI mempertahankan kw-runtime-v1 lintas build', async () => {
  const t = loadSw();
  await t.caches.open('kw-cache-v3300'); await t.caches.open('kw-runtime-v0'); await t.caches.open('kw-runtime-v1'); await t.caches.open('bukan-milik-kita');
  await (await t.caches.open(SW_CACHE)).put(ORIGIN + '/index.html', fakeResponse('i'));
  await t.dispatch('activate', {});
  const keys = await t.caches.keys();
  assert.ok(keys.includes(SW_CACHE) && keys.includes('kw-runtime-v1') && keys.includes('bukan-milik-kita'));
  assert.ok(!keys.includes('kw-cache-v3300') && !keys.includes('kw-runtime-v0'));
});

test('S3368: cache build lama tetap jadi cadangan bila cache baru kosong (S2897 tidak berubah)', async () => {
  const t = loadSw();
  await t.caches.open('kw-cache-v3300');
  await t.dispatch('activate', {});
  assert.ok((await t.caches.keys()).includes('kw-cache-v3300'));
});

// ---------- Warm fitur lazy di SW ----------
test('S3368: isWarmableFeatureUrl hanya menerima JS same-origin di root/modules dengan query kosong atau ?v=angka', () => {
  const t = loadSw();
  const f = (u) => t.sandbox.isWarmableFeatureUrl(new URL(u));
  const ok = ['/data-health-check.js', '/laporan-export.js', '/modules/vehicle/vehicle-scanner.js', '/modules/shop/generic/product-store.js?v=3368', '/modules/home/renovasi.js?v=1568'];
  const no = ['/sw.js', '/modules/../sw.js', '/modules/x.css', '/other/dir/x.js', '/modules/x.js?v=abc', '/modules/x.js?v=1&y=2', '/modules/x.js?_retry=1'];
  for (const u of ok) assert.equal(f(ORIGIN + u), true, u);
  for (const u of no) assert.equal(f(ORIGIN + u), false, u);
  assert.equal(f('https://evil.example/modules/x.js'), false);
});

test('S3368: KW_WARM mengunduh hanya yang valid dan belum ada; CDN lewat daftar izin; KW_WARM_SHOP lama tetap jalan', async () => {
  const fetched = [];
  const t = loadSw({ fetchImpl: async (u, opts) => { fetched.push([String(u), opts]); return fakeResponse('F:' + u); } });
  const cache = await t.caches.open(SW_CACHE);
  await cache.put(ORIGIN + '/data-health-check.js', fakeResponse('SUDAH-ADA'));
  await t.dispatch('message', { data: { type: 'KW_WARM', urls: [
    ORIGIN + '/data-health-check.js', ORIGIN + '/laporan-export.js', ORIGIN + '/modules/vehicle/vehicle-scanner.js',
    ORIGIN + '/sw.js', 'https://evil.example/modules/a.js', ORIGIN + '/modules/home/renovasi.js?v=1568',
  ], cdn: [PINNED_OK[0], 'https://evil.example/ajax/libs/jspdf/2.5.1/a.js'] } });
  const got = fetched.map((x) => x[0]).sort();
  assert.deepEqual(got, [ORIGIN + '/laporan-export.js', ORIGIN + '/modules/home/renovasi.js?v=1568', ORIGIN + '/modules/vehicle/vehicle-scanner.js', PINNED_OK[0]].sort());
  assert.equal((await cache.match(ORIGIN + '/data-health-check.js')).body, 'SUDAH-ADA', 'yang sudah ada tidak ditimpa');
  assert.ok(await cache.match(ORIGIN + '/laporan-export.js'));
  assert.ok(await (await t.caches.open('kw-runtime-v1')).match(PINNED_OK[0]));
  const shop = ORIGIN + '/modules/shop/purchase-engine.js?v=' + SW_CACHE.replace(/^kw-cache-v/, '');
  await t.dispatch('message', { data: { type: 'KW_WARM_SHOP', urls: [shop, ORIGIN + '/modules/shop/purchase-engine.js?v=1111'] } });
  assert.ok(await cache.match(shop));
  assert.ok(!(await cache.match(ORIGIN + '/modules/shop/purchase-engine.js?v=1111')), 'KW_WARM_SHOP tetap hanya ?v= build aktif');
});

test('S3368: pesan sembarang/rusak diabaikan; jumlah URL dibatasi', async () => {
  const fetched = [];
  const t = loadSw({ fetchImpl: async (u) => { fetched.push(u); return fakeResponse('x'); } });
  await t.dispatch('message', { data: null });
  await t.dispatch('message', { data: { type: 'KW_WARM' } });
  await t.dispatch('message', { data: { type: 'LAIN', urls: ['/a.js'] } });
  assert.equal(fetched.length, 0);
  const many = Array.from({ length: 500 }, (_, i) => ORIGIN + '/modules/m' + i + '.js');
  await t.dispatch('message', { data: { type: 'KW_WARM', urls: many } });
  assert.equal(fetched.length, evalSw(t, 'WARM_FEATURE_MAX_URLS'));
});

// ---------- Sisi halaman ----------
function groupUrls(name) {
  const m = new RegExp('const ' + name + ' = \\[(.*?)\\n\\];', 's').exec(read('modules/shared/feature-lazy-loader.js'));
  return [...m[1].matchAll(/'([^']+\.js)'/g)].map((x) => x[1]);
}

test('S3368: offlineWarmUrls memuat SEMUA grup lazy (Shop ber-?v= build, lainnya persis seperti saat dimuat) tanpa duplikat', () => {
  const ctx = loadBundlesVm();
  ctx.location.href = ORIGIN + '/app_production.html';
  ctx.document.querySelector = (sel) => (/app-bundle-b/.test(sel) ? { getAttribute: () => 'app-bundle-b.min.js?v=3368' } : null);
  const urls = ctx.offlineWarmUrls();
  assert.equal(new Set(urls).size, urls.length);
  for (const g of ['VEHICLE_CATALOG_FEATURE_SCRIPTS', 'HONDA_PDF_FEATURE_SCRIPTS', 'DATA_HEALTH_FEATURE_SCRIPTS', 'LAPORAN_EXPORT_FEATURE_SCRIPTS', 'LAPORAN_LENGKAP_FEATURE_SCRIPTS', 'SHOP_PDF_IMPORT_FEATURE_SCRIPTS']) {
    for (const f of groupUrls(g)) assert.ok(urls.includes(ORIGIN + '/' + f), g + ': ' + f);
  }
  for (const f of groupUrls('SHOP_FEATURE_SCRIPTS')) assert.ok(urls.includes(ORIGIN + '/' + f + '?v=3368'), 'shop ' + f);
  for (const f of ['modules/home/renovasi.js?v=1568', 'modules/business/sewakios.js?v=1568', 'modules/shop/business-intelligence-presenter.js?v=1568']) assert.ok(urls.includes(ORIGIN + '/' + f), f);
  // tidak ada URL yang ditolak SW
  const t = loadSw();
  for (const u of urls) assert.equal(t.sandbox.isWarmableFeatureUrl(new URL(u)), true, 'ditolak SW: ' + u);
  assert.ok(urls.length <= evalSw(t, 'WARM_FEATURE_MAX_URLS'));
});

test('S3368: URL lazy lama & CDN di loader identik dengan yang dimuat boot-early.js (tidak melenceng)', () => {
  const boot = read('modules/shared/boot-early.js');
  const ctx = loadBundlesVm();
  for (const f of evalIn(ctx, 'OFFLINE_WARM_LEGACY_LAZY')) assert.ok(boot.includes("_loadScriptOnce('" + f + "')"), f);
  for (const u of evalIn(ctx, 'OFFLINE_WARM_CDN_URLS')) assert.ok(boot.includes("_loadScriptOnce('" + u + "'"), u);
  const t = loadSw();
  for (const u of evalIn(ctx, 'OFFLINE_WARM_CDN_URLS')) assert.equal(t.sandbox.isRuntimeCdnUrl(u), true, u);
});

function fakeSwNav({ controller = true, onLine = true, connection } = {}) {
  const posted = [];
  const sw = { controller: controller ? { postMessage: (m) => posted.push(m) } : null, ready: Promise.resolve({ active: { postMessage: (m) => posted.push(m) } }) };
  return { posted, nav: { userAgent: 'node', onLine, serviceWorker: sw, connection } };
}

test('S3368: tanpa service worker, scheduleOfflineWarm tidak melakukan apa pun', () => {
  const ctx = loadBundlesVm();
  assert.equal(ctx.scheduleOfflineWarm(), false);
});

test('S3368: offlineWarmNow mengirim KW_WARM (urls + cdn) sekali ke SW; lewat ready bila belum dikontrol', async () => {
  for (const controller of [true, false]) {
    const ctx = loadBundlesVm();
    const { posted, nav } = fakeSwNav({ controller });
    ctx.navigator = nav;
    assert.equal(await ctx.offlineWarmNow(), true);
    assert.equal(posted.length, 1);
    assert.equal(posted[0].type, 'KW_WARM');
    assert.ok(posted[0].urls.length > 40);
    assert.deepEqual(posted[0].cdn, evalIn(ctx, 'OFFLINE_WARM_CDN_URLS'));
  }
});

test('S3368: hemat data — offline, Hemat Data (saveData) dan 2G tidak memicu unduhan', async () => {
  for (const cfg of [{ onLine: false }, { connection: { saveData: true, effectiveType: '4g' } }, { connection: { saveData: false, effectiveType: '2g' } }, { connection: { effectiveType: 'slow-2g' } }]) {
    const ctx = loadBundlesVm();
    const { posted, nav } = fakeSwNav(cfg);
    ctx.navigator = nav;
    assert.equal(await ctx.offlineWarmNow(), false, JSON.stringify(cfg));
    assert.equal(posted.length, 0);
  }
  const ctx = loadBundlesVm();
  const { posted, nav } = fakeSwNav({ connection: { saveData: false, effectiveType: '4g' } });
  ctx.navigator = nav;
  assert.equal(await ctx.offlineWarmNow(), true);
  assert.equal(posted.length, 1);
});

test('S3368: scheduleOfflineWarm hanya sekali, menunda (idle) dan memasang satu listener online', async () => {
  const ctx = loadBundlesVm();
  const { posted, nav } = fakeSwNav();
  ctx.navigator = nav;
  const timers = []; const listeners = [];
  ctx.setTimeout = (fn, ms) => { timers.push([fn, ms]); return timers.length; };
  ctx.addEventListener = (type, fn, opts) => listeners.push([type, opts]);
  assert.equal(ctx.scheduleOfflineWarm(), true);
  assert.equal(ctx.scheduleOfflineWarm(), false);
  assert.equal(posted.length, 0, 'belum mengirim sebelum jeda boot');
  assert.equal(timers.length, 1);
  assert.ok(timers[0][1] >= 3000, 'jeda setelah boot');
  assert.deepEqual(listeners.map((l) => l[0]), ['online']);
  timers[0][0]();
  await new Promise((r) => setImmediate(r));
  assert.equal(posted.length, 1);
});

test('S3368: boot memanggil scheduleOfflineWarm di samping scheduleShopDemandLoad; sw.js tidak lagi punya satu-satunya jalur KW_WARM_SHOP', () => {
  assert.match(read('modules/shared/features-helpers-global-security.js'), /scheduleOfflineWarm\(\)/);
  assert.match(SW_SRC, /KW_WARM_SHOP/);
  assert.match(SW_SRC, /'KW_WARM'/);
});
