'use strict';
// S19 R15 — regresi R14: toast akhir applyTxShopSaleFromTx() memakai `dp` yang
// tidak lagi dideklarasikan -> ReferenceError saat DP < total. Tes ini menjalankan
// fungsi asli di vm TANPA auto-stub identifier, jadi variabel tak terdefinisi tertangkap.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

function loadFn() {
  const lines = fs.readFileSync(path.join(__dirname, '..', 'modules/shop/cobek-tx-cart.js'), 'utf8').split('\n');
  const start = lines.findIndex(l => l.startsWith('function applyTxShopSaleFromTx'));
  assert.ok(start >= 0);
  let end = start;
  while (!(lines[end] === '}' && lines[end + 1] === '')) end++;
  return lines.slice(start, end + 1).join('\n');
}
function run(dpValue, payment) {
  const els = { txAddShopSale: { checked: true }, txShopSalePanel: { style: { display: 'block' } }, txShopSaleDP: { value: dpValue } };
  const ctx = {
    document: { getElementById: id => els[id] || { value: '', style: {} } },
    curTxShopSaleCart: [{ productId: 'p' }], D: { cobek: [], products: [] },
    computeTxShopSaleTotals: () => ({ lines: [{ productId: 'p', name: 'A', qty: 1, harga: 10000, lineTotal: 10000 }], subtotal: 10000, diskon: 0, ongkir: 0, total: 10000, profit: 1 }),
    txShopSaleUnlinkRequested: () => false, recordShopSale: () => ({ ok: true, shopId: 's1' }),
    syncShopSalePayment: () => payment, toast: m => { ctx.last = m; }, fmt: n => 'Rp' + n,
    captureShopSaleSnapshot: () => ({}), restoreShopSaleSnapshot: () => true,
    renderProductList() {}, renderShop() {}, renderShopRecent() {},
  };
  vm.createContext(ctx);
  vm.runInContext(loadFn() + ';this.f=applyTxShopSaleFromTx;', ctx);
  ctx.f('t1', '2026-11-29', 'a1', 'n', null);
  return ctx.last;
}

test('R15: DP sebagian tidak melempar ReferenceError dan toast memuat DP', () => {
  const msg = run('4000', { ok: true, dp: 4000, sisa: 6000 });
  assert.match(msg, /DP Rp4000/);
  assert.match(msg, /sisa piutang Rp6000/);
});
test('R15: DP penuh tetap tercatat tanpa rincian piutang', () => {
  const msg = run('', { ok: true, dp: 10000, sisa: 0 });
  assert.match(msg, /Penjualan tercatat/);
  assert.doesNotMatch(msg, /sisa piutang/);
});
test('R15: sumber tidak lagi memakai fmt(dp) tanpa deklarasi', () => {
  assert.doesNotMatch(loadFn(), /fmt\(dp\)/);
});
