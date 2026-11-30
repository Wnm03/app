'use strict';
// S18-SHOP-09 (default "KPI bulanan"): KPI Pricing dan sinyal margin terendah hanya menghitung trip bulan ini.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const FILES = ['modules/shared/ownership-engine.js', 'modules/shop/cobek-etalase.js', 'modules/shop/cobek-pricing.js', 'modules/shop/cobek-order.js', 'modules/shop/purchase-engine.js', 'modules/shop/inventory-engine.js', 'modules/shop/profit-engine.js', 'modules/shop/shop-business-engine-presenter.js', 'modules/shop/trip-presenter.js', 'modules/shop/business-flow-presenter-inventory.js', 'modules/shop/business-flow-presenter.js', 'modules/shop/business-intelligence-presenter.js'];
const mk = (D) => loadSource(FILES, { D, save() {}, toast() {}, document: { getElementById: () => null }, escapeHtml: (s) => String(s), fmt: (n) => 'Rp ' + n, fmtFull: (n) => 'Rp ' + n, MONTHS: [] }, ['BusinessFlowPresenter']).BusinessFlowPresenter;
const now = new Date();
const thisMonth = new Date(now.getFullYear(), now.getMonth(), 15, 12).toISOString();
const lastYear = new Date(now.getFullYear() - 1, now.getMonth(), 15, 12).toISOString();
const trip = (id, date, m) => ({ id, date, total: 100000, profit: m * 1000, marginPct: m, ongkir: 10000, delivered: true });
const data = (cobek) => ({ products: [], cobekKategori: [], produsen: [], accounts: [], transactions: [], piutang: [], profile: {}, cobek });

test('S18-SHOP-09: trip rugi tahun lalu tidak dihitung tipis pada KPI bulan ini', () => {
  const B = mk(data([trip('lama', lastYear, -30), trip('ini', thisMonth, 40)]));
  const k = B.costPricingKPI();
  assert.strictEqual(k.tripCount, 1);
  assert.strictEqual(k.thinMarginCount, 0);
});

test('S18-SHOP-09: tanpa trip bulan ini -> KPI Pricing ok:false', () => {
  const B = mk(data([trip('lama', lastYear, -30)]));
  assert.strictEqual(B.costPricingKPI().ok, false);
});

test('S18-SHOP-09: kontrol — trip rugi bulan ini tetap dihitung tipis', () => {
  const B = mk(data([trip('ini', thisMonth, -30), trip('ini2', thisMonth, 40)]));
  const k = B.costPricingKPI();
  assert.strictEqual(k.tripCount, 2);
  assert.strictEqual(k.thinMarginCount, 1);
});

test('S18-SHOP-09: aiDecisionSummary (kartu Decision) hanya memakai trip bulan ini', () => {
  const B = mk(data([trip('lama', lastYear, -30), trip('ini', thisMonth, 40)]));
  const ds = B.aiDecisionSummary();
  assert.strictEqual(ds.ok, true);
  assert.strictEqual(ds.lowestMargin.id, 'ini');
  assert.strictEqual(mk(data([trip('lama', lastYear, -30)])).aiDecisionSummary().ok, false);
});
