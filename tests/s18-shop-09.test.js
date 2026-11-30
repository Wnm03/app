'use strict';
// S18-SHOP-09 (harness h8): satu definisi "margin tipis" (< ambang, termasuk rugi), ambang dari pengaturan.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const FILES = ['modules/shared/ownership-engine.js', 'modules/shop/cobek-etalase.js', 'modules/shop/cobek-pricing.js', 'modules/shop/cobek-order.js', 'modules/shop/purchase-engine.js', 'modules/shop/inventory-engine.js', 'modules/shop/profit-engine.js', 'modules/shop/shop-business-engine-presenter.js', 'modules/shop/trip-presenter.js', 'modules/shop/business-flow-presenter-inventory.js', 'modules/shop/business-flow-presenter.js', 'modules/shop/business-intelligence-presenter.js'];
const mk = (D) => loadSource(FILES, { D, save() {}, toast() {}, document: { getElementById: () => null }, escapeHtml: (s) => String(s), fmt: (n) => 'Rp ' + n, fmtFull: (n) => 'Rp ' + n, MONTHS: [] }, ['BusinessFlowPresenter', 'BusinessIntelligencePresenter', 'TripPresenter']);
const ds = () => { const n = new Date(); return new Date(n.getFullYear(), n.getMonth(), n.getDate(), 12).toISOString(); };
const data = (margins, profile = {}) => ({ products: [], cobekKategori: [], produsen: [], accounts: [], transactions: [], piutang: [], profile, cobek: margins.map((m, i) => ({ id: 't' + i, date: ds(), total: 100000, profit: m * 1000, marginPct: m, ongkir: 10000, delivered: true })) });

test('S18-SHOP-09: trip rugi (-20%) dihitung tipis, sama dengan TripPresenter', () => {
  const c = mk(data([-20, 30]));
  assert.strictEqual(c.BusinessFlowPresenter.costPricingKPI().thinMarginCount, 1);
  assert.strictEqual(c.TripPresenter.summary().thinMarginCount, 1);
});

test('S18-SHOP-09: Pricing Health Score tidak 100% bila ada trip rugi', () => {
  const c = mk(data([-20, 30]));
  const part = c.BusinessIntelligencePresenter.healthScore().parts.find((p) => p.key === 'pricing');
  assert.ok(part.score < 25);
});

test('S18-SHOP-09: ambang dari pengaturan (20) dipakai oleh kedua presenter', () => {
  const c = mk(data([15, 30], { aiDeliveryThinMarginThresholdPct: 20 }));
  assert.strictEqual(c.BusinessFlowPresenter.costPricingKPI().thinMarginCount, 1);
  assert.strictEqual(c.TripPresenter.summary().thinMarginCount, 1);
});

test('S18-SHOP-09: kontrol — margin 10% dan 30% dengan ambang default 10 tidak tipis', () => {
  const c = mk(data([10, 30]));
  assert.strictEqual(c.BusinessFlowPresenter.costPricingKPI().thinMarginCount, 0);
  assert.strictEqual(c.TripPresenter.summary().thinMarginCount, 0);
});
