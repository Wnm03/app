'use strict';
// S3103 — P3 audit UX: Papan Harga di atas pembanding, nama anggaran tak pernah "undefined", placeholder cari Beranda muat.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs'), path = require('node:path');
const rd = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');

test('Papan Harga Kulak berada SEBELUM kartu pembanding per barang (kedua HTML)', () => {
  ['index.html', 'app_production.html'].forEach(f => {
    const s = rd(f);
    assert.ok(s.indexOf('id="pcBoardCard"') > 0 && s.indexOf('id="pcBoardCard"') < s.indexOf('Bandingkan untuk kebutuhan'), f);
    assert.ok(s.includes('id="pcCompareProduct"') && s.includes('id="pcNeedQty"'), f + ' pembanding lama tetap');
  });
});

test('placeholder pencarian Beranda singkat & sama di kedua HTML', () => {
  ['index.html', 'app_production.html'].forEach(f => {
    const s = rd(f);
    assert.ok(s.includes('placeholder="🔍 Cari fitur… (mis. kasir, sewa kios)"'), f);
    assert.ok(!s.includes('mis. sewa kios, kasir, backup'), f);
  });
});

test('spendingAnalysis: anggaran tanpa name memakai cat/category, terakhir "Anggaran tanpa nama" (tidak undefined)', () => {
  const src = rd('modules/finance/budget-recommendation-api.js');
  assert.ok(src.includes('Anggaran tanpa nama'));
  const { loadSource } = require('./helpers/loadSource');
  const ctx = loadSource(['modules/finance/budget-recommendation-api.js'], {}, ['BudgetRecommendationAPI']);
  const api = ctx.BudgetRecommendationAPI;
  api._budget = () => ({ ok: true, month: 12, year: 2026, totalLimit: 3, totalUsed: 0, totalSisa: 3, overallPct: 0, overCount: 0, items: [
    { id: 'a', cat: 'Makan', limit: 1, used: 0, sisa: 1, pct: 0 },
    { id: 'b', limit: 1, used: 0, sisa: 1, pct: 0 },
    { id: 'c', name: 'Transport', limit: 1, used: 0, sisa: 1, pct: 0 }] });
  const r = api.spendingAnalysis(12, 2026);
  const names = r.items.map(i => i.name).sort().join('|');
  assert.equal(names, 'Anggaran tanpa nama|Makan|Transport');
  assert.ok(!/undefined/.test(JSON.stringify(r.items.map(i => i.name))));
});

test('Papan Harga: barang dengan 1 supplier tidak diberi ⭐ termurah', () => {
  const { loadSource } = require('./helpers/loadSource');
  const d = { purchaseOrders: [], transactions: [], produsen: [{ id: 's1', name: 'Toko Alfa' }], products: [{ id: 'p1', name: 'Cobek', satuan: 'pcs', hargaByProdusen: { s1: 9000 } }] };
  const U = loadSource(['modules/shop/purchase-compare-engine.js', 'modules/shop/purchase-compare-ui.js'], { D: d, todayStr: () => '2026-12-04' }, ['ShopPurchaseCompare']).ShopPurchaseCompare;
  U._board.q = ''; U._board.mode = 'barang';
  assert.doesNotMatch(U.boardHtml(d), /⭐/);
});
