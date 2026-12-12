'use strict';
// S3277 — pengunci source-contract: istilah teknis Beranda diganti kata awam.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'), 'utf8');
test('S3277: "Gabungan semua domain" -> "Semua yang perlu dicek"', () => {
  assert.ok(!/Gabungan semua domain/.test(html));
  assert.match(html, /Semua yang perlu dicek: tagihan, utang\/piutang/);
});
test('S3277: "Pantau Domain" -> "Ringkasan Cepat"', () => {
  assert.ok(!/dhb-ov-title">Pantau Domain/.test(html));
  assert.match(html, /<div class="dhb-ov-title">Ringkasan Cepat<\/div>/);
});
test('S3277: tombol cepat "Titipan" -> "Uang Titipan" (aria-label tetap Dana Titipan, action tidak berubah)', () => {
  assert.match(html, /data-action="dashHubQaDanaTitipan" aria-label="Dana Titipan">[\s\S]{0,260}dashhub-qa-label">Uang Titipan</);
});
