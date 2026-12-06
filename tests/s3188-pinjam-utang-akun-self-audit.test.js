'use strict';
// S3188 (tambahan) — pemeriksa baca-saja transaksi "Utang" lama di akun SELF
// (TitipanReconcile.checkPinjamUtangOnSelfAccount) + penjaga Edit Transaksi.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { loadSource } = require('./helpers/loadSource');
const TitipanReconcile = require('../modules/finance/titipan-reconcile.js');

function setup(D) {
  const ctx = loadSource(
    ['modules/shared/ownership-engine.js', 'modules/shared/multi-owner-engine.js', 'modules/finance/titipan-expense-flow.js'],
    { D },
    ['MultiOwnerEngine', 'TitipanExpenseFlow'],
  );
  global.D = D;
  global.TitipanExpenseFlow = ctx.TitipanExpenseFlow;
}
const mkD = () => ({
  accounts: [
    { id: 'acc_cash', name: 'Cash', ownership: 'SELF', owners: [{ ownerId: 'SELF', porsi: 100, ownerName: 'Milik Sendiri', isSelf: true }] },
    { id: 'acc_budi', name: 'Rekening Budi', ownership: 'INVESTOR', owners: [{ ownerId: 'budi', porsi: 100, ownerName: 'Budi' }] },
  ],
  transactions: [
    { id: 't1', type: 'expense', amount: 377247, date: '2026-09-02', accountId: 'acc_cash', titipanLinkId: 'budi', titipanPinjamUtang: true },
    { id: 't2', type: 'expense', amount: 50000, date: '2026-09-08', accountId: 'acc_cash', titipanLinkId: 'budi', titipanPinjamUtang: true },
    { id: 't3', type: 'expense', amount: 80000, date: '2026-09-09', accountId: 'acc_budi', titipanLinkId: 'budi', titipanPinjamUtang: true },
    { id: 't4', type: 'expense', amount: 10000, date: '2026-09-10', accountId: 'acc_cash', titipanLinkId: 'budi', titipanTalangan: true },
    { id: 't5', type: 'expense', amount: 10000, date: '2026-09-11', accountId: 'acc_cash' },
  ],
  debts: [
    { id: 'd1', nilai: 377247, lunas: false, autoTxId: 't1', autoTitipanOwnerId: 'budi' },
    { id: 'd2', nilai: 50000, lunas: true, autoTxId: 't2', autoTitipanOwnerId: 'budi' },
    { id: 'd3', nilai: 80000, lunas: false, autoTxId: 't3', autoTitipanOwnerId: 'budi' },
  ],
});

test('mendaftar hanya pinjam-utang di akun SELF murni (t1, t2); akun titipan, talangan, dan transaksi biasa tidak ikut', () => {
  setup(mkD());
  const r = TitipanReconcile.checkPinjamUtangOnSelfAccount();
  assert.equal(r.checked, true);
  assert.equal(r.ok, false);
  assert.deepEqual(r.flagged.map((f) => f.txId), ['t1', 't2']);
  assert.deepEqual(r.flagged.map((f) => f.amount), [377247, 50000]);
  assert.equal(r.flagged[0].debtId, 'd1');
  assert.equal(r.flagged[1].debtLunas, true);
});

test('tidak ada temuan -> ok; tidak mengubah D (baca-saja)', () => {
  const D = mkD(); D.transactions = D.transactions.filter((t) => t.id === 't3');
  setup(D);
  const before = JSON.stringify(D);
  const r = TitipanReconcile.checkPinjamUtangOnSelfAccount();
  assert.equal(r.ok, true);
  assert.equal(JSON.stringify(D), before);
});

test('tanpa TitipanExpenseFlow: tidak melempar, checked=false', () => {
  global.D = mkD(); delete global.TitipanExpenseFlow;
  const r = TitipanReconcile.checkPinjamUtangOnSelfAccount();
  assert.equal(r.checked, false);
  assert.deepEqual(r.flagged, []);
});

test('checkAll(): memuat pinjamUtangOnSelfAccount tetapi temuan itu TIDAK menggagalkan ok keseluruhan', () => {
  setup(mkD());
  const all = TitipanReconcile.checkAll();
  assert.ok(all.pinjamUtangOnSelfAccount);
  assert.equal(all.pinjamUtangOnSelfAccount.flagged.length, 2);
  const src = fs.readFileSync(path.join(__dirname, '../modules/finance/titipan-reconcile.js'), 'utf8');
  const okLine = src.split('\n').find((l) => /^\s*ok: sync\.ok/.test(l));
  assert.ok(okLine && !/pinjamUtangOnSelfAccount/.test(okLine));
});

test('Edit Transaksi: penjaga pindah-akun untuk transaksi pinjam ada, berada sebelum mutasi, dan memakai aturan flow yang sama', () => {
  const src = fs.readFileSync(path.join(__dirname, '../modules/finance/transaksi-b.js'), 'utf8');
  const g = src.indexOf('existingTx.titipanPinjamUtang===true&&String(existingTx.accountId)!==String(accId)');
  assert.ok(g > 0, 'penjaga harus ada');
  assert.match(src.slice(g, g + 400), /TitipanExpenseFlow\.checkPinjamUtangAccount\(accId\)/);
  const firstMutation = src.indexOf('Object.assign(existingTx,{amount:amt');
  assert.ok(g < firstMutation, 'penjaga harus sebelum Object.assign(existingTx,...)');
});
