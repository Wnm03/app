'use strict';
// S18-SHOP-04 + S18-SHOP-06 (harness h6 + retry opname): ShopSotGovernance.adjustStock().
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const mk = (D) => loadSource(['modules/shop/shop-inventory-ledger.js', 'modules/shop/generic/product-repository.js', 'modules/shop/shop-sot-governance.js'],
  { D, save() {} }, ['ShopSotGovernance']).ShopSotGovernance;

test('S18-SHOP-06: stok 2, adjust -5 -> record memakai delta aktual {delta:-2,before:2,after:0}', () => {
  const D = { products: [{ id: 'p', stock: 2 }], shopInventoryLedger: [] };
  const r = mk(D).adjustStock('p', -5, { reason: 'koreksi' });
  assert.ok(r.ok);
  assert.strictEqual(D.products[0].stock, 0);
  assert.deepStrictEqual([r.adjustment.delta, r.adjustment.before, r.adjustment.after], [-2, 2, 0]);
});

test('S18-SHOP-06: adjust normal (+3 dari 4) tetap {delta:3,before:4,after:7}', () => {
  const D = { products: [{ id: 'p', stock: 4 }], shopInventoryLedger: [] };
  const r = mk(D).adjustStock('p', 3, { reason: 'terima' });
  assert.deepStrictEqual([r.adjustment.delta, r.adjustment.before, r.adjustment.after], [3, 4, 7]);
});

test('S18-SHOP-04: retry dengan idempotencyKey sama -> tanpa record & audit ganda', () => {
  const D = { products: [{ id: 'p', stock: 5 }], shopInventoryLedger: [] };
  const G = mk(D);
  const r1 = G.adjustStock('p', 2, { reason: 'opname', idempotencyKey: 'opname:o1:p' });
  const r2 = G.adjustStock('p', 2, { reason: 'opname', idempotencyKey: 'opname:o1:p' });
  assert.ok(r1.ok && r2.ok);
  assert.strictEqual(r2.duplicate, true);
  assert.strictEqual(D.products[0].stock, 7, 'stok tidak bertambah dua kali');
  assert.strictEqual(D.shopStockAdjustments.length, 1, 'record adjustment tidak ganda');
  const audits = D.shopAuditTrail.filter((a) => a && a.action === 'STOCK_ADJUSTMENT');
  assert.strictEqual(audits.length, 1, 'audit STOCK_ADJUSTMENT tidak ganda');
});
