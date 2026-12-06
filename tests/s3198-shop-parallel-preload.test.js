'use strict';
// S3198: modul Shop diunduh PARALEL (<link rel=preload as=script>) tetapi dieksekusi tetap BERURUTAN lewat
// _loadScriptOnce() sesuai SHOP_FEATURE_SCRIPTS. Tes ini mengunci: URL preload identik dengan URL skrip (tidak
// diunduh dua kali), preload terjadi sebelum eksekusi pertama, eksekusi tidak pernah tumpang tindih, kegagalan/
// ketiadaan dukungan preload tidak mengubah hasil, dan tidak ada eval/import()/fetch di jalur loader (CSP).
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadBundlesVm } = require('./helpers/loadBundleVm');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const ORDER = [...read('modules/shared/feature-lazy-loader.js')
  .match(/const SHOP_FEATURE_SCRIPTS = \[(.*?)\n\];/s)[1].matchAll(/'([^']+\.js)'/g)].map((m) => m[1]);

// document palsu: createElement('link') punya relList.supports; appendChild ke head dicatat.
function withDom(ctx, { supportsPreload = true, version = '9999' } = {}) {
  const links = [];
  const events = [];
  ctx.document.querySelector = (sel) => (/app-bundle-b/.test(sel) ? { getAttribute: () => 'app-bundle-b.min.js?v=' + version } : null);
  ctx.document.createElement = (tag) => {
    const el = { tagName: String(tag).toUpperCase(), parentNode: null, relList: { supports: (r) => supportsPreload && r === 'preload' } };
    return el;
  };
  ctx.document.head.appendChild = (el) => { el.parentNode = ctx.document.head; links.push(el); events.push('link:' + el.href); return el; };
  ctx.document.head.removeChild = (el) => { el.parentNode = null; return el; };
  return { links, events };
}

test('S3198: 22 URL di-preload (rel=preload as=script) identik dengan URL yang dieksekusi, SEBELUM eksekusi pertama', async () => {
  const ctx = loadBundlesVm();
  const { links, events } = withDom(ctx);
  ctx._loadScriptOnce = (src) => { events.push('exec:' + src); return Promise.resolve(); };
  await ctx.ensureShopFeatureScripts();
  assert.equal(links.length, ORDER.length);
  assert.ok(links.every((l) => l.rel === 'preload' && l.as === 'script'));
  assert.deepEqual(links.map((l) => l.href), ORDER.map((f) => f + '?v=9999'));
  const execs = events.filter((e) => e.startsWith('exec:')).map((e) => e.slice(5));
  assert.deepEqual(execs, links.map((l) => l.href), 'URL eksekusi harus identik dengan URL preload');
  assert.equal(events.findIndex((e) => e.startsWith('exec:')), ORDER.length, 'semua preload dipasang sebelum eksekusi pertama');
});

test('S3198: eksekusi TIDAK pernah tumpang tindih dan urutannya persis SHOP_FEATURE_SCRIPTS', async () => {
  const ctx = loadBundlesVm();
  withDom(ctx);
  let running = 0; let maxRunning = 0; const done = [];
  ctx._loadScriptOnce = (src) => new Promise((resolve) => {
    running++; maxRunning = Math.max(maxRunning, running);
    const wait = (src.length * 7) % 5; // lama selesai tidak seragam
    setImmediate(() => setTimeout(() => { running--; done.push(src.split('?')[0]); resolve(); }, wait));
  });
  await ctx.ensureShopFeatureScripts();
  assert.equal(maxRunning, 1);
  assert.deepEqual(done, ORDER);
});

test('S3198: preload hanya sekali per muat (promise di-cache); gagal muat lalu coba lagi memasang preload baru', async () => {
  const ctx = loadBundlesVm();
  const { links } = withDom(ctx);
  let fail = true;
  ctx._loadScriptOnce = () => (fail ? Promise.reject(new Error('putus')) : Promise.resolve());
  await assert.rejects(ctx.ensureShopFeatureScripts(), /putus/);
  assert.equal(links.length, ORDER.length);
  fail = false;
  const p1 = ctx.ensureShopFeatureScripts(); const p2 = ctx.ensureShopFeatureScripts();
  assert.equal(p1, p2);
  await p1;
  assert.equal(links.length, ORDER.length * 2);
  await ctx.ensureShopFeatureScripts();
  assert.equal(links.length, ORDER.length * 2, 'sudah termuat: tidak ada preload tambahan');
});

test('S3198: tag preload dibuang saat onload/onerror (DOM tidak menumpuk) dan kegagalan preload tidak menggagalkan muat', async () => {
  const ctx = loadBundlesVm();
  const { links } = withDom(ctx);
  ctx._loadScriptOnce = () => Promise.resolve();
  await ctx.ensureShopFeatureScripts();
  assert.ok(links.every((l) => l.parentNode === ctx.document.head));
  links[0].onload(); links[1].onerror();
  assert.equal(links[0].parentNode, null);
  assert.equal(links[1].parentNode, null);
  assert.equal(links[2].parentNode, ctx.document.head);
  assert.equal(ctx.isShopFeatureLoaded(), true);
});

test('S3198: browser tanpa dukungan preload -> tetap memuat 22 file berurutan tanpa tag preload', async () => {
  const ctx = loadBundlesVm();
  const { links } = withDom(ctx, { supportsPreload: false });
  const calls = [];
  ctx._loadScriptOnce = (src) => { calls.push(src.split('?')[0]); return Promise.resolve(); };
  await ctx.ensureShopFeatureScripts();
  assert.equal(links.length, 0);
  assert.deepEqual(calls, ORDER);
  assert.equal(ctx.isShopFeatureLoaded(), true);
});

test('S3198: DOM yang melempar saat membuat tag preload tidak menggagalkan muat', async () => {
  const ctx = loadBundlesVm();
  withDom(ctx);
  ctx.document.createElement = () => { throw new Error('dom rusak'); };
  const calls = [];
  ctx._loadScriptOnce = (src) => { calls.push(src.split('?')[0]); return Promise.resolve(); };
  await ctx.ensureShopFeatureScripts();
  assert.deepEqual(calls, ORDER);
});

test('S3198: jalur loader Shop tidak memakai eval/new Function/import()/fetch (patuh CSP script-src self)', () => {
  const src = read('modules/shared/feature-lazy-loader.js');
  const start = src.indexOf('const SHOP_FEATURE_SCRIPTS');
  const end = src.indexOf('// Jalankan cb setelah modul Shop siap');
  const seg = src.slice(start, end).replace(/\/\/[^\n]*/g, ''); // komentar dibuang: yang diperiksa kode, bukan teks penjelasan
  assert.ok(seg.includes('_shopPreloadScripts') && seg.includes('_loadScriptOnce'));
  assert.doesNotMatch(seg, /\beval\s*\(|new\s+Function|\bimport\s*\(|\bfetch\s*\(|\.text\s*\(\)|createObjectURL|\.textContent\s*=|\.innerHTML\s*=/);
});

test('S3198: CSP index.html mengizinkan preload skrip same-origin lewat script-src self (tanpa unsafe-eval)', () => {
  const html = read('index.html');
  const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
  assert.match(csp, /script-src 'self'/);
  assert.doesNotMatch(csp, /unsafe-eval/);
});

// ---- S3198: hangatkan cache service worker untuk modul Shop ----
const vm = require('node:vm');
const swSource = read('sw.js');
const SWVER = swSource.match(/CACHE_NAME\s*=\s*'kw-cache-v(\d+)'/)[1];
function makeSw({ cached = new Set(), fetchImpl } = {}) {
  const listeners = {}; const puts = []; const fetched = [];
  const context = {
    console, URL, Response, setTimeout, clearTimeout,
    self: { location: { origin: 'https://example.test', href: 'https://example.test/sw.js' }, addEventListener: (t, f) => { listeners[t] = f; }, skipWaiting() {}, clients: { claim: async () => {} } },
    caches: {
      open: async () => ({ addAll: async () => {}, put: async (u, r) => { puts.push(u); cached.add(u); void r; } }),
      keys: async () => [], delete: async () => true,
      match: async (u) => (cached.has(typeof u === 'string' ? u : u.url) ? { ok: true } : undefined),
    },
    fetch: async (u) => { fetched.push(u); return fetchImpl ? fetchImpl(u) : new Response('x', { status: 200 }); },
  };
  vm.runInNewContext(swSource, context, { filename: 'sw.js' });
  const send = async (data) => { const ps = []; listeners.message && listeners.message({ data, waitUntil: (p) => ps.push(p) }); await Promise.all(ps); return ps.length; };
  return { listeners, puts, fetched, send, cached };
}
const U = (f, v = SWVER, o = 'https://example.test') => o + '/' + f + '?v=' + v;

test('S3198: SW punya handler message KW_WARM_SHOP yang menyimpan URL Shop ber-?v= build aktif ke cache', async () => {
  const sw = makeSw();
  assert.equal(typeof sw.listeners.message, 'function');
  const urls = ORDER.map((f) => U(f));
  assert.equal(await sw.send({ type: 'KW_WARM_SHOP', urls }), 1, 'event.waitUntil harus dipanggil');
  assert.deepEqual(sw.puts, urls);
});

test('S3198: SW menolak URL berbahaya/di luar kontrak (origin lain, ?v= lama, bukan modules/shop, bukan .js, traversal, tipe pesan lain)', async () => {
  const sw = makeSw();
  await sw.send({ type: 'KW_WARM_SHOP', urls: [
    U('modules/shop/purchase-engine.js', SWVER, 'https://evil.test'),
    U('modules/shop/purchase-engine.js', '1'),
    'https://example.test/modules/shop/purchase-engine.js',
    U('modules/vehicle/vehicle-scanner.js'),
    U('modules/shop/purchase-engine.json'),
    U('modules/shop/../../sw.js'),
    U('app-bundle-b.min.js'),
  ] });
  await sw.send({ type: 'LAIN', urls: [U(ORDER[0])] });
  await sw.send({ type: 'KW_WARM_SHOP', urls: 'bukan-array' });
  await sw.send(null);
  assert.deepEqual(sw.puts, []);
  assert.deepEqual(sw.fetched, []);
});

test('S3198: SW melewati URL yang sudah di cache, tidak menyimpan respons gagal, dan batas 40 URL', async () => {
  const urls = ORDER.map((f) => U(f));
  const sw = makeSw({ cached: new Set([urls[0]]), fetchImpl: (u) => new Response('x', { status: u === urls[1] ? 404 : 200 }) });
  await sw.send({ type: 'KW_WARM_SHOP', urls });
  assert.ok(!sw.fetched.includes(urls[0]), 'sudah ada di cache: tidak diunduh ulang');
  assert.ok(sw.fetched.includes(urls[1]) && !sw.puts.includes(urls[1]), '404 tidak disimpan');
  assert.equal(sw.puts.length, ORDER.length - 2);
  const many = makeSw();
  await many.send({ type: 'KW_WARM_SHOP', urls: Array.from({ length: 100 }, (_, i) => U('modules/shop/f' + i + '.js')) });
  assert.equal(many.puts.length, 40);
});

test('S3198: gagal jaringan saat warm tidak melempar (offline)', async () => {
  const sw = makeSw({ fetchImpl: () => { throw new Error('offline'); } });
  await sw.send({ type: 'KW_WARM_SHOP', urls: ORDER.map((f) => U(f)) });
  assert.deepEqual(sw.puts, []);
});

test('S3198: file Shop sengaja TIDAK masuk PRECACHE_URLS (pola lazy; biaya unduh tiap instal) -- dicache lewat warm/fetch SW', () => {
  const pre = swSource.match(/const PRECACHE_URLS = \[(.*?)\];/s)[1];
  assert.doesNotMatch(pre, /modules\/shop\//);
});

test('S3198: setelah Shop termuat & SW mengontrol, halaman meminta warm dengan 22 URL absolut ber-?v=', async () => {
  const ctx = loadBundlesVm(); withDom(ctx, { version: '4242' });
  const sent = [];
  ctx.navigator.serviceWorker = { controller: { postMessage: (m) => sent.push(m) }, addEventListener() {} };
  ctx._loadScriptOnce = () => Promise.resolve();
  await ctx.ensureShopFeatureScripts();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].type, 'KW_WARM_SHOP');
  assert.deepEqual([...sent[0].urls], ORDER.map((f) => 'http://localhost/' + f + '?v=4242'));
});

test('S3198: belum dikontrol SW (instal pertama) -> tunggu controllerchange sekali lalu kirim; tanpa SW tidak melempar', async () => {
  const ctx = loadBundlesVm(); withDom(ctx);
  const sent = []; let onChange = null; let regs = 0;
  const swo = { controller: null, addEventListener: (t, f) => { regs++; if (t === 'controllerchange') onChange = f; } };
  ctx.navigator.serviceWorker = swo;
  ctx._loadScriptOnce = () => Promise.resolve();
  await ctx.ensureShopFeatureScripts();
  assert.equal(sent.length, 0); assert.equal(regs, 1); assert.equal(typeof onChange, 'function');
  swo.controller = { postMessage: (m) => sent.push(m) };
  onChange();
  assert.equal(sent.length, 1);
  assert.equal(sent[0].urls.length, ORDER.length);
  const ctx2 = loadBundlesVm(); withDom(ctx2);
  delete ctx2.navigator.serviceWorker;
  ctx2._loadScriptOnce = () => Promise.resolve();
  await ctx2.ensureShopFeatureScripts();
  assert.equal(ctx2.isShopFeatureLoaded(), true);
});
