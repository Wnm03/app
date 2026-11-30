'use strict';
// S18-SHOP-07 (harness h7): DeliveryPlanUI.onProductChange() harus MENGOSONGKAN dropdown produsen
// bila produk terpilih tidak punya produsenId, supaya TripEngine.plan tidak menerima produsenId produk sebelumnya.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

test('S18-SHOP-07: ganti produk A (punya produsen) ke B (tanpa produsen) -> dropdown kosong & plan tanpa produsenId lama', () => {
  const els = {};
  const mk = (id, v = '') => (els[id] = { id, value: v, innerHTML: '', classList: { add() {}, remove() {} }, style: {}, children: [] });
  ['dpProduct', 'dpProdusen', 'dpVehicle', 'dpQty', 'dpSummaryBox', 'dpNetProfitBox', 'dpAiBox', 'dpKmKonsumen', 'dpBiayaKmKonsumen', 'dpMarginPct', 'dpTaxStatus'].forEach((i) => mk(i));
  const D = {
    products: [{ id: 'A', name: 'A', produsenId: 'pr1' }, { id: 'B', name: 'B' }],
    produsen: [{ id: 'pr1', name: 'P1', jarakKm: 100, biayaPerKm: 1000 }],
    vehicles: [],
  };
  const calls = [];
  const ctx = {
    D, document: { getElementById: (i) => els[i] || null }, escapeHtml: (s) => String(s), fmt: (n) => 'Rp ' + n, openModal() {},
    TripEngine: { plan(p) { calls.push(JSON.parse(JSON.stringify(p))); return { ok: true, productName: p.productId, plan: {}, profit: { ok: false } }; } },
    ProfitEngine: { analyzeSale() { return { ok: false, reason: 'x' }; } },
  };
  const U = loadSource(['modules/shop/delivery-plan-ui.js'], ctx, ['DeliveryPlanUI']).DeliveryPlanUI;
  U.open();
  els.dpProduct.value = 'A'; U.onProductChange();
  assert.strictEqual(els.dpProdusen.value, 'pr1', 'produk A memilih produsen bawaan');
  els.dpProduct.value = 'B'; U.onProductChange();
  assert.strictEqual(els.dpProdusen.value, '', 'produk B tanpa produsen -> dropdown kosong');
  assert.ok(!calls[calls.length - 1].produsenId, 'TripEngine.plan tidak menerima produsenId lama');
});
