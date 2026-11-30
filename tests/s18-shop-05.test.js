'use strict';
// S18-SHOP-05 (harness h5): locationSummary() per arah transfer; createInventoryTransfer() menolak from === to.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const FILES = ['modules/shared/ownership-engine.js', 'modules/shop/cobek-etalase.js', 'modules/shop/cobek-pricing.js', 'modules/shop/cobek-order.js', 'modules/shop/purchase-engine.js', 'modules/shop/inventory-engine.js', 'modules/shop/profit-engine.js', 'modules/shop/shop-business-engine-presenter.js', 'modules/shop/trip-presenter.js', 'modules/shop/business-flow-presenter-inventory.js', 'modules/shop/business-flow-presenter.js'];
const mk = (D) => loadSource(FILES, { D, save() {}, toast() {}, document: { getElementById: () => null }, escapeHtml: (s) => String(s), fmt: (n) => 'Rp ' + n, fmtFull: (n) => 'Rp ' + n, MONTHS: [] }, ['BusinessFlowPresenter']).BusinessFlowPresenter;
const base = () => ({ products: [{ id: 'a', name: 'A', stock: 10 }], cobekKategori: [], cobek: [], produsen: [], accounts: [], transactions: [], profile: {}, piutang: [] });

test('S18-SHOP-05: transfer Pekalongan -> Magelang yang diterima menghasilkan magelangQty:10, bukan pekalonganQty:10', () => {
  const D = base(); const B = mk(D);
  const r = B.createInventoryTransfer({ items: [{ productId: 'a', qty: 10 }], from: 'PEKALONGAN_STORAGE', to: 'MAGELANG_STORAGE' });
  assert.ok(r.ok);
  B.receiveTransfer(D.inventoryTransfers[0].id);
  const s = B.locationSummary();
  assert.strictEqual(s.magelangQty, 10);
  assert.strictEqual(s.pekalonganQty, 0);
  assert.strictEqual(s.onTripQty, 0);
});

test('S18-SHOP-05: kontrol arah normal Magelang -> Pekalongan: on trip lalu diterima', () => {
  const D = base(); const B = mk(D);
  B.createInventoryTransfer({ items: [{ productId: 'a', qty: 4 }], from: 'MAGELANG_STORAGE', to: 'PEKALONGAN_STORAGE' });
  let s = B.locationSummary();
  assert.deepStrictEqual([s.magelangQty, s.onTripQty, s.pekalonganQty], [6, 4, 0]);
  B.receiveTransfer(D.inventoryTransfers[0].id);
  s = B.locationSummary();
  assert.deepStrictEqual([s.magelangQty, s.onTripQty, s.pekalonganQty], [6, 0, 4]);
});

test('S18-SHOP-05: bolak-balik (Mag->Pek diterima lalu Pek->Mag diterima) kembali ke Magelang penuh', () => {
  const D = base(); const B = mk(D);
  B.createInventoryTransfer({ items: [{ productId: 'a', qty: 4 }], from: 'MAGELANG_STORAGE', to: 'PEKALONGAN_STORAGE' });
  B.receiveTransfer(D.inventoryTransfers[0].id);
  B.createInventoryTransfer({ items: [{ productId: 'a', qty: 4 }], from: 'PEKALONGAN_STORAGE', to: 'MAGELANG_STORAGE' });
  B.receiveTransfer(D.inventoryTransfers[1].id);
  const s = B.locationSummary();
  assert.deepStrictEqual([s.magelangQty, s.onTripQty, s.pekalonganQty], [10, 0, 0]);
});

test('S18-SHOP-05: from === to ditolak, tidak ada transfer tercatat', () => {
  const D = base(); const B = mk(D);
  const r = B.createInventoryTransfer({ items: [{ productId: 'a', qty: 1 }], from: 'MAGELANG_STORAGE', to: 'MAGELANG_STORAGE' });
  assert.strictEqual(r.ok, false);
  assert.strictEqual((D.inventoryTransfers || []).length, 0);
});
