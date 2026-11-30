'use strict';
// S19 R16 — atomisitas: kegagalan syncShopSalePayment() tidak boleh meninggalkan
// penjualan/stok/piutang setengah berubah (jalur Keuangan dan Order-edit),
// dan rollback edit _saveTxInner() memulihkan D.cobek/D.piutang/D.products.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = f => fs.readFileSync(path.join(root, f), 'utf8');

function extract(file, name) {
  const lines = read(file).split('\n');
  const start = lines.findIndex(l => l.startsWith('function ' + name + '('));
  assert.ok(start >= 0, name + ' tidak ditemukan');
  let end = start;
  while (!(lines[end] === '}' && (lines[end + 1] === '' || lines[end + 1].startsWith('function ')))) end++;
  return lines.slice(start, end + 1).join('\n');
}
function makeCtx(payment) {
  const els = { txAddShopSale: { checked: true }, txShopSalePanel: { style: { display: 'block' } }, txShopSaleDP: { value: '4000' } };
  const D = { cobek: [{ id: 's1', total: 10000 }], piutang: [{ id: 'pi1', nilai: 6000, lunas: false }], products: [{ id: 'p', stock: 5 }], transactions: [{ id: 't1', amount: 4000 }] };
  const ctx = {
    D, console,
    BillDebtPiutangCanonicalWriter: { replace(key, rows) { D[key] = rows; return rows; } },
    document: { getElementById: id => els[id] || { value: '', style: {} } },
    curTxShopSaleCart: [{ productId: 'p' }],
    computeTxShopSaleTotals: () => ({ lines: [{ productId: 'p', name: 'A', qty: 1, harga: 10000, lineTotal: 10000 }], subtotal: 10000, diskon: 0, ongkir: 0, total: 10000, profit: 1 }),
    txShopSaleUnlinkRequested: () => false,
    recordShopSale: () => { // meniru mutasi recordShopSale: stok berkurang, cobek berubah
      D.products[0].stock = 4; D.cobek[0].total = 99999; return { ok: true, shopId: 's1' };
    },
    syncShopSalePayment: () => { D.piutang[0].nilai = 1; D.transactions[0].amount = 1; if (payment === 'throw') throw new Error('boom'); return payment; },
    toast: m => { ctx.last = m; }, fmt: n => String(n),
    renderProductList() {}, renderShop() {}, renderShopRecent() {},
  };
  vm.createContext(ctx);
  const src = ['captureShopSaleSnapshot', 'restoreShopSaleSnapshot', 'applyTxShopSaleFromTx'].map(n => extract('modules/shop/cobek-tx-cart.js', n)).join('\n');
  vm.runInContext(src + ';this.f=applyTxShopSaleFromTx;', ctx);
  return ctx;
}

for (const [label, payment] of [['respons gagal', { ok: false, reason: 'X', message: 'ditolak' }], ['sinkron melempar', 'throw']]) {
  test('R16: applyTxShopSaleFromTx — ' + label + ' => state dipulihkan dan error dilempar', () => {
    const ctx = makeCtx(payment);
    assert.throws(() => ctx.f('t1', '2026-11-29', 'a1', 'n', null), /SHOP_PAYMENT_SYNC_FAILED/);
    assert.equal(ctx.D.products[0].stock, 5);
    assert.equal(ctx.D.cobek[0].total, 10000);
    assert.equal(ctx.D.piutang[0].nilai, 6000);
    assert.equal(ctx.D.transactions[0].amount, 4000);
  });
}
test('R16: applyTxShopSaleFromTx — sukses tidak memulihkan apa pun', () => {
  const ctx = makeCtx({ ok: true, dp: 4000, sisa: 6000 });
  ctx.f('t1', '2026-11-29', 'a1', 'n', null);
  assert.equal(ctx.D.products[0].stock, 4);
  assert.match(ctx.last, /DP 4000/);
});
test('R16: Order edit memulihkan snapshot saat sinkron gagal (melempar / respons gagal)', () => {
  const src = read('modules/shop/cobek-order.js');
  assert.match(src, /_shopSnapEdit=isEdit&&typeof captureShopSaleSnapshot/);
  assert.match(src, /if\(isEdit\)\{if\(_shopSnapEdit\)restoreShopSaleSnapshot\(_shopSnapEdit\);throw err;\}/);
  assert.match(src, /if\(isEdit&&_shopSnapEdit\)restoreShopSaleSnapshot\(_shopSnapEdit\);/);
});
test('R16: rollback edit _saveTxInner memulihkan cobek/piutang/produk Shop', () => {
  const src = read('modules/finance/transaksi-b.js');
  for (const k of ['shopCobek', 'shopPiutang', 'shopProducts']) {
    assert.ok(src.includes('_serviceEditSnapshot.' + k + '!==null'), k + ' tidak dipulihkan');
  }
  assert.match(src, /_serviceMutationTouched=!!\(_shopSnapOn\|\|/);
});
