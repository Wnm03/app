'use strict';
// S3197: 22 file modules/shop/* (engine/store/presenter) keluar dari GROUP_B eager dan dimuat on-demand
// lewat ensureShopFeatureScripts(). Tes ini mengunci: manifest build, urutan muat, perilaku loader di VM
// (cache promise, reset saat gagal, sufiks ?v=) dan pintu masuk yang wajib memuat Shop dulu.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadBundlesVm, evalIn } = require('./helpers/loadBundleVm');

const root = path.resolve(__dirname, '..');
const read = (rel) => fs.readFileSync(path.join(root, rel), 'utf8');
const group = (name) => {
  const m = read('scripts/build.js').match(new RegExp('const ' + name + ' = \\[(.*?)\\n\\];', 's'));
  return [...m[1].matchAll(/'([^']+\.js)'/g)].map((x) => x[1]);
};
const lazyList = () => {
  const m = read('modules/shared/feature-lazy-loader.js').match(/const SHOP_FEATURE_SCRIPTS = \[(.*?)\n\];/s);
  return [...m[1].matchAll(/'([^']+\.js)'/g)].map((x) => x[1]);
};
// Urutan muat PERSIS seperti urutan GROUP_B build 3196 (engine -> store -> ledger -> repository -> presenter -> UI).
const EXPECTED_ORDER = [
  'modules/shop/purchase-engine.js', 'modules/shop/purchase-compare-engine.js', 'modules/shop/purchase-reassign-engine.js',
  'modules/shop/trip-engine.js', 'modules/shop/inventory-engine.js', 'modules/shop/shop-restock-reminder.js',
  'modules/shop/profit-engine.js', 'modules/shop/generic/category-store.js', 'modules/shop/generic/supplier-store.js',
  'modules/shop/generic/attribute-store.js', 'modules/shop/generic/product-store.js', 'modules/shop/generic/pricing-service.js',
  'modules/shop/generic/inventory-service.js', 'modules/shop/shop-inventory-ledger.js', 'modules/shop/generic/product-repository.js',
  'modules/shop/delivery-plan-ui.js', 'modules/shop/shop-business-engine-presenter.js', 'modules/shop/trip-presenter.js',
  'modules/shop/business-flow-presenter-inventory.js', 'modules/shop/business-flow-presenter.js',
  'modules/shop/purchase-compare-ui.js', 'modules/shop/purchase-reassign-ui.js'
];

test('S3197: 22 file Shop tidak lagi di GROUP_A/GROUP_B dan daftar lazy berurutan sama dengan urutan lama', () => {
  const lazy = lazyList();
  assert.deepEqual(lazy, EXPECTED_ORDER);
  const eager = new Set([...group('GROUP_A'), ...group('GROUP_B')]);
  for (const f of lazy) assert.ok(!eager.has(f), f + ' masih eager');
  for (const f of lazy) assert.ok(fs.existsSync(path.join(root, f)), f + ' hilang');
});

test('S3197: bundle B hasil build tidak memuat isi modul Shop (belum termuat saat boot)', () => {
  const ctx = loadBundlesVm();
  for (const n of ['ProductRepository', 'BusinessFlowPresenter', 'TripEngine', 'ShopPurchaseReassign']) {
    assert.equal(evalIn(ctx, `typeof ${n}`), 'undefined', n + ' seharusnya belum ada');
  }
  assert.equal(evalIn(ctx, 'isShopFeatureLoaded()'), false);
});

test('S3197: loader mengekspor API di window', () => {
  const ctx = loadBundlesVm();
  for (const n of ['ensureShopFeatureScripts', 'isShopFeatureLoaded', 'whenShopReady', 'scheduleShopDemandLoad', 'hasShopData', 'ensureShopIfData']) {
    assert.equal(typeof ctx[n], 'function', n);
  }
});

function withSpy(ctx, impl) {
  const calls = [];
  ctx._loadScriptOnce = (src) => { calls.push(src); return impl ? impl(src, calls) : Promise.resolve(); };
  return calls;
}

test('S3197: ensureShopFeatureScripts memuat 22 file berurutan, di-cache, lalu isShopFeatureLoaded true', async () => {
  const ctx = loadBundlesVm();
  const calls = withSpy(ctx);
  const p1 = ctx.ensureShopFeatureScripts();
  const p2 = ctx.ensureShopFeatureScripts();
  assert.equal(p1, p2, 'promise harus di-cache');
  await p1;
  assert.deepEqual(calls.map((c) => c.split('?')[0]), EXPECTED_ORDER);
  assert.equal(ctx.isShopFeatureLoaded(), true);
  await ctx.ensureShopFeatureScripts();
  assert.equal(calls.length, 22, 'panggilan kedua tidak memuat ulang');
});

test('S3197: kegagalan memuat mereset cache sehingga bisa dicoba lagi', async () => {
  const ctx = loadBundlesVm();
  let fail = true;
  const calls = withSpy(ctx, (src, c) => (fail && c.length === 3 ? Promise.reject(new Error('jaringan putus')) : Promise.resolve()));
  await assert.rejects(ctx.ensureShopFeatureScripts(), /jaringan putus/);
  assert.equal(ctx.isShopFeatureLoaded(), false);
  fail = false;
  calls.length = 0;
  await ctx.ensureShopFeatureScripts();
  assert.equal(ctx.isShopFeatureLoaded(), true);
});

test('S3197: whenShopReady menjalankan callback setelah siap dan tidak melempar saat gagal', async () => {
  const ctx = loadBundlesVm();
  withSpy(ctx, () => Promise.reject(new Error('x')));
  let ran = false;
  const ok = await ctx.whenShopReady(() => { ran = true; });
  assert.equal(ok, false);
  assert.equal(ran, false);
  withSpy(ctx);
  assert.equal(await ctx.whenShopReady(() => { ran = true; }), true);
  assert.equal(ran, true);
});

test('S3197: renderPageContent(shop) sebelum modul termuat memuat Shop dulu dan tidak merender sub-tab', () => {
  const ctx = loadBundlesVm();
  const calls = withSpy(ctx, () => new Promise(() => {}));
  let rendered = 0;
  ctx.renderProductList = () => { rendered++; };
  ctx.getActivePageTab = () => 'etalase';
  ctx.renderPageContent('shop');
  assert.equal(rendered, 0);
  assert.ok(calls.length >= 1, 'harus memicu pemuatan modul Shop');
});

test('S3197: scheduleShopDemandLoad hanya jalan bila pengguna punya data Shop', () => {
  const ctx = loadBundlesVm();
  withSpy(ctx, () => new Promise(() => {}));
  evalIn(ctx, 'D.products = []; D.produsen = []; D.cobek = []; D.purchaseOrders = []; D.purchaseQuotes = []; D.inventoryTransfers = []; D.productStockCorrections = [];');
  assert.equal(ctx.scheduleShopDemandLoad(), false);
  evalIn(ctx, "D.products = [{id: 1, name: 'cobek'}];");
  assert.equal(ctx.scheduleShopDemandLoad(), true);
  assert.equal(ctx.scheduleShopDemandLoad(), false, 'tidak dijadwalkan dua kali');
});

test('S3197: ensureShopIfData -> true tanpa memuat bila tidak ada data; false bila gagal dimuat', async () => {
  const ctx = loadBundlesVm();
  const calls = withSpy(ctx, () => Promise.reject(new Error('gagal')));
  evalIn(ctx, 'D.products = []; D.produsen = []; D.cobek = []; D.purchaseOrders = []; D.purchaseQuotes = []; D.inventoryTransfers = []; D.productStockCorrections = [];');
  assert.equal(await ctx.ensureShopIfData(), true);
  assert.equal(calls.length, 0);
  evalIn(ctx, "D.products = [{id: 1}];");
  assert.equal(await ctx.ensureShopIfData(), false);
});

test('S3197: add_stok_cobek memuat Shop dulu (Promise) bila belum termuat', async () => {
  const ctx = loadBundlesVm();
  withSpy(ctx, () => Promise.reject(new Error('offline')));
  const r = evalIn(ctx, "CHAT_ACTION_HANDLERS.add_stok_cobek({productName:'x',qty:1})");
  assert.equal(typeof r.then, 'function');
  await assert.rejects(r, /gagal dimuat/);
});

test('S3197: pintu masuk transaksi memuat Shop (editTx, delTx, precheck, toggle) dan boot/restore menjadwalkan', () => {
  assert.match(read('modules/finance/transaksi.js'), /function editTx\(id\)\{[\s\S]{0,400}whenShopReady\(function\(\)\{editTx\(id\);\}\)/);
  assert.match(read('modules/finance/tx-list-cashflow.js'), /async function delTx[\s\S]{0,1800}ensureShopIfData\(\)/);
  const cart = read('modules/shop/cobek-tx-cart.js');
  assert.equal((cart.match(/Modul Shop sedang dimuat/g) || []).length, 2, 'kedua precheck harus menolak simpan sebelum modul siap');
  assert.equal((cart.match(/ensureShopFeatureScripts\(\)\.catch/g) || []).length, 4);
  assert.match(read('modules/shared/features-helpers-global-security.js'), /scheduleShopDemandLoad/);
  assert.match(read('modules/shared/backup-restore.js'), /scheduleShopDemandLoad/);
});

test('S3197: sw.js dan HTML satu versi build; file lazy Shop dimuat dengan sufiks ?v= bundle', async () => {
  // S3198: versi tidak lagi di-hardcode (build berikutnya menaikkan versi); yang dikunci: sw.js == index.html == sufiks lazy.
  const ver = read('sw.js').match(/kw-cache-v(\d+)/)[1];
  assert.match(read('index.html'), new RegExp('app-bundle-b\\.min\\.js\\?v=' + ver));
  const ctx = loadBundlesVm();
  const calls = withSpy(ctx);
  ctx.document.querySelector = (sel) => (/app-bundle-b/.test(sel) ? { getAttribute: () => 'app-bundle-b.min.js?v=' + ver } : null);
  await ctx.ensureShopFeatureScripts();
  assert.ok(calls.every((c) => c.endsWith('?v=' + ver)), calls[0]);
});

test('S3197: owner data-action modul Shop terdaftar di lazyOwnerLoaders (klik sebelum modul termuat memuatnya dulu)', () => {
  const src = read('modules/shared/features-helpers-global-security.js');
  const block = src.match(/const lazyOwnerLoaders=\{([\s\S]*?)\n\};/)[1];
  for (const o of ['ShopPurchaseCompare', 'ShopPurchaseReassign', 'DeliveryPlanUI', 'BusinessFlowPresenter', 'TripPresenter', 'ShopBusinessEnginePresenter']) {
    assert.match(block, new RegExp(o + ": typeof ensureShopFeatureScripts==='function'\\?ensureShopFeatureScripts:null"), o);
  }
});

test('S3197: gagal memuat Shop menghapus penanda render navigasi agar kembali ke Shop mencoba lagi', async () => {
  const ctx = loadBundlesVm();
  withSpy(ctx, () => Promise.reject(new Error('offline')));
  const pg = { dataset: { kwNavRenderedKey: 'k1' }, classList: { contains: () => true } };
  ctx.document.getElementById = (id) => (id === 'page-shop' ? pg : null);
  ctx.toast = () => {};
  ctx.renderPageContent('shop');
  await new Promise((r) => setImmediate(r));
  await new Promise((r) => setImmediate(r));
  assert.equal(pg.dataset.kwNavRenderedKey, undefined);
});
