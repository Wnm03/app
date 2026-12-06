'use strict';
// S3186 — pengaman ledger Dana Titipan baru (audit T3, T4, T5).
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');
const TitipanReconcile = require('../modules/finance/titipan-reconcile.js');

function ledgerState() {
  return {
    transactions: [
      { id: 'e1', type: 'expense', amount: 100000, accountId: 'a1', date: '2026-10-01' },
      { id: 'o1', type: 'transfer_out', amount: 500000, accountId: 'a2', transferPairId: 'p1', date: '2026-10-02' },
      { id: 'i1', type: 'transfer_in', amount: 500000, accountId: 'a1', transferPairId: 'p1', date: '2026-10-02' },
      { id: 'o2', type: 'transfer_out', amount: 200000, accountId: 'a1', transferPairId: 'p2', date: '2026-10-05' },
      { id: 'i2', type: 'transfer_in', amount: 200000, accountId: 'a2', transferPairId: 'p2', date: '2026-10-05' },
    ],
    debts: [{ id: 'd1', nilai: 300000, lunas: false }],
    titipanOwnerMovements: [{ id: 'm1', kind: 'REALLOCATION', sourceTxId: 'e1', amount: 1000 }],
    titipanBorrowings: [{
      id: 'b1', amount: 500000, transferPairId: 'p1', txIds: ['o1', 'i1'], debtId: 'd1',
      repayments: [{ id: 'r1', amount: 200000, transferPairId: 'p2', txId: 'o2', txIds: ['o2', 'i2'] }],
    }],
  };
}
const codes = (r) => [...r.movementIssues, ...r.borrowingIssues].map((x) => x.code);

test('T3: ledger sehat -> ok', () => {
  global.D = ledgerState();
  const r = TitipanReconcile.checkLedgerIntegrity();
  assert.equal(r.ok, true, JSON.stringify(r));
});
test('T3: tanpa ledger sama sekali -> ok (backup lama)', () => {
  global.D = { transactions: [], debts: [] };
  assert.equal(TitipanReconcile.checkLedgerIntegrity().ok, true);
});
test('T3: transaksi sumber realokasi hilang', () => {
  global.D = ledgerState(); D.transactions = D.transactions.filter((t) => t.id !== 'e1');
  assert.deepEqual(codes(TitipanReconcile.checkLedgerIntegrity()), ['SOURCE_TX_MISSING']);
});
test('T3: realokasi yang sudah di-reverse tidak butuh transaksi sumber', () => {
  global.D = ledgerState(); D.transactions = D.transactions.filter((t) => t.id !== 'e1');
  D.titipanOwnerMovements.push({ id: 'm2', kind: 'REALLOCATION_REVERSAL', reversalOfId: 'm1', sourceTxId: 'e1' });
  assert.equal(TitipanReconcile.checkLedgerIntegrity().ok, true);
});
test('T3: reversal tanpa induk', () => {
  global.D = ledgerState(); D.titipanOwnerMovements.push({ id: 'm9', kind: 'REALLOCATION_REVERSAL', reversalOfId: 'zzz' });
  assert.deepEqual(codes(TitipanReconcile.checkLedgerIntegrity()), ['REVERSAL_PARENT_MISSING']);
});
test('T3: utang pinjaman hilang', () => {
  global.D = ledgerState(); D.debts = [];
  assert.deepEqual(codes(TitipanReconcile.checkLedgerIntegrity()), ['DEBT_MISSING']);
});
test('T3: sisa utang tidak sama dengan jumlah - cicilan', () => {
  global.D = ledgerState(); D.debts[0].nilai = 350000;
  assert.deepEqual(codes(TitipanReconcile.checkLedgerIntegrity()), ['DEBT_BALANCE_MISMATCH']);
});
test('T3: flag lunas tidak cocok dengan sisa', () => {
  global.D = ledgerState(); D.debts[0].lunas = true;
  assert.deepEqual(codes(TitipanReconcile.checkLedgerIntegrity()), ['DEBT_PAID_FLAG_MISMATCH']);
});
test('T3: kaki transfer pinjaman hilang / pasangan tidak lengkap', () => {
  global.D = ledgerState(); D.transactions = D.transactions.filter((t) => t.id !== 'i1');
  assert.deepEqual(codes(TitipanReconcile.checkLedgerIntegrity()), ['TX_MISSING']);
  global.D = ledgerState(); D.transactions.find((t) => t.id === 'i1').type = 'transfer_out';
  assert.deepEqual(codes(TitipanReconcile.checkLedgerIntegrity()), ['TRANSFER_PAIR_INCOMPLETE']);
});
test('T3: kaki transfer cicilan hilang', () => {
  global.D = ledgerState(); D.transactions = D.transactions.filter((t) => t.id !== 'i2');
  assert.deepEqual(codes(TitipanReconcile.checkLedgerIntegrity()), ['REPAYMENT_TX_MISSING']);
});
test('T3: ID ganda di kedua ledger', () => {
  global.D = ledgerState(); D.titipanOwnerMovements.push({ ...D.titipanOwnerMovements[0] });
  D.titipanBorrowings.push({ ...D.titipanBorrowings[0] });
  const c = codes(TitipanReconcile.checkLedgerIntegrity());
  assert.ok(c.includes('DUPLICATE_ID'));
});
test('T3: checkAll() memuat ledgerIntegrity dan ikut menentukan ok', () => {
  global.D = ledgerState();
  const all = TitipanReconcile.checkAll();
  assert.ok(all.ledgerIntegrity && all.ledgerIntegrity.ok === true);
  D.debts = [];
  const bad = TitipanReconcile.checkAll();
  assert.equal(bad.ledgerIntegrity.ok, false);
  assert.equal(bad.ok, false);
});

// ---- T4: arsip ----
function archiveCtx(D) {
  return loadSource(['modules/shared/data-archive.js'], { D }, ['_archiveBuildLinkContext', '_archiveTxHasExternalLink']);
}
test('T4: transaksi sumber realokasi dan transaksi pinjaman/cicilan dianggap tertaut', () => {
  const D = ledgerState();
  const api = archiveCtx(D);
  const ctx = api._archiveBuildLinkContext({});
  ['e1', 'o1', 'i1', 'o2', 'i2'].forEach((id) => {
    assert.equal(api._archiveTxHasExternalLink(D.transactions.find((t) => t.id === id), ctx), true, id);
  });
});
test('T4: transaksi biasa tetap boleh diarsip', () => {
  const D = ledgerState();
  D.transactions.push({ id: 'free', type: 'expense', amount: 1, accountId: 'a1', date: '2025-01-01' });
  const api = archiveCtx(D);
  const ctx = api._archiveBuildLinkContext({});
  assert.equal(api._archiveTxHasExternalLink(D.transactions.find((t) => t.id === 'free'), ctx), false);
});

// ---- T5: restore ----
function restoreApi(D) {
  return { _restoreStaleLedgerKeys: require('../modules/shared/link-registry.js').restoreStaleLedgerKeys };
}
test('T5: backup tanpa ledger tetapi dengan transaksi -> ledger perangkat dikosongkan', () => {
  const cur = ledgerState();
  const api = restoreApi(cur);
  assert.deepEqual(Array.from(api._restoreStaleLedgerKeys({ transactions: [] }, cur)), ['titipanOwnerMovements', 'titipanBorrowings']);
});
test('T5: backup yang membawa ledger tidak disentuh', () => {
  const cur = ledgerState();
  const api = restoreApi(cur);
  assert.deepEqual(Array.from(api._restoreStaleLedgerKeys({ transactions: [], titipanOwnerMovements: [], titipanBorrowings: [] }, cur)), []);
});
test('T5: backup tanpa transaksi (bukan restore transaksi) tidak mengosongkan ledger', () => {
  const cur = ledgerState();
  const api = restoreApi(cur);
  assert.deepEqual(Array.from(api._restoreStaleLedgerKeys({ accounts: [] }, cur)), []);
});
test('T5: ledger perangkat yang sudah kosong tidak dilaporkan', () => {
  const cur = { transactions: [], titipanOwnerMovements: [], titipanBorrowings: [] };
  const api = restoreApi(cur);
  assert.deepEqual(Array.from(api._restoreStaleLedgerKeys({ transactions: [] }, cur)), []);
});

test('T5: pengosongan ledger terjadi SEBELUM merge dangkal pada restore', () => {
  const src = require('node:fs').readFileSync('modules/shared/backup-restore.js', 'utf8');
  const reset = src.indexOf('restoreStaleLedgerKeys(imp,D)');
  const merge = src.indexOf('D={...D,...imp};');
  assert.ok(reset > 0 && merge > reset);
});

// ---- T6/T7: kartu owner ----
test('T6: riwayat owner memuat pinjaman SELF dan cicilannya; owner lain tidak', () => {
  const D = { transactions: [], titipanReturns: [], ...ledgerState() };
  const PortfolioAPI = loadSource(['modules/finance/dana-titipan-aggregation-api.js'], { D }, ['DanaTitipanPortfolioAPI']).DanaTitipanPortfolioAPI;
  D.titipanBorrowings[0].ownerId = 'renov'; D.titipanBorrowings[0].date = '2026-10-02';
  D.titipanBorrowings[0].repayments[0].date = '2026-10-05';
  const rows = PortfolioAPI.getOwnerLedger('renov');
  assert.equal(JSON.stringify(rows.map((r) => [r.kind, r.direction, r.amount])), JSON.stringify([['Pinjaman SELF', 'out', 500000], ['Cicilan Pinjaman SELF', 'in', 200000]]));
  assert.equal(PortfolioAPI.getOwnerLedger('lain').length, 0);
});
test('T7: pokok per owner per holding dibulatkan seperti DanaKelolaan/_syncTitipanDebt', () => {
  const Investment = { getOwners: () => [{ ownerId: 'o1', porsi: 99.54 }], holdingCost: () => 8953980.6 };
  const MultiOwnerEngine = { splitByPorsi: (n, owners) => ({ ok: true, splits: owners.map((o) => ({ ownerId: o.ownerId, bagian: n * o.porsi / 100 })) }) };
  const PortfolioAPI = loadSource(['modules/finance/dana-titipan-aggregation-api.js'], { D: {}, Investment, MultiOwnerEngine }, ['DanaTitipanPortfolioAPI']).DanaTitipanPortfolioAPI;
  const s = PortfolioAPI._holdingSplits({ id: 'h1' });
  assert.equal(s.costSplit[0].bagian, Math.round(8953980.6 * 99.54 / 100));
  assert.equal(Number.isInteger(s.costSplit[0].bagian), true);
});
