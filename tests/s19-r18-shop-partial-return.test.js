'use strict';
// R18: returnSale mendukung beberapa retur parsial per penjualan dengan idempotensi per request.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function setup() {
  const D = {
    products: [{ id: 'p1', name: 'Produk', stock: 0 }],
    cobek: [{ id: 'sale-1', items: [{ productId: 'p1', qty: 10, unitCost: 2000, cogs: 20000 }] }],
    shopInventoryLedger: [], shopReturns: [], shopStockAdjustments: [], shopAuditTrail: [],
  };
  const loaded = loadSource([
    'modules/shop/shop-inventory-ledger.js',
    'modules/shop/generic/product-repository.js',
    'modules/shop/shop-sot-governance.js',
  ], { D, save() {} }, ['ShopSotGovernance', 'ProductRepository']);
  const G = loaded.ShopSotGovernance;
  return { D, G, repo: loaded.ProductRepository };
}

test('R18: dua retur parsial terpisah dijumlahkan, stok dan COGS reversal tepat', () => {
  const { D, G } = setup();
  const a = G.returnSale('sale-1', { returnId: 'ret-1', qtyByProduct: { p1: 3 } });
  const b = G.returnSale('sale-1', { returnId: 'ret-2', qtyByProduct: { p1: 2 } });
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.equal(D.products[0].stock, 5);
  assert.equal(D.shopReturns.length, 2);
  assert.equal(D.shopReturns.reduce((s, r) => s + r.totalCogsReversal, 0), 10000);
  assert.equal(D.cobek[0].returnCompletionStatus, 'PARTIAL');
  assert.equal(D.cobek[0].returnCogsReversed, 10000);
  assert.equal(b.remainingByProduct.p1, 5);
});

test('R18: retry returnId yang sama tidak menggandakan stok, ledger, atau return evidence', () => {
  const { D, G } = setup();
  const first = G.returnSale('sale-1', { returnId: 'ret-1', qtyByProduct: { p1: 3 } });
  const retry = G.returnSale('sale-1', { returnId: 'ret-1', qtyByProduct: { p1: 3 } });
  assert.equal(first.ok, true);
  assert.equal(retry.ok, true);
  assert.equal(retry.duplicate, true);
  assert.equal(D.products[0].stock, 3);
  assert.equal(D.shopInventoryLedger.length, 1);
  assert.equal(D.shopReturns.length, 1);
});

test('R18: return melebihi sisa qty ditolak tanpa perubahan', () => {
  const { D, G } = setup();
  assert.equal(G.returnSale('sale-1', { returnId: 'ret-1', qtyByProduct: { p1: 8 } }).ok, true);
  const r = G.returnSale('sale-1', { returnId: 'ret-2', qtyByProduct: { p1: 3 } });
  assert.equal(r.ok, false);
  assert.match(r.reason, /melebihi sisa/);
  assert.equal(D.products[0].stock, 8);
  assert.equal(D.shopInventoryLedger.length, 1);
  assert.equal(D.shopReturns.length, 1);
});

test('R18: retur penuh tercatat FULL hanya setelah seluruh qty semua produk kembali', () => {
  const { D, G } = setup();
  D.products.push({ id: 'p2', name: 'Produk 2', stock: 0 });
  D.cobek[0].items.push({ productId: 'p2', qty: 2, unitCost: 500, cogs: 1000 });
  const a = G.returnSale('sale-1', { returnId: 'ret-1', qtyByProduct: { p1: 10 } });
  assert.equal(a.ok, true);
  assert.equal(D.cobek[0].returnCompletionStatus, 'PARTIAL');
  const b = G.returnSale('sale-1', { returnId: 'ret-2', qtyByProduct: { p2: 2 } });
  assert.equal(b.ok, true);
  assert.equal(D.cobek[0].returnCompletionStatus, 'FULL');
  assert.deepEqual(D.products.map(p => p.stock), [10, 2]);
});

test('R18: kegagalan mutasi pada produk kedua me-rollback semua stok dan bukti return', () => {
  const { D, G, repo } = setup();
  D.products.push({ id: 'p2', name: 'Produk 2', stock: 0 });
  D.cobek[0].items.push({ productId: 'p2', qty: 2, unitCost: 500, cogs: 1000 });
  const original = repo.mutateStockDelta;
  let calls = 0;
  repo.mutateStockDelta = (...args) => {
    calls++;
    if (calls === 2) return { ok: false, reason: 'INJECTED_FAILURE' };
    return original.apply(repo, args);
  };
  try {
    const r = G.returnSale('sale-1', { returnId: 'ret-1', qtyByProduct: { p1: 3, p2: 1 } });
    assert.equal(r.ok, false);
    assert.match(r.reason, /INJECTED_FAILURE/);
    assert.deepEqual(D.products.map(p => p.stock), [0, 0]);
    assert.equal(D.shopInventoryLedger.length, 0);
    assert.equal(D.shopReturns.length, 0);
    assert.equal(D.shopAuditTrail.filter(a => a.action === 'SALE_RETURN').length, 0);
  } finally {
    repo.mutateStockDelta = original;
  }
});
