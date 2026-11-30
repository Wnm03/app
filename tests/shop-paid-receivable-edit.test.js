'use strict';
// S19 #99/#101 — perilaku edit penjualan Shop dengan piutang lunas.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { loadSource, extractFunctionAutoStub } = require('./helpers/loadSource');

function paidFixture() {
  const els = {
    txAddShopSale: { checked: true }, txShopSalePanel: { style: { display: 'block' } },
    txShopSaleDP: { value: '20000' }, txShopSaleDiskon: { value: '0' }, txShopSaleOngkir: { value: '0' },
  };
  const D = {
    accounts: [{ id: 'acc1', name: 'Kas' }],
    products: [{ id: 'prod1', name: 'Cobek', stock: 5, hargaBeli: 5000, hargaJual: 10000 }],
    transactions: [
      { id: 'dp1', type: 'income', amount: 20000, accountId: 'acc1', date: '2026-10-25', cobekLinkId: 'sale1' },
      { id: 'pay1', type: 'income', amount: 80000, accountId: 'acc1', date: '2026-10-25', cobekPayoffId: 'sale1' },
    ],
    cobek: [{ id: 'sale1', txLinkId: 'dp1', piutangLinkId: 'pi1', total: 100000, accountId: 'acc1', date: '2026-10-25', dpAmount: 20000 }],
    piutang: [{ id: 'pi1', nilai: 80000, lunas: true, linkedPayoffTxId: 'pay1' }],
  };
  const env = loadSource(
    ['modules/shop/cobek-tx-cart.js', 'modules/shop/cobek-order.js'],
    { D, document: { getElementById: id => els[id] || null } },
    ['validateTxShopSalePaidEdit', 'curTxShopSaleCart', 'syncShopSalePayment', 'computeTxShopSaleTotals'],
  );
  env.curTxShopSaleCart.push({ productId: 'prod1', name: 'Cobek', qty: 10, harga: 10000 });
  return { D, els, env };
}

test('S19 #99: sync order dengan DP sama mempertahankan piutang lunas dan transaksi payoff', () => {
  const { D, env } = paidFixture();
  const result = env.syncShopSalePayment({
    shopId: 'sale1', txId: 'dp1', existingTxId: 'dp1', existingPiutangId: 'pi1',
    dpRaw: '20000', total: 100000, accountId: 'acc1', customerName: 'Dedi',
    date: '2026-10-25', itemSummary: 'catatan diperbarui',
  });
  assert.equal(result.ok, true);
  assert.equal(result.preservedPaid, true);
  assert.equal(D.piutang[0].lunas, true);
  assert.equal(D.piutang[0].linkedPayoffTxId, 'pay1');
  assert.deepEqual(D.transactions.map(t => t.id), ['dp1', 'pay1']);
  assert.equal(D.transactions[0].amount, 20000);
  assert.equal(D.transactions[1].amount, 80000);
});

test('S19 #99: sync order menolak perubahan DP setelah piutang lunas tanpa membalik kas', () => {
  const { D, env } = paidFixture();
  const before = JSON.stringify(D.transactions);
  const result = env.syncShopSalePayment({
    shopId: 'sale1', txId: 'dp1', existingTxId: 'dp1', existingPiutangId: 'pi1',
    dpRaw: '30000', total: 100000, accountId: 'acc1', customerName: 'Dedi',
    date: '2026-10-25', itemSummary: 'nominal berubah',
  });
  assert.equal(result.ok, false);
  assert.equal(result.reason, 'PAID_RECEIVABLE_AMOUNT_LOCKED');
  assert.equal(JSON.stringify(D.transactions), before);
  assert.equal(D.piutang[0].lunas, true);
});

test('S19 #101: edit transaksi tertaut dengan nominal, akun, tanggal, dan sisa piutang sama diizinkan', () => {
  const { env } = paidFixture();
  assert.equal(env.validateTxShopSalePaidEdit(
    { id: 'dp1', type: 'income', amount: 20000, accountId: 'acc1', date: '2026-10-25', cobekLinkId: 'sale1' },
    { type: 'income', payMethod: 'tunai', amount: 20000, accountId: 'acc1', date: '2026-10-25' },
  ), null);
});

test('S19 #101: edit nominal DP, akun, tanggal, atau total yang mengubah sisa piutang ditolak', () => {
  const { env, els } = paidFixture();
  const tx = { id: 'dp1', type: 'income', amount: 20000, accountId: 'acc1', date: '2026-10-25', cobekLinkId: 'sale1' };
  const variants = [
    { type: 'income', payMethod: 'tunai', amount: 30000, accountId: 'acc1', date: '2026-10-25' },
    { type: 'income', payMethod: 'tunai', amount: 20000, accountId: 'acc2', date: '2026-10-25' },
    { type: 'income', payMethod: 'tunai', amount: 20000, accountId: 'acc1', date: '2026-10-26' },
    { type: 'expense', payMethod: 'tunai', amount: 20000, accountId: 'acc1', date: '2026-10-25' },
  ];
  for (const next of variants) assert.match(env.validateTxShopSalePaidEdit(tx, next), /sudah lunas/);
  els.txShopSaleDP.value = '30000';
  assert.match(env.validateTxShopSalePaidEdit(tx, { type: 'income', amount: 20000, accountId: 'acc1', date: '2026-10-25' }), /sudah lunas/);
});

test('S19 #101: applyTxShopSaleFromTx memakai satu helper sinkronisasi DP/piutang', () => {
  const calls = [];
  const apply = extractFunctionAutoStub('modules/shop/cobek-tx-cart.js', 'applyTxShopSaleFromTx', {
    D: { transactions: [], piutang: [], cobek: [{ id: 'sale1', piutangLinkId: 'pi1' }] },
    uid: () => 'new-piutang',
    document: { getElementById(id) {
      const els = {
        txAddShopSale: { checked: true }, txShopSalePanel: { style: { display: 'block' } },
        txShopSaleDP: { value: '20000' }, txShopSaleCustName: { value: 'Dedi' },
        txShopSaleCustPhone: { value: '' }, txShopSaleCustAddr: { value: '' },
      };
      return els[id] || null;
    } },
    curTxShopSaleCart: [{ productId: 'prod1', name: 'Cobek', qty: 10, harga: 10000 }],
    txShopSaleUnlinkRequested: () => false,
    computeTxShopSaleTotals: () => ({ lines: [{ productId: 'prod1', name: 'Cobek', qty: 10, harga: 10000, lineTotal: 100000 }], subtotal: 100000, diskon: 0, ongkir: 0, total: 100000, profit: 50000 }),
    recordShopSale: () => ({ ok: true, shopId: 'sale1' }),
    BillDebtPiutangCanonicalWriter: { add() {}, updateById() {}, removeById() {} },
    syncShopSalePayment: o => { calls.push(o); return { ok: true, dp: 20000, sisa: 80000 }; },
    Piutang: { renderList() {} }, renderProductList() {}, renderShop() {}, renderShopRecent() {},
    toast() {}, fmt: x => String(x), rollbackShopItems() {},
    captureShopSaleSnapshot: () => ({}), restoreShopSaleSnapshot: () => true,
  });
  apply('dp1', '2026-10-25', 'acc1', 'catatan', { id: 'dp1', cobekLinkId: 'sale1' });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].existingTxId, 'dp1');
  assert.equal(calls[0].existingPiutangId, 'pi1');
  assert.equal(calls[0].dpRaw, '20000');
});

test('S19 #101: validasi piutang lunas berjalan sebelum transaksi Finance diubah', () => {
  const src = fs.readFileSync(path.join(__dirname, '..', 'modules/finance/transaksi-b.js'), 'utf8');
  const guard = src.indexOf('validateTxShopSalePaidEdit(existingTx,{type:curTxType,payMethod:curPayMethod,amount:amt,accountId:accId,date})');
  const mutation = src.indexOf('Object.assign(existingTx,{amount:amt,category:cat,subcategory:subCat,accountId:accId,date,note})');
  assert.ok(guard >= 0 && mutation > guard, 'guard harus dieksekusi sebelum Object.assign transaksi existing');
});
