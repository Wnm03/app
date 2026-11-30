'use strict';
// S18-OCR-06 (harness h21-A): tanggal ISO tidak boleh terbaca sebagai dd-mm-yy.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const X = () => loadSource(['pajak-aset-ui-wrappers.js', 'modules/shared/scan-ocr.js', 'modules/shared/scan-ocr-b.js'], { D: { assets: [] } }, ['extractDateFromText', 'scanReceiptBelanja']);

test('S18-OCR-06: "2026-11-28" -> 2026-11-28 (bukan 2028-11-26)', () => {
  assert.strictEqual(X().extractDateFromText('Waktu 2026-11-28 10:15:33'), '2026-11-28');
});
test('S18-OCR-06: kontrol dd/mm/yyyy dan "28 Nov 2026" tetap benar', () => {
  const x = X();
  assert.strictEqual(x.extractDateFromText('Tanggal 28/11/2026'), '2026-11-28');
  assert.strictEqual(x.extractDateFromText('28 Nov 2026'), '2026-11-28');
});
test('S18-OCR-06: "1.500.000" bukan tanggal; bulan>12 / hari>31 ditolak', () => {
  const x = X();
  assert.strictEqual(x.extractDateFromText('Total 1.500.000'), null);
  assert.strictEqual(x.extractDateFromText('2026-13-01'), null);
  assert.strictEqual(x.extractDateFromText('45/11/2026'), null);
});
test('S18-OCR-06: scanReceiptBelanja memakai extractDateFromText (ISO terisi benar ke #txDate)', async () => {
  const els = { txAmt: { value: '' }, txDate: { value: '' }, txNote: { value: '' }, txCat: { value: '' } };
  const ctx = {
    D: { assets: [], categories: { expense: [] } }, document: {
      getElementById: (i) => els[i] || null, createElement: () => { const e = { style: {}, click() { ctx.__input = e; } }; return e; },
    },
    toast() {}, escapeHtml: (s) => String(s), fmtFull: (n) => n, CAT_EMOJI_GUESS: [], renderReceiptInsight() {}, selectTxCat() {},
    // ocrRecognize adalah function declaration di modul (menimpa stub ctx) -> stub lapisan bawahnya (Tesseract).
    ensureTesseract: async () => {},
    Tesseract: { createWorker: async () => ({ recognize: async () => ({ data: { text: 'Toko Sumber Rejeki Makmur\nWaktu 2026-11-28 10:15\nTotal Belanja Rp50.000' } }) }) },
  };
  const x = loadSource(['pajak-aset-ui-wrappers.js', 'modules/shared/scan-ocr.js', 'modules/shared/scan-ocr-b.js'], ctx, ['scanReceiptBelanja']);
  x.scanReceiptBelanja();
  await ctx.__input.onchange({ target: { files: [{}] } });
  assert.strictEqual(els.txDate.value, '2026-11-28');
});
