'use strict';
// S3275 — pengunci source-contract: kontras tile stok-habis & label .fl, area tap toggle/checkbox >=40px.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
const tail = css.slice(css.lastIndexOf('/* S3275'));
test('S3275: tile Kasir stok-habis tidak lebih redup dari .78', () => {
  assert.match(tail, /\.kasir-tile\.kasir-tile-disabled\{opacity:\.78;\}/);
});
test('S3275: label .fl kembali opacity 1 (menimpa modern-ui-layer .8)', () => {
  assert.match(tail, /\[data-theme\]\[data-theme\]\[data-theme\] \.fl\{opacity:1;\}/);
});
test('S3275: toggle .tgl-switch punya area tap >=40px lewat ::after', () => {
  assert.match(tail, /\.tgl-switch::after\{content:'';position:absolute;inset:-8px -6px;\}/);
});
test('S3275: label berisi checkbox min-height 40px', () => {
  assert.match(tail, /label:not\(\.tgl-switch\):has\(> input\[type="checkbox"\]\)\{min-height:40px;/);
});
test('S3275: aturan dasar tile disabled tidak diubah (override di akhir)', () => {
  assert.match(css, /\.kasir-tile-disabled\{opacity:\.4;cursor:not-allowed;box-shadow:none;\}/);
});
test('S3275: label[for] bersebelahan checkbox ikut min-height 40px', () => {
  assert.match(tail, /input\[type="checkbox"\] \+ label\[for\]\{display:inline-flex;align-items:center;min-height:40px;\}/);
});
