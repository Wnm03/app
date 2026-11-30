'use strict';
// S18-OCR-05 (harness h9): parseBankScreen tidak boleh menyambung angka dari baris berikutnya.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const load = () => loadSource(['pajak-aset-ui-wrappers.js', 'modules/shared/scan-ocr.js', 'modules/shared/scan-ocr-b.js'], {}, ['parseBankScreen']);

test('S18-OCR-05: "Total saldo Rp 2.000.000" + baris "3 transaksi" -> 2000000', () => {
  const r = load().parseBankScreen('BCA\nTotal saldo Rp 2.000.000\n3 transaksi bulan ini');
  assert.strictEqual(r.nominal, 2000000);
});
test('S18-OCR-05: saldo normal tetap terbaca', () => {
  const r = load().parseBankScreen('Total saldo Rp 2.000.000\nNo. Rekening 1234567890');
  assert.strictEqual(r.nominal, 2000000);
});
test('S18-OCR-05: digit terpisah spasi pada SATU baris tetap tersambung', () => {
  const r = load().parseBankScreen('Total saldo Rp 2 000 000\nNo. Rekening 1234567890');
  assert.strictEqual(r.nominal, 2000000);
});
