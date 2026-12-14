'use strict';
// tests/s3332-pelunasan-hapus-aman.test.js
// Audit Tahap 2 (backup nyata), akumulasi di atas S3291/S3331:
//  T2-09 hapus transaksi pelunasan penuh (linkedPayoffTxId) -> catatan dibuka kembali; titipan & Shop dikecualikan.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function mk(D, extra) {
  const txs = D.transactions;
  const g = Object.assign({
    D, escapeHtml: (s) => String(s), fmt: (n) => 'Rp' + Math.round(n || 0), fmtFull: (n) => 'Rp' + Math.round(n || 0),
    todayStr: () => '2026-12-13', uid: () => 1, sameId: (a, b) => String(a) === String(b), save: () => true, toast() {}, renderKekayaanBersih() {},
    FinanceTxSOT: { findById: (id) => txs.find((t) => String(t.id) === String(id)) || null, removeById: () => true },
  }, extra || {});
  return loadSource(['modules/finance/bill-debt-piutang-canonical-writer.js', 'modules/finance/debt-ledger.js', 'modules/finance/debt-cash-sync.js'], g, ['DebtCashSync']);
}
const base = () => ({ accounts: [{ id: 'acc_cash', name: 'Cash', includeInBalance: true }], transactions: [{ id: 77, type: 'income', amount: 100000, accountId: 'acc_cash' }], debts: [], bills: [], billsArchive: [],
  piutang: [{ id: 9, name: 'istri', nilai: 100000, lunas: true, linkedPayoffTxId: 77, autoBillId: 3 }] });

test('T2-09: hapus transaksi pelunasan penuh -> piutang dibuka kembali, nilai tetap', () => {
  const D = base(); const ctx = mk(D);
  const refs = ctx.DebtCashSync.partialRefsForTx(77);
  assert.equal(refs.length, 1); assert.equal(refs[0].inKas, false);
  assert.match(ctx.DebtCashSync.deleteWarning(D.transactions[0], refs), /pelunasan piutang.*dibuka kembali/);
  ctx.DebtCashSync.restoreForDeletedTx(D.transactions[0]);
  const p = D.piutang[0];
  assert.equal(p.lunas, false); assert.equal(p.linkedPayoffTxId, null); assert.equal(p.nilai, 100000);
  assert.equal(ctx.DebtCashSync.partialRefsForTx(77).length, 0);
});

test('T2-09: pelunasan tidak mengunci edit (hanya pembayaran sebagian yang dikunci)', () => {
  const D = base(); const ctx = mk(D);
  assert.equal(ctx.DebtCashSync.editBlockMessage(77), '');
});

test('T2-09: piutang titipan dan Shop dikecualikan (punya penanganan hapus sendiri)', () => {
  const D = base(); D.piutang[0].autoTitipanOwnerId = 'o1';
  assert.equal(mk(D).DebtCashSync.partialRefsForTx(77).length, 0);
  const D2 = base();
  assert.equal(mk(D2, { _shopReceivableOwner: () => 'owner' }).DebtCashSync.partialRefsForTx(77).length, 0);
});

test('T2-09: catatan belum lunas dengan linkedPayoffTxId basi tidak disentuh', () => {
  const D = base(); D.piutang[0].lunas = false;
  assert.equal(mk(D).DebtCashSync.partialRefsForTx(77).length, 0);
});
