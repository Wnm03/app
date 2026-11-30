'use strict';
// S18-SHOP-03 (harness h2-A): receivePurchaseOrderBatch() tidak boleh ok:true bila ada PO yang gagal.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

const FILES = ['modules/shared/ownership-engine.js', 'modules/shop/cobek-etalase.js', 'modules/shop/cobek-pricing.js', 'modules/shop/cobek-order.js', 'modules/shop/purchase-engine.js', 'modules/shop/inventory-engine.js', 'modules/shop/profit-engine.js', 'modules/shop/shop-business-engine-presenter.js', 'modules/shop/trip-presenter.js', 'modules/shop/shop-inventory-ledger.js',
      'modules/shop/generic/product-repository.js',
      'modules/shop/business-flow-presenter-inventory.js', 'modules/shop/business-flow-presenter.js'];
function mk(D, toasts = []) {
  return loadSource(FILES, { D, document: { getElementById: () => null }, escapeHtml: (s) => String(s), fmt: (n) => 'Rp ' + n, fmtFull: (n) => 'Rp ' + n, MONTHS: [], toast: (m) => toasts.push(m), save() {} }, ['BusinessFlowPresenter']).BusinessFlowPresenter;
}
const baseD = (p) => Object.assign({ products: [], cobekKategori: [], cobek: [], produsen: [], accounts: [], transactions: [], profile: {}, piutang: [] }, p);

test('S18-SHOP-03: 3 PO, produk PO kedua dihapus -> ok:false, daftar gagal berisi PO itu, PO lain tetap diterima', () => {
  const D = baseD({ products: [{ id: 'a', stock: 0 }, { id: 'b', stock: 0 }, { id: 'c', stock: 0 }] });
  const F = mk(D);
  const { batchId } = F.createPurchaseOrderBatch({ items: [{ productId: 'a', qty: 1 }, { productId: 'b', qty: 2 }, { productId: 'c', qty: 3 }] });
  const poB = D.purchaseOrders.find((p) => p.productId === 'b');
  D.products = D.products.filter((p) => p.id !== 'b');
  const r = F.receivePurchaseOrderBatch(batchId);
  assert.equal(r.ok, false);
  assert.deepEqual(Array.from(r.failed.map((f) => f.id)), [poB.id]);
  assert.equal(r.successCount, 2);
  assert.equal(r.failCount, 1);
  assert.equal(D.purchaseOrders.find((p) => p.productId === 'a').status, 'RECEIVED');
  assert.equal(D.purchaseOrders.find((p) => p.productId === 'c').status, 'RECEIVED');
});

test('S18-SHOP-03: semua berhasil -> ok:true, failed kosong (kontrak lama dipertahankan)', () => {
  const D = baseD({ products: [{ id: 'a', stock: 0 }, { id: 'b', stock: 0 }] });
  const F = mk(D);
  const { batchId } = F.createPurchaseOrderBatch({ items: [{ productId: 'a', qty: 1 }, { productId: 'b', qty: 2 }] });
  const r = F.receivePurchaseOrderBatch(batchId);
  assert.equal(r.ok, true);
  assert.equal(r.failed.length, 0);
  assert.equal(r.purchases.length, 2);
});

test('S18-SHOP-03: receivePurchaseOrderBatchFromUI menampilkan "N berhasil, M gagal"', async () => {
  const D = baseD({ products: [{ id: 'a', stock: 0 }, { id: 'b', stock: 0 }] });
  const toasts = [];
  const F = mk(D, toasts);
  const { batchId } = F.createPurchaseOrderBatch({ items: [{ productId: 'a', qty: 1 }, { productId: 'b', qty: 2 }] });
  D.products = D.products.filter((p) => p.id !== 'b');
  await F.receivePurchaseOrderBatchFromUI(batchId);
  assert.ok(toasts.some((t) => /1 berhasil, 1 gagal/.test(t)), JSON.stringify(toasts));
});
