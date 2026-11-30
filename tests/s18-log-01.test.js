'use strict';
// S18-LOG-01: briefing menggunakan laba snapshot order Shop (termasuk HPP) dan basis margin tanpa ongkir.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

function setup(order) {
  const idb = {};
  const IDBStore = { async get(k) { return idb[k]; }, async set(k, v) { idb[k] = JSON.parse(JSON.stringify(v)); return true; } };
  const ctx = { IDBStore, console: { log() {}, warn() {}, error() {} }, D: { cobek: order ? [order] : [], transactions: [], accounts: [], products: [] }, save() {} };
  return loadSource(['modules/ai/ai-core.js', 'modules/ai/ai-decision-engine.js', 'modules/logistics/logistics-engine.js', 'modules/ai/ai-service.js'], ctx, ['AIService']).AIService;
}
const ORDER = { id: 1, items: [{ productId: 'a', qty: 1 }], delivered: false, subtotal: 100000, diskon: 10000, ongkir: 5000, total: 95000, profit: 30000 };

test('S18-LOG-01: dailyBriefing() memakai laba snapshot order dan basis margin tanpa ongkir', async () => {
  const b = await setup(Object.assign({}, ORDER)).dailyBriefing();
  const d = b.deliverySummary;
  assert.ok(d, 'deliverySummary ada');
  assert.strictEqual(d.profit.penjualanBersih, 90000, 'basis laba = subtotal setelah diskon, tanpa ongkir');
  assert.strictEqual(d.profit.profitBersih, 30000, 'laba harus memakai snapshot order, bukan omzet tanpa HPP');
  assert.strictEqual(d.profit.marginPct, 33.33, 'margin memakai penjualan bersih tanpa ongkir');
  assert.strictEqual(d.profit.source, 'shop-order-snapshot');
  assert.strictEqual(d.orderProfit, 30000, 'order.profit diteruskan apa adanya');
  assert.strictEqual(d.sourceOrderId, 1);
});

test('S18-LOG-01: simulate() memakai baseline yang sama (total net, orderProfit diteruskan)', async () => {
  const r = await setup(Object.assign({}, ORDER)).simulate({});
  const d = r.deliverySimulation;
  assert.ok(d, 'deliverySimulation ada');
  assert.strictEqual(d.profit.penjualanBersih, 95000);
  assert.strictEqual(d.orderProfit, 30000);
});

test('S18-LOG-01: kontrol — diskon yang diberikan pemanggil lewat ctx.delivery tetap dihormati', async () => {
  const r = await setup(Object.assign({}, ORDER)).simulate({ delivery: { diskon: 5000 } });
  assert.strictEqual(r.deliverySimulation.profit.penjualanBersih, 90000);
});

test('S18-LOG-01: tanpa order tertunda -> deliverySummary null (perilaku lama)', async () => {
  const b = await setup(null).dailyBriefing();
  assert.strictEqual(b.deliverySummary, null);
});
