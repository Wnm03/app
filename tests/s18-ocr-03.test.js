'use strict';
// S18-OCR-03 (harness h3): BillMultiScan.importSelected() — save()=false atau writer melempar -> rollback, modal tetap terbuka.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

function setup({ saveResult = true, writer } = {}) {
  const toasts = [], closed = [];
  const D = { bills: [{ id: 'lama', name: 'Lama' }], accounts: [{ id: 'acc1' }] };
  const ctx = {
    D, toast: (m) => toasts.push(m), save: () => saveResult, closeModal: (m) => closed.push(m), uid: (() => { let i = 0; return () => 'b' + (++i); })(), todayStr: () => '2026-11-28',
    refreshBillEverywhere() {},
    BillDebtPiutangCanonicalWriter: { add: writer || ((k, row) => { D.bills.push(row); return row; }), replace: (k, next) => { D[k] = next; return next; } },
  };
  const c = loadSource(['pajak-aset-ui-wrappers.js', 'modules/shared/scan-ocr.js'], ctx, ['BillMultiScan']);
  c.BillMultiScan.items = [{ checked: true, nama: 'Listrik', nominal: 100000 }, { checked: true, nama: 'Air', nominal: 50000 }];
  c.BillMultiScan.render = () => {};
  return { c, D, toasts, closed };
}

test('S18-OCR-03: save()=false -> D.bills dipulihkan, modal terbuka, toast gagal, tanpa toast sukses', () => {
  const { c, D, toasts, closed } = setup({ saveResult: false });
  const r = c.BillMultiScan.importSelected();
  assert.strictEqual(r, false);
  assert.deepStrictEqual(Array.from(D.bills.map((b) => b.id)), ['lama']);
  assert.deepStrictEqual(Array.from(closed), []);
  assert.ok(toasts.some((t) => /Gagal mengimpor tagihan/.test(t)));
  assert.ok(!toasts.some((t) => /diimpor dari scan/.test(t)));
});
test('S18-OCR-03: writer melempar di item kedua -> tagihan item pertama ikut di-rollback', () => {
  let n = 0; let Dref;
  const { c, D, toasts, closed } = setup({ writer: (k, row) => { if (++n === 2) throw new Error('id ganda'); Dref.bills.push(row); return row; } });
  Dref = D;
  const r = c.BillMultiScan.importSelected();
  assert.strictEqual(r, false);
  assert.deepStrictEqual(Array.from(D.bills.map((b) => b.id)), ['lama']);
  assert.deepStrictEqual(Array.from(closed), []);
  assert.ok(toasts.some((t) => /id ganda/.test(t)));
});
test('S18-OCR-03: writer mengembalikan null -> dianggap gagal & rollback', () => {
  const { c, D, closed } = setup({ writer: () => null });
  assert.strictEqual(c.BillMultiScan.importSelected(), false);
  assert.deepStrictEqual(Array.from(D.bills.map((b) => b.id)), ['lama']);
  assert.deepStrictEqual(Array.from(closed), []);
});
test('S18-OCR-03: kontrol — semua sukses -> 2 tagihan baru, modal ditutup, toast sukses', () => {
  const { c, D, toasts, closed } = setup();
  c.BillMultiScan.importSelected();
  assert.strictEqual(D.bills.length, 3);
  assert.deepStrictEqual(Array.from(closed), ['billMultiScanModal']);
  assert.ok(toasts.some((t) => /2 tagihan diimpor/.test(t)));
});
