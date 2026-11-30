'use strict';
// S18-SHOP-08 (harness h8-T1): BusinessIntelligencePresenter.healthScore() toko kosong -> ok:false.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const FILES = ['modules/shared/ownership-engine.js', 'modules/shop/cobek-etalase.js', 'modules/shop/cobek-pricing.js', 'modules/shop/cobek-order.js', 'modules/shop/purchase-engine.js', 'modules/shop/inventory-engine.js', 'modules/shop/profit-engine.js', 'modules/shop/shop-business-engine-presenter.js', 'modules/shop/trip-presenter.js', 'modules/shop/business-flow-presenter-inventory.js', 'modules/shop/business-flow-presenter.js', 'modules/shop/business-intelligence-presenter.js'];
const mk = (D) => loadSource(FILES, { D, document: { getElementById: () => null }, escapeHtml: (s) => String(s), fmt: (n) => 'Rp ' + n, fmtFull: (n) => 'Rp ' + n, MONTHS: [] }, ['BusinessIntelligencePresenter']).BusinessIntelligencePresenter;
const base = () => ({ products: [], cobekKategori: [], cobek: [], produsen: [], accounts: [], transactions: [], profile: {}, piutang: [] });

test('S18-SHOP-08: toko kosong -> ok:false (bukan 100/100 Sehat)', () => {
  const h = mk(base()).healthScore();
  assert.strictEqual(h.ok, false);
  assert.strictEqual(h.score, null);
  assert.ok(!/Sehat/.test(h.label) || /Belum/.test(h.label));
});

test('S18-SHOP-08: kontrol — ada trip bulan ini -> ok:true dengan skor', () => {
  const now = new Date(); const ds = new Date(now.getFullYear(), now.getMonth(), now.getDate(), 12).toISOString();
  const D = base();
  D.cobek = [{ id: 'b', date: ds, total: 100000, profit: 30000, marginPct: 30, ongkir: 10000, delivered: true }];
  const h = mk(D).healthScore();
  assert.strictEqual(h.ok, true);
  assert.ok(Number.isFinite(h.score));
});
