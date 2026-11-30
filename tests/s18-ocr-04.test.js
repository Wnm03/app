'use strict';
// S18-OCR-04 (harness h9): UniversalScan.importSelected() melewati item bernominal null/tak finite.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

function setup(items) {
  const toasts = []; let saved = 0;
  const ctx = {
    D: { accounts: [], transactions: [] }, toast: (m) => toasts.push(m), save: () => { saved++; return true; }, closeModal() {},
    recalcAccBalance: () => 0, renderAccGrid() {}, populateAccFilters() {}, renderDashAccList() {}, renderLapAccList() {},
  };
  const c = loadSource(['pajak-aset-ui-wrappers.js', 'modules/shared/scan-ocr.js', 'modules/shared/scan-ocr-b.js'], ctx, ['UniversalScan']);
  c.UniversalScan.items = items; c.UniversalScan.screenType = 'bank';
  return { c, ctx, toasts, saved: () => saved };
}

test('S18-OCR-04: item nominal null/NaN dilewati, tidak menulis akun, pesan menyebut jumlah dilewati', () => {
  const { c, ctx, toasts } = setup([
    { checked: true, nama: 'BCA', nominal: 1500000, targetAccId: '__new__' },
    { checked: true, nama: 'Rusak', nominal: null, targetAccId: '__new__' },
    { checked: true, nama: 'NaNBank', nominal: NaN, targetAccId: '__new__' },
    { checked: false, nama: 'TakDicentang', nominal: 5, targetAccId: '__new__' },
  ]);
  c.UniversalScan.importSelected();
  assert.strictEqual(ctx.D.accounts.length, 1);
  assert.strictEqual(ctx.D.accounts[0].name, 'BCA');
  assert.ok(ctx.D.accounts.every((a) => Number.isFinite(a.balance)), 'tidak ada saldo null');
  assert.ok(toasts.some((t) => /2 dilewati/.test(t)), JSON.stringify(toasts));
});

test('S18-OCR-04: semua item tak valid -> tidak ada akun/penyimpanan, peringatan ditampilkan', () => {
  const { c, ctx, toasts, saved } = setup([{ checked: true, nama: 'Rusak', nominal: null, targetAccId: '__new__' }]);
  c.UniversalScan.importSelected();
  assert.strictEqual(ctx.D.accounts.length, 0);
  assert.strictEqual(saved(), 0);
  assert.ok(toasts.some((t) => /dilewati/.test(t)));
});
