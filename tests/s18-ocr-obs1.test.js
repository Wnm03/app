'use strict';
// Observation #1 / harness h22-1: scanReceipt tidak boleh memakai jam status bar sebagai catatan.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

test('S18-OCR (Obs #1): "20:53 / Total Belanja / Rp50.000" -> catatan bukan "20:53"', async () => {
  const els = { a: { value: '' }, d: { value: '' }, n: { value: '' } };
  const ctx = {
    D: { assets: [] },
    document: { getElementById: (i) => els[i] || null, createElement: () => { const e = { style: {}, click() { ctx.__input = e; } }; return e; } },
    toast() {}, escapeHtml: (s) => String(s), fmtFull: (n) => n,
    // ocrRecognize adalah function declaration di modul (menimpa stub ctx) -> stub lapisan bawahnya (Tesseract).
    ensureTesseract: async () => {},
    Tesseract: { createWorker: async () => ({ recognize: async () => ({ data: { text: '20:53\nTotal Belanja\nRp50.000' } }) }) },
  };
  const x = loadSource(['pajak-aset-ui-wrappers.js', 'modules/shared/scan-ocr.js'], ctx, ['scanReceipt']);
  x.scanReceipt('a', 'd', 'n');
  await ctx.__input.onchange({ target: { files: [{}] } });
  assert.notStrictEqual(els.n.value, '20:53');
  assert.strictEqual(els.n.value, 'Total Belanja', 'baris noise disaring, catatan = baris bermakna pertama');
});
