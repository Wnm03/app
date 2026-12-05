'use strict';
// S3116 — Harga investasi otomatis (InvestmentPriceFeed + InvestmentPriceUI).
// fetch di-inject: 0 akses jaringan. Fokus: opt-in, tidak menyentuh holding manual,
// gagal = harga lama dipertahankan, guard lompatan, TTL/backoff, konfigurasi form.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource } = require('./helpers/loadSource');

function makeCtx(D, extra = {}) {
  let saves = 0;
  const ctx = loadSource(
    ['modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/asset/investasi.js', 'modules/asset/investasi-price-feed.js'],
    Object.assign({ D, uid: () => 'id_' + Math.random().toString(36).slice(2), save: () => { saves++; } }, extra),
    ['Investment', 'InvestmentPriceFeed'],
  );
  ctx._saves = () => saves;
  return ctx;
}
const jsonRes = (o, ok = true, status = 200) => ({ ok, status, json: async () => o });
function fakeFetch(map, calls = []) {
  return async (url) => {
    calls.push(url);
    for (const k of Object.keys(map)) if (url.indexOf(k) === 0) {
      const v = map[k];
      if (v instanceof Error) throw v;
      return v;
    }
    return jsonRes({}, false, 404);
  };
}
const ER = { 'https://open.er-api.com/v6/latest/USD': jsonRes({ rates: { IDR: 16000, XAU: 1 / 3110.34768 } }) };
const cgOK = (o) => ({ 'https://api.coingecko.com/api/v3/simple/price': jsonRes(o) });

function seed() {
  const D = { investments: [], investmentTx: [], debts: [] };
  const ctx = makeCtx(D);
  const I = ctx.Investment;
  const btc = I.addHolding({ name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 46353, currentPrice: 46353 });
  const gold = I.addHolding({ name: 'Cincin', type: 'Emas', unit: 1, avgPrice: 3631000, currentPrice: 3631000 });
  const manual = I.addHolding({ name: 'BBCA', type: 'Saham', unit: 10, avgPrice: 9000, currentPrice: 9500 });
  return { D, ctx, I, F: ctx.InvestmentPriceFeed, btc, gold, manual };
}

test('buildConfig: validasi provider, faktor, simbol (alias ticker), kadar', () => {
  const { F } = seed();
  assert.equal(F.buildConfig({ provider: 'x', factor: 1 }).ok, false);
  assert.equal(F.buildConfig({ provider: 'crypto', symbol: 'BTC', factor: 0 }).ok, false);
  const c = F.buildConfig({ provider: 'crypto', symbol: 'BTC', factor: 0.001 });
  assert.equal(c.ok, true); assert.equal(c.config.symbol, 'bitcoin');
  assert.equal(F.buildConfig({ provider: 'crypto', symbol: '', factor: 1 }).ok, false);
  assert.equal(F.buildConfig({ provider: 'gold', factor: 5, purity: 1.5 }).ok, false);
  const g = F.buildConfig({ provider: 'gold', factor: 5, purity: 0.75 });
  assert.equal(g.ok, true); assert.equal(g.config.purity, 0.75);
  assert.equal(F.buildConfig({ provider: 'gold', factor: 5 }).config.purity, 1);
});

test('refresh kripto: currentPrice = harga IDR × faktor, holding manual tidak tersentuh', async () => {
  const { F, btc, manual } = seed();
  F.configure(btc.id, F.buildConfig({ provider: 'crypto', symbol: 'btc', factor: 0.0005 }).config);
  const calls = [];
  const r = await F.refresh({ force: true, fetchFn: fakeFetch(cgOK({ bitcoin: { idr: 1500000000 } }), calls) });
  assert.equal(r.updated.length, 1);
  assert.equal(btc.currentPrice, 750000);
  assert.equal(btc.priceSourceLabel, 'CoinGecko');
  assert.ok(btc.priceUpdatedAt);
  assert.equal(manual.currentPrice, 9500);
  assert.equal(calls.length, 1);
  assert.match(calls[0], /ids=bitcoin&vs_currencies=idr/);
});

test('refresh emas: spot × kurs / 31.1035 × gram × kadar; cadangan XAU dari er-api saat gold-api gagal', async () => {
  const { F, gold } = seed();
  F.configure(gold.id, F.buildConfig({ provider: 'gold', factor: 5, purity: 0.75 }).config);
  // gold-api OK: 3110.34768 USD/oz -> 100 USD/gram -> 1.6jt IDR/gram
  let r = await F.refresh({ force: true, fetchFn: fakeFetch(Object.assign({ 'https://api.gold-api.com/price/XAU': jsonRes({ price: 3110.34768 }) }, ER)) });
  assert.equal(r.updated.length, 1);
  assert.equal(gold.currentPrice, Math.round(1600000 * 5 * 0.75));
  // gold-api gagal -> cadangan XAU er-api (nilai sama)
  gold.currentPrice = 1; delete gold.priceUpdatedAt;
  r = await F.refresh({ force: true, fetchFn: fakeFetch(Object.assign({ 'https://api.gold-api.com/price/XAU': new Error('net') }, ER)) });
  assert.equal(gold.currentPrice, 6000000);
});

test('gagal fetch / simbol tak ditemukan: harga lama dipertahankan + priceError', async () => {
  const { F, btc } = seed();
  F.configure(btc.id, F.buildConfig({ provider: 'crypto', symbol: 'btc', factor: 1 }).config);
  let r = await F.refresh({ force: true, fetchFn: fakeFetch({ 'https://api.coingecko.com': new Error('offline') }) });
  assert.equal(r.failed.length, 1); assert.equal(btc.currentPrice, 46353); assert.ok(btc.priceError);
  r = await F.refresh({ force: true, fetchFn: fakeFetch(cgOK({})) });
  assert.equal(btc.currentPrice, 46353);
  r = await F.refresh({ force: true, fetchFn: fakeFetch({ 'https://api.coingecko.com': jsonRes({}, false, 429) }) });
  assert.match(btc.priceError, /429/);
});

test('guard lompatan >10x setelah pernah auto, tapi aktivasi pertama boleh', async () => {
  const { F, btc } = seed();
  F.configure(btc.id, F.buildConfig({ provider: 'crypto', symbol: 'btc', factor: 1 }).config);
  await F.refresh({ force: true, fetchFn: fakeFetch(cgOK({ bitcoin: { idr: 1000000 } })) });
  assert.equal(btc.currentPrice, 1000000); // dari 46353 (lump manual) -> boleh
  const r = await F.refresh({ force: true, fetchFn: fakeFetch(cgOK({ bitcoin: { idr: 50000000 } })) });
  assert.equal(r.failed.length, 1); assert.equal(btc.currentPrice, 1000000);
});

test('TTL: tidak fetch bila belum basi; fetch bila basi; backoff setelah gagal total', async () => {
  const { F, btc } = seed();
  F.configure(btc.id, F.buildConfig({ provider: 'crypto', symbol: 'btc', factor: 1 }).config);
  const calls = [];
  const ff = fakeFetch(cgOK({ bitcoin: { idr: 300000 } }), calls); // S3138 (#22): harga pertama harus <10x harga manual pada auto-refresh
  await F.refresh({ fetchFn: ff });
  assert.equal(calls.length, 1);
  const r2 = await F.refresh({ fetchFn: ff });
  assert.equal(calls.length, 1); assert.equal(r2.skipped, 1);
  btc.priceUpdatedAt = new Date(Date.now() - 7 * 3600 * 1000).toISOString();
  await F.refresh({ fetchFn: ff });
  assert.equal(calls.length, 2);
  // backoff
  btc.priceUpdatedAt = new Date(Date.now() - 7 * 3600 * 1000).toISOString();
  await F.refresh({ fetchFn: fakeFetch({ 'https://api.coingecko.com': new Error('x') }) });
  assert.ok(F._lastFailAt > 0);
  const calls3 = [];
  const out = await F.autoRefreshIfStale({ fetchFn: fakeFetch(cgOK({}), calls3) });
  assert.equal(out, null); assert.equal(calls3.length, 0);
});

test('tanpa holding auto: refresh tidak memanggil jaringan; configure(null) kembali manual', async () => {
  const { F, btc } = seed();
  const calls = [];
  const r = await F.refresh({ force: true, fetchFn: fakeFetch({}, calls) });
  assert.equal(calls.length, 0); assert.equal(r.updated.length, 0);
  F.configure(btc.id, F.buildConfig({ provider: 'crypto', symbol: 'btc', factor: 1 }).config);
  await F.refresh({ force: true, fetchFn: fakeFetch(cgOK({ bitcoin: { idr: 5 } })) });
  F.configure(btc.id, null);
  assert.equal(btc.autoPrice, undefined); assert.equal(btc.priceUpdatedAt, undefined);
  assert.equal(F.listEnabled().length, 0);
});

test('Investment.holdingValue memakai harga auto (nilai & ROI ikut berubah)', async () => {
  const { F, I, btc } = seed();
  F.configure(btc.id, F.buildConfig({ provider: 'crypto', symbol: 'btc', factor: 1 }).config);
  await F.refresh({ force: true, fetchFn: fakeFetch(cgOK({ bitcoin: { idr: 100000 } })) });
  assert.equal(I.holdingValue(btc), 100000);
});

test('batch: banyak koin = 1 request, dua provider = 2 grup', async () => {
  const { F, I, btc, gold } = seed();
  const eth = I.addHolding({ name: 'ETH', type: 'Kripto', unit: 1, avgPrice: 1, currentPrice: 1 });
  F.configure(btc.id, F.buildConfig({ provider: 'crypto', symbol: 'btc', factor: 1 }).config);
  F.configure(eth.id, F.buildConfig({ provider: 'crypto', symbol: 'eth', factor: 2 }).config);
  F.configure(gold.id, F.buildConfig({ provider: 'gold', factor: 1 }).config);
  const calls = [];
  const r = await F.refresh({ force: true, fetchFn: fakeFetch(Object.assign({ 'https://api.gold-api.com/price/XAU': jsonRes({ price: 3110.34768 }) }, ER, cgOK({ bitcoin: { idr: 10 }, ethereum: { idr: 7 } })), calls) });
  assert.equal(r.updated.length, 3);
  assert.equal(eth.currentPrice, 14);
  assert.equal(calls.filter((u) => u.indexOf('coingecko') > 0).length, 1);
});

// ---------- UI & wiring ----------
function uiCtx(h) {
  const els = {};
  const mk = (id) => ({ id, value: '', innerHTML: '', classList: { toggle() {}, contains: () => false }, style: {}, parentNode: null });
  const doc = { getElementById: (id) => (els[id] || (els[id] = mk(id))) };
  const ctx = loadSource(['modules/asset/investasi-price-feed.js', 'modules/asset/investasi-price-view.js'],
    { document: doc, escapeHtml: (s) => String(s), toast: () => {}, parseDecStr: (s) => parseFloat(String(s).replace(',', '.')) || 0, Investment: { getHoldings: () => [], getHolding: () => h || null } },
    ['InvestmentPriceFeed', 'InvestmentPriceUI']);
  ctx._els = els;
  return ctx;
}
test('readForm: kotak tak ada -> undefined (tidak mengubah); manual -> null; valid -> config; invalid -> error', () => {
  const c = uiCtx();
  c.document.getElementById = () => null; // kotak tidak ada di DOM
  const r = c.InvestmentPriceUI.readForm();
  assert.equal(r.ok, true); assert.equal(r.config, undefined);
});
test('readForm membaca elemen form', () => {
  const c = uiCtx();
  const E = c._els;
  const set = (id, v) => { c.document.getElementById(id).value = v; };
  set('investAutoProvider', '');
  const m = c.InvestmentPriceUI.readForm();
  assert.equal(m.ok, true); assert.equal(m.config, null);
  set('investAutoProvider', 'crypto'); set('investAutoSymbol', 'ETH'); set('investAutoFactor', '0,5'); set('investAutoPurity', '');
  const r = c.InvestmentPriceUI.readForm();
  assert.equal(r.ok, true); assert.equal(r.config.symbol, 'ethereum'); assert.equal(r.config.factor, 0.5);
  set('investAutoFactor', '');
  assert.equal(c.InvestmentPriceUI.readForm().ok, false);
  void E;
});

test('wiring statis: build list, CSP, hook list-view', () => {
  const R = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');
  const b = R('scripts/build.js');
  assert.ok(b.indexOf('modules/asset/investasi-price-feed.js') > b.indexOf("'modules/asset/investasi.js'"));
  assert.ok(b.indexOf('modules/asset/investasi-price-view.js') > b.indexOf('modules/asset/investasi-price-feed.js'));
  for (const f of ['index.html', 'app_production.html']) {
    const h = R(f);
    assert.match(h, /connect-src[^;]*https:\/\/api\.coingecko\.com/);
    assert.match(h, /connect-src[^;]*https:\/\/api\.gold-api\.com/);
    assert.match(h, /connect-src[^;]*https:\/\/open\.er-api\.com/);
  }
  const v = R('modules/asset/investasi-list-view.js');
  assert.match(v, /InvestmentPriceUI\.onListRender\(\)/);
  assert.match(v, /InvestmentPriceUI\.mountInModal\(h\)/);
  assert.match(v, /InvestmentPriceUI\.applyAfterSave/);
});

// S3138 (#22): penjaga lonjakan >10x juga berlaku pada pengambilan PERTAMA saat auto-refresh senyap;
// refresh manual (force) setelah pratinjau tetap boleh menerima harga pertama.
test('S3138 #22: harga pertama >10x ditolak pada auto-refresh, diterima pada refresh manual (force)', async () => {
  const { F, btc } = seed();
  F.configure(btc.id, F.buildConfig({ provider: 'crypto', symbol: 'btc', factor: 1 }).config);
  assert.ok(!btc.priceUpdatedAt);
  const before = btc.currentPrice;
  const r = await F.refresh({ fetchFn: fakeFetch(cgOK({ bitcoin: { idr: 90000000 } })) });
  assert.equal(r.failed.length, 1); assert.equal(r.updated.length, 0);
  assert.equal(btc.currentPrice, before);
  assert.match(btc.priceError, /pertama beda >10x/);
  const r2 = await F.refresh({ force: true, fetchFn: fakeFetch(cgOK({ bitcoin: { idr: 90000000 } })) });
  assert.equal(r2.updated.length, 1); assert.equal(btc.currentPrice, 90000000);
});
