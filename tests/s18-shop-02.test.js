'use strict';
// S18-SHOP-02 (harness h1): approveOpname() atomik — validasi semua baris dulu; gagal = tanpa perubahan, status tetap COUNTING.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const mk = (D) => loadSource(['modules/shop/shop-inventory-ledger.js', 'modules/shop/generic/product-repository.js', 'modules/shop/shop-sot-governance.js'],
  { D, save() {} }, ['ShopSotGovernance']).ShopSotGovernance;

function opnameWith(G, D, productIds, physical) {
  const o = G.startOpname({ note: 't' }).opname;
  productIds.forEach((id, i) => G.countOpname(o.id, id, physical[i]));
  return o;
}

test('S18-SHOP-02: produk baris ke-2 dihapus sebelum approve -> tanpa perubahan stok, status tetap COUNTING', () => {
  const D = { products: [{ id: 'a', stock: 5 }, { id: 'b', stock: 5 }, { id: 'c', stock: 5 }], shopInventoryLedger: [] };
  const G = mk(D);
  const o = opnameWith(G, D, ['a', 'b', 'c'], [8, 9, 1]);
  D.products = D.products.filter((p) => p.id !== 'b'); // produk dihapus setelah dihitung
  const r = G.approveOpname(o.id);
  assert.strictEqual(r.ok, false);
  assert.deepStrictEqual(Array.from(r.invalidLines), ['b']);
  assert.strictEqual(D.products.find((p) => p.id === 'a').stock, 5, 'baris a TIDAK ikut berubah');
  assert.strictEqual(D.products.find((p) => p.id === 'c').stock, 5, 'baris c TIDAK ikut berubah');
  assert.strictEqual(o.status, 'COUNTING');
  assert.strictEqual((D.shopStockAdjustments || []).length, 0);
  assert.strictEqual(D.shopInventoryLedger.length, 0);
});

test('S18-SHOP-02: approve normal tetap mengubah semua baris, APPROVED, idempotency key opname:<id>:<productId>', () => {
  const D = { products: [{ id: 'a', stock: 5 }, { id: 'b', stock: 5 }], shopInventoryLedger: [] };
  const G = mk(D);
  const o = opnameWith(G, D, ['a', 'b'], [8, 2]);
  const r = G.approveOpname(o.id);
  assert.ok(r.ok);
  assert.strictEqual(D.products[0].stock, 8);
  assert.strictEqual(D.products[1].stock, 2);
  assert.strictEqual(o.status, 'APPROVED');
  assert.strictEqual(D.shopStockAdjustments.length, 2);
  assert.ok(D.shopStockAdjustments.every((a) => /^opname:/.test(a.refId)));
  assert.ok(G.approveOpname(o.id).duplicate, 'approve ulang = duplicate');
});

test('R18: kegagalan mutasi pada baris tengah me-rollback seluruh stok, ledger, adjustment, dan audit', () => {
  const D = { products: [{ id: 'a', stock: 5 }, { id: 'b', stock: 5 }, { id: 'c', stock: 5 }], shopInventoryLedger: [] };
  const G = mk(D);
  const o = opnameWith(G, D, ['a', 'b', 'c'], [8, 9, 1]);
  const originalAdjust = G.adjustStock.bind(G);
  let calls = 0;
  G.adjustStock = (...args) => {
    calls++;
    if (calls === 2) return { ok: false, reason: 'INJECTED_LEDGER_FAILURE' };
    return originalAdjust(...args);
  };
  const r = G.approveOpname(o.id);
  assert.equal(r.ok, false);
  assert.equal(r.reason, 'INJECTED_LEDGER_FAILURE');
  assert.deepEqual(D.products.map(p => p.stock), [5, 5, 5]);
  assert.equal(D.shopInventoryLedger.length, 0);
  assert.equal(D.shopStockAdjustments.length, 0);
  assert.equal(D.shopAuditTrail.filter(a => a.action === 'STOCK_ADJUSTMENT').length, 0);
  assert.equal(o.status, 'COUNTING');
});

test('R18: exception saat mutasi opname juga me-rollback semua perubahan sebelumnya', () => {
  const D = { products: [{ id: 'a', stock: 5 }, { id: 'b', stock: 5 }], shopInventoryLedger: [] };
  const G = mk(D);
  const o = opnameWith(G, D, ['a', 'b'], [8, 2]);
  const originalAdjust = G.adjustStock.bind(G);
  let calls = 0;
  G.adjustStock = (...args) => {
    calls++;
    if (calls === 2) throw new Error('INJECTED_THROW');
    return originalAdjust(...args);
  };
  const r = G.approveOpname(o.id);
  assert.equal(r.ok, false);
  assert.match(r.reason, /INJECTED_THROW/);
  assert.deepEqual(D.products.map(p => p.stock), [5, 5]);
  assert.equal(D.shopInventoryLedger.length, 0);
  assert.equal(D.shopStockAdjustments.length, 0);
  assert.equal(D.shopAuditTrail.filter(a => a.action === 'STOCK_ADJUSTMENT').length, 0);
  assert.equal(o.status, 'COUNTING');
});
