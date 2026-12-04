'use strict';
// S3117 — Pratinjau sebelum/sesudah harga otomatis (evaluateChange, preview, previewFromForm,
// gerbang konfirmasi di applyAfterSave). fetch di-inject: 0 akses jaringan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

const jsonRes = (o, ok = true, status = 200) => ({ ok, status, json: async () => o });
const cg = (o) => async () => jsonRes(o);

function make({ fetchFn, confirmAnswer = true } = {}) {
  const D = { investments: [], investmentTx: [], debts: [] };
  const els = {};
  const mk = (id) => ({ id, value: '', innerHTML: '', textContent: '', disabled: false, classList: { toggle() {}, contains: () => false }, style: {}, parentNode: null });
  const doc = { getElementById: (id) => (els[id] || (els[id] = mk(id))) };
  const confirms = [];
  const toasts = [];
  let saves = 0;
  const ctx = loadSource(
    ['modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/asset/investasi.js',
      'modules/asset/investasi-price-feed.js', 'modules/asset/investasi-price-view.js'],
    {
      D, uid: () => 'id_' + Math.random().toString(36).slice(2), save: () => { saves++; },
      document: doc, escapeHtml: (s) => String(s), toast: (m) => toasts.push(m),
      parseDecStr: (s) => parseFloat(String(s).replace(',', '.')) || 0,
      fetch: fetchFn, fmt: (n) => String(Math.round(n)),
      askConfirm: async (msg, o) => { confirms.push({ msg, o }); return confirmAnswer; },
    },
    ['Investment', 'InvestmentPriceFeed', 'InvestmentPriceUI'],
  );
  ctx._els = els; ctx._confirms = confirms; ctx._toasts = toasts; ctx._saves = () => saves;
  return ctx;
}

test('evaluateChange: ambang ok / warn / danger / bad / tanpa pembanding', () => {
  const F = make().InvestmentPriceFeed;
  assert.equal(F.evaluateChange(100, 100).level, 'ok');
  assert.equal(F.evaluateChange(100, 200).level, 'ok');
  assert.equal(F.evaluateChange(100, 201).level, 'warn');
  assert.equal(F.evaluateChange(100, 49).level, 'warn');
  assert.equal(F.evaluateChange(100, 1001).level, 'danger');
  assert.equal(F.evaluateChange(100, 9).level, 'danger');
  assert.equal(F.evaluateChange(100, 0).level, 'bad');
  assert.equal(F.evaluateChange(100, NaN).level, 'bad');
  const nb = F.evaluateChange(0, 500);
  assert.equal(nb.level, 'ok'); assert.ok(Number.isNaN(nb.ratio));
});

test('preview kripto: hitung nilai baru + rasio, TIDAK menulis apa pun', async () => {
  const c = make({ fetchFn: cg({ bitcoin: { idr: 1500000000 } }) });
  const h = c.Investment.addHolding({ name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 46353, currentPrice: 46353 });
  const before = c._saves();
  const r = await c.InvestmentPriceFeed.preview({ provider: 'crypto', symbol: 'bitcoin', factor: 0.00003 }, h.currentPrice);
  assert.equal(r.ok, true);
  assert.equal(r.to, 45000); assert.equal(r.from, 46353);
  assert.equal(r.level, 'ok');
  assert.equal(h.currentPrice, 46353); assert.equal(h.autoPrice, undefined); assert.equal(c._saves(), before);
});

test('preview: faktor salah (koin utuh, bukan pecahan) -> level danger', async () => {
  const c = make({ fetchFn: cg({ bitcoin: { idr: 1500000000 } }) });
  const r = await c.InvestmentPriceFeed.preview({ provider: 'crypto', symbol: 'bitcoin', factor: 1 }, 46353);
  assert.equal(r.ok, true); assert.equal(r.level, 'danger'); assert.ok(r.ratio > 10);
});

test('preview emas: spot × kurs ÷ 31,1035 × gram × kadar', async () => {
  const ff = async (u) => (u.indexOf('open.er-api.com') >= 0 ? jsonRes({ rates: { IDR: 16000, XAU: 1 / 3110.34768 } })
    : u.indexOf('gold-api.com') >= 0 ? jsonRes({ price: 3110.34768 }) : jsonRes({}, false, 404));
  const c = make({ fetchFn: ff });
  const r = await c.InvestmentPriceFeed.preview({ provider: 'gold', factor: 5, purity: 0.75 }, 3631000);
  // 3110.34768 USD/oz × 16000 / 31.1034768 = 1.6M per gram; × 5 × 0.75 = 6.000.000
  assert.equal(r.ok, true); assert.equal(r.to, 6000000);
});

test('preview gagal (HTTP error / simbol tak ada / tanpa fetch / cfg buruk): ok:false, tidak throw', async () => {
  const bad = make({ fetchFn: async () => jsonRes({}, false, 500) });
  const r1 = await bad.InvestmentPriceFeed.preview({ provider: 'crypto', symbol: 'bitcoin', factor: 1 }, 100);
  assert.equal(r1.ok, false); assert.match(r1.reason, /HTTP 500/);
  const none = make({ fetchFn: cg({}) });
  assert.equal((await none.InvestmentPriceFeed.preview({ provider: 'crypto', symbol: 'xyz', factor: 1 }, 100)).ok, false);
  const thrower = make({ fetchFn: async () => { throw new Error('offline'); } });
  assert.match((await thrower.InvestmentPriceFeed.preview({ provider: 'crypto', symbol: 'bitcoin', factor: 1 }, 100)).reason, /offline/);
  assert.equal((await none.InvestmentPriceFeed.preview(null, 100)).ok, false);
  assert.equal((await none.InvestmentPriceFeed.preview({ provider: 'nope', factor: 1 }, 100)).ok, false);
});

test('preview holding baru (tanpa harga lama): from null, level ok', async () => {
  const c = make({ fetchFn: cg({ bitcoin: { idr: 1000 } }) });
  const r = await c.InvestmentPriceFeed.preview({ provider: 'crypto', symbol: 'bitcoin', factor: 2 }, NaN);
  assert.equal(r.ok, true); assert.equal(r.from, null); assert.equal(r.level, 'ok'); assert.equal(r.to, 2000);
});

test('previewFromForm: tampil sebelum → sesudah, peringatan saat danger, data tidak berubah', async () => {
  const c = make({ fetchFn: cg({ bitcoin: { idr: 1500000000 } }) });
  const h = c.Investment.addHolding({ name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 46353, currentPrice: 46353 });
  // InvestmentListUI adalah global di sandbox: set lewat vm
  require('node:vm').runInContext('var InvestmentListUI = { editId: ' + JSON.stringify(h.id) + ' };', c);
  const set = (id, v) => { c.document.getElementById(id).value = v; };
  set('investAutoProvider', 'crypto'); set('investAutoSymbol', 'BTC'); set('investAutoFactor', '1');
  await c.InvestmentPriceUI.previewFromForm();
  const html = c._els.investAutoPreview.innerHTML;
  assert.match(html, /46353/); assert.match(html, /1500000000/); assert.match(html, /sangat besar/);
  assert.equal(h.currentPrice, 46353); assert.equal(h.autoPrice, undefined);
  set('investAutoFactor', '0.00003');
  await c.InvestmentPriceUI.previewFromForm();
  assert.doesNotMatch(c._els.investAutoPreview.innerHTML, /sangat besar|cukup besar/);
  set('investAutoFactor', '0');
  await c.InvestmentPriceUI.previewFromForm();
  assert.match(c._els.investAutoPreview.innerHTML, /Jumlah aset per unit/);
  set('investAutoProvider', '');
  await c.InvestmentPriceUI.previewFromForm();
  assert.equal(c._els.investAutoPreview.innerHTML, '');
});

test('applyAfterSave: nilai melonjak + user batal -> config TIDAK ditulis, harga tetap', async () => {
  const c = make({ fetchFn: cg({ bitcoin: { idr: 1500000000 } }), confirmAnswer: false });
  const h = c.Investment.addHolding({ name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 46353, currentPrice: 46353 });
  await c.InvestmentPriceUI.applyAfterSave(h.id, { provider: 'crypto', symbol: 'bitcoin', factor: 1 });
  assert.equal(c._confirms.length, 1);
  assert.match(c._confirms[0].msg, /46353/);
  assert.equal(h.autoPrice, undefined); assert.equal(h.currentPrice, 46353);
  assert.ok(c._toasts.some((t) => /tidak diterapkan/.test(t)));
});

test('applyAfterSave: nilai melonjak + user setuju -> config ditulis & harga diperbarui', async () => {
  const c = make({ fetchFn: cg({ bitcoin: { idr: 1500000000 } }), confirmAnswer: true });
  const h = c.Investment.addHolding({ name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 46353, currentPrice: 46353 });
  await c.InvestmentPriceUI.applyAfterSave(h.id, { provider: 'crypto', symbol: 'bitcoin', factor: 1 });
  assert.equal(c._confirms.length, 1);
  assert.equal(h.autoPrice.factor, 1); assert.equal(h.currentPrice, 1500000000);
});

test('applyAfterSave: nilai wajar -> tanpa konfirmasi, langsung diterapkan', async () => {
  const c = make({ fetchFn: cg({ bitcoin: { idr: 1500000000 } }) });
  const h = c.Investment.addHolding({ name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 46353, currentPrice: 46353 });
  await c.InvestmentPriceUI.applyAfterSave(h.id, { provider: 'crypto', symbol: 'bitcoin', factor: 0.00003 });
  assert.equal(c._confirms.length, 0);
  assert.equal(h.currentPrice, 45000); assert.ok(h.autoPrice);
});

test('applyAfterSave: pratinjau gagal (offline) tidak memblokir; harga lama tetap', async () => {
  const c = make({ fetchFn: async () => { throw new Error('offline'); } });
  const h = c.Investment.addHolding({ name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 46353, currentPrice: 46353 });
  await c.InvestmentPriceUI.applyAfterSave(h.id, { provider: 'crypto', symbol: 'bitcoin', factor: 1 });
  assert.equal(c._confirms.length, 0);
  assert.ok(h.autoPrice); assert.equal(h.currentPrice, 46353); assert.ok(h.priceError);
});

test('applyAfterSave: simpan ulang config yang sama pada holding auto -> tanpa pratinjau (hanya 1 fetch refresh)', async () => {
  let calls = 0;
  const c = make({ fetchFn: async () => { calls++; return jsonRes({ bitcoin: { idr: 1500000000 } }); } });
  const h = c.Investment.addHolding({ name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 46353, currentPrice: 46353 });
  const cfg = { provider: 'crypto', symbol: 'bitcoin', factor: 0.00003 };
  await c.InvestmentPriceUI.applyAfterSave(h.id, cfg);
  assert.equal(calls, 2); // pratinjau + refresh (aktivasi pertama)
  await c.InvestmentPriceUI.applyAfterSave(h.id, Object.assign({}, cfg));
  assert.equal(calls, 3); // hanya refresh
  assert.equal(c._confirms.length, 0);
  assert.equal(h.currentPrice, 45000);
});

test('applyAfterSave: kembali ke manual (config null) tidak memicu pratinjau', async () => {
  const c = make({ fetchFn: cg({ bitcoin: { idr: 1500000000 } }) });
  const h = c.Investment.addHolding({ name: 'BTC', type: 'Kripto', unit: 1, avgPrice: 46353, currentPrice: 46353 });
  await c.InvestmentPriceUI.applyAfterSave(h.id, { provider: 'crypto', symbol: 'bitcoin', factor: 0.00003 });
  await c.InvestmentPriceUI.applyAfterSave(h.id, null);
  assert.equal(c._confirms.length, 0); assert.equal(h.autoPrice, undefined);
});

test('format rupiah: fmt() yang sudah berawalan "Rp" tidak digandakan', () => {
  const c = make();
  require('node:vm').runInContext("fmt = (n) => 'Rp ' + n;", c);
  const html = c.InvestmentPriceUI._previewHtml({ ok: true, from: 1000, to: 2000, ratio: 2, level: 'ok' }, 'X');
  assert.doesNotMatch(html, /Rp Rp/); assert.match(html, /Rp 1000/);
});
