'use strict';
// S18-OCR-08 (keputusan pemilik: default): kredit "+Rp" di rincian tagihan disimpan tandanya, default TIDAK dicentang,
// tanda tampil di pratinjau, dan baru ikut diimpor bila dicentang manual.
const test = require('node:test');
const assert = require('node:assert');
const { loadSource } = require('./helpers/loadSource');

const TEXT = ['Rincian Tagihan', 'Toko Elektronik Jaya', '23 Jun 2026', '-Rp87.724', 'Refund Pesanan Dibatalkan', '24 Jun 2026', '+Rp463.585', 'Total Tagihan', 'Rp568.469'].join('\n');

function load() {
  const els = { billMultiScanBody: { innerHTML: '' } };
  const ctx = { D: { bills: [] }, document: { getElementById: (i) => els[i] || null }, escapeHtml: (s) => String(s), fmtFull: (n) => 'Rp' + n, toast() {} };
  const c = loadSource(['pajak-aset-ui-wrappers.js', 'modules/shared/scan-ocr.js'], ctx, ['parseBillMultiItems', 'BillMultiScan']);
  return { c, els };
}

test('S18-OCR-08: parse menyimpan tanda; "+Rp" default tidak dicentang, "-Rp" tetap dicentang', () => {
  const { c } = load();
  const items = c.parseBillMultiItems(TEXT);
  assert.strictEqual(items.length, 2);
  const [debit, kredit] = items;
  assert.strictEqual(debit.sign, '-'); assert.strictEqual(debit.nominal, 87724); assert.strictEqual(debit.checked, true);
  assert.strictEqual(kredit.sign, '+'); assert.strictEqual(kredit.nominal, 463585); assert.strictEqual(kredit.checked, false);
});

test('S18-OCR-08: pratinjau menampilkan tanda; kredit diberi keterangan', () => {
  const { c, els } = load();
  c.BillMultiScan.items = c.parseBillMultiItems(TEXT);
  c.BillMultiScan.render();
  const html = els.billMultiScanBody.innerHTML;
  assert.ok(/−Rp87724/.test(html), html);
  assert.ok(/\+Rp463585/.test(html), html);
  assert.ok(/kredit/.test(html));
});

test('S18-OCR-08: kredit baru ikut dipilih setelah dicentang manual (toggle)', () => {
  const { c } = load();
  c.BillMultiScan.items = c.parseBillMultiItems(TEXT);
  assert.strictEqual(JSON.stringify(c.BillMultiScan.items.filter((it) => it.checked).map((it) => it.sign)), '["-"]'); // JSON: objek VM beda realm
  c.BillMultiScan.toggle(1);
  assert.strictEqual(JSON.stringify(c.BillMultiScan.items.filter((it) => it.checked).map((it) => it.sign)), '["-","+"]');
});

test('S18-OCR-08: kontrol — baris pembayaran bertanda "-" tetap default tidak dicentang (aturan lama utuh)', () => {
  const { c } = load();
  const it = c.parseBillMultiItems(['Pembayaran Tagihan', '10 Jun 2026', '-Rp100.000'].join('\n'))[0];
  assert.strictEqual(it.checked, false);
});
