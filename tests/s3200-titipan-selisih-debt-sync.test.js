'use strict';
// S3200: status/sync utang selisih titipan memakai estimatedUnallocated agregator, tulis lewat writer kanonik.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadSource } = require('./helpers/loadSource');

function setup(debts, owner) {
  const D = { debts, investments: [], assets: [], accounts: [], transactions: [] };
  const ctx = loadSource([
    'modules/finance/debt-ledger.js',
    'modules/finance/bill-debt-piutang-canonical-writer.js',
    'modules/finance/dana-titipan-aggregation-api.js',
  ], { D }, ['DanaTitipanPortfolioAPI', 'BillDebtPiutangCanonicalWriter', 'DebtLedger']);
  const A = ctx.DanaTitipanPortfolioAPI || ctx.window.DanaTitipanPortfolioAPI;
  A.build = () => ({ owners: owner ? [owner] : [] });
  return { A, D: ctx.D || D, ctx };
}
const own = (eu) => ({ ownerId: 'R', ownerName: 'renov', estimatedUnallocated: eu });
const deb = (nilai, extra) => Object.assign({ id: 1, name: 'Pinjam Dana Titipan: renov', nilai, lunas: false, autoTitipanOwnerId: 'R', selisihTitipan: true, catatan: '' }, extra);

test('OK: nilai utang = estimatedUnallocated, sync tidak menulis', () => {
  const { A, D } = setup([deb(559848)], own(559848));
  assert.equal(A.selisihDebtStatus('R').status, 'OK');
  const r = A.syncSelisihDebt('R');
  assert.equal(r.changed, false);
  assert.equal(D.debts[0].nilai, 559848);
});

test('DRIFT: sync menyamakan nilai lewat writer dan mencatat event NILAI otomatis', () => {
  const { A, D } = setup([deb(1566263)], own(559848));
  const st = A.selisihDebtStatus('R');
  assert.deepEqual([st.status, st.current, st.expected, st.diff], ['DRIFT', 1566263, 559848, -1006415]);
  const r = A.syncSelisihDebt('R');
  assert.equal(r.changed, true);
  assert.equal(D.debts[0].nilai, 559848);
  assert.equal(A.selisihDebtStatus('R').status, 'OK');
  const ev = D.debts[0].riwayat.filter((e) => e.k === 'NILAI');
  assert.equal(ev.length, 1);
  assert.equal(ev[0].auto, true);
});

test('sync idempoten: panggilan kedua tidak mengubah apa pun', () => {
  const { A, D } = setup([deb(100)], own(559848));
  A.syncSelisihDebt('R');
  const snap = JSON.stringify(D.debts);
  assert.equal(A.syncSelisihDebt('R').changed, false);
  assert.equal(JSON.stringify(D.debts), snap);
});

test('expected 0: utang ditandai lunas', () => {
  const { A, D } = setup([deb(300)], own(0));
  A.syncSelisihDebt('R');
  assert.equal(D.debts[0].nilai, 0);
  assert.equal(D.debts[0].lunas, true);
});

test('MISSING / AMBIGUOUS / PRINCIPAL_NOT_SET / NO_OWNER: tidak pernah menulis', () => {
  let s = setup([], own(500));
  assert.equal(s.A.selisihDebtStatus('R').status, 'MISSING');
  assert.equal(s.A.syncSelisihDebt('R').changed, false);
  assert.equal(s.D.debts.length, 0);
  s = setup([deb(1, { id: 1 }), deb(2, { id: 2 })], own(500));
  assert.equal(s.A.selisihDebtStatus('R').status, 'AMBIGUOUS');
  assert.equal(s.A.syncSelisihDebt('R').changed, false);
  s = setup([deb(1)], own(null));
  assert.equal(s.A.selisihDebtStatus('R').status, 'PRINCIPAL_NOT_SET');
  s = setup([deb(1)], null);
  assert.equal(s.A.selisihDebtStatus('R').status, 'NO_OWNER');
});

test('utang Pinjam Dana Titipan biasa (tanpa selisihTitipan) tidak tersentuh', () => {
  const { A, D } = setup([deb(50000, { id: 9, selisihTitipan: undefined }), deb(111, { id: 2 })], own(559848));
  A.syncSelisihDebt('R');
  assert.equal(D.debts.find((d) => d.id === 9).nilai, 50000);
  assert.equal(D.debts.find((d) => d.id === 2).nilai, 559848);
});

test('TitipanSync.reconcileSelisih: no-op tanpa baris bertanda, sync bila DRIFT', () => {
  const { A, D, ctx } = setup([deb(100)], own(559848));
  const T = loadSource(['modules/finance/titipan-sync.js'], { D, DanaTitipanPortfolioAPI: A, BillDebtPiutangCanonicalWriter: ctx.BillDebtPiutangCanonicalWriter }, ['TitipanSync']).TitipanSync;
  assert.equal(T.reconcileSelisih().synced, 1);
  assert.equal(D.debts[0].nilai, 559848);
  assert.equal(T.reconcileSelisih().synced, 0);
  const none = setup([deb(100, { selisihTitipan: undefined })], own(559848));
  const T2 = loadSource(['modules/finance/titipan-sync.js'], { D: none.D, DanaTitipanPortfolioAPI: none.A }, ['TitipanSync']).TitipanSync;
  assert.equal(T2.reconcileSelisih().synced, 0);
  assert.equal(none.D.debts[0].nilai, 100);
});

test('Buku Utang: baris utang selisih memuat badge otomatis (kontrak sumber)', () => {
  const src = require('node:fs').readFileSync(require('node:path').join(__dirname, '..', 'modules/finance/piutang-utang.js'), 'utf8');
  assert.match(src, /d\.selisihTitipan===true&&d\.lunas!==true/);
  assert.match(src, /Selisih Dana Titipan — nilai otomatis dari hak pokok/);
});
