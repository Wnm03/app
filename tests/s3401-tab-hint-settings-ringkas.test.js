'use strict';
// S3401: petunjuk geser tab Aset/Pengaturan (mask tidak lagi dimatikan aturan lama) + baris Pengaturan tertutup ringkas.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const mini = (s) => s.replace(/\s+/g, '').replace(/;}/g, '}');
const POLA = [
  /:is\(#page-aset,#page-settings\)>\.cn-tabs\.sw-hint-r\{-webkit-mask-image:linear-gradient\(90deg,#000calc\(100%-28px\),transparent\)/,
  /:is\(#page-aset,#page-settings\)>\.cn-tabs\.sw-hint-l\.sw-hint-r\{/,
  /#page-settings\.card-collapse:not\(\.open\)\{padding-block:8px\}/,
];
test('text-polish.css memuat aturan S3401', () => {
  const src = mini(rd('text-polish.css'));
  POLA.forEach((re) => assert.ok(re.test(src), String(re)));
});
test('aturan S3401 dimuat di media query HP (<=560px) dan mengalahkan override lama', () => {
  const src = rd('text-polish.css');
  assert.ok(/@media \(max-width:560px\)\{html body\[data-theme\] :is\(#page-aset,#page-settings\)>\.cn-tabs\.sw-hint-l\{/.test(src));
  // override lama yang mematikan mask: spesifisitas (1,2,2); aturan baru (1,3,2) karena menambah kelas sw-hint-*.
  assert.ok(/html body\[data-theme\] #page-settings \.cn-tabs,[^{]*\{[^}]*mask-image: none/.test(rd('modern-ui-layer.css')));
});
test('app.css hasil build memuat aturan yang sama', () => {
  const out = mini(rd('app.css'));
  assert.ok(/#page-settings\.card-collapse:not\(\.open\)\{padding-block:8px\}/.test(out) || /#page-settings \.card-collapse:not\(\.open\)\{padding-block:8px\}/.test(rd('app.css')));
  assert.ok(/sw-hint-l\.sw-hint-r/.test(out));
});
test('kontrol negatif: styles.css dasar TIDAK memuat aturan S3401', () => {
  const base = mini(rd('styles.css'));
  POLA.forEach((re) => assert.ok(!re.test(base), String(re)));
});
test('budget text-polish.css dinaikkan dengan alasan tertulis dan ukuran aktual muat', () => {
  const b = rd('scripts/performance-budget.js');
  assert.ok(/'text-polish\.css': 3_800, \/\/ S3401/.test(b));
  assert.ok(fs.statSync(path.join(root, 'text-polish.css')).size <= 3800);
});
