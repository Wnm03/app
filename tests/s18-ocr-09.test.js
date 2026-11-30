'use strict';
// S18-OCR-09 (harness h21-D): applyQuickScan() bila save()===false -> nilai lama kembali, modal tetap terbuka, toast gagal.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

function setup(saveResult) {
  const toasts = [], closed = [];
  const D = { assets: [{ id: 'a1', name: 'Emas', nilai: 1000 }] };
  const ctx = { D, toast: (m) => toasts.push(m), save: () => saveResult, closeModal: (m) => closed.push(m), sameId: (a, b) => String(a) === String(b), fmtFull: (n) => 'Rp ' + n, escapeHtml: (s) => String(s), Aset: { renderList() {} }, renderKekayaanBersih() {}, hitungZakatMaal() {} };
  const c = loadSource(['modules/shared/scan-ocr.js'], ctx, ['applyQuickScan']);
  return { c, D, toasts, closed };
}

test('S18-OCR-09: save()=false -> a.nilai dipulihkan, modal tidak ditutup, tanpa toast sukses', () => {
  const { c, D, toasts, closed } = setup(false);
  c.applyQuickScan('a1', 5000);
  assert.strictEqual(D.assets[0].nilai, 1000);
  assert.deepStrictEqual(Array.from(closed), []);
  assert.ok(toasts.some((t) => /Gagal menyimpan/.test(t)));
  assert.ok(!toasts.some((t) => /diupdate/.test(t)));
});
test('S18-OCR-09: kontrol — save() sukses -> nilai baru, modal ditutup, toast sukses', () => {
  const { c, D, toasts, closed } = setup(true);
  c.applyQuickScan('a1', 5000);
  assert.strictEqual(D.assets[0].nilai, 5000);
  assert.deepStrictEqual(Array.from(closed), ['quickScanModal']);
  assert.ok(toasts.some((t) => /diupdate/.test(t)));
});
