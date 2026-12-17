'use strict';
// S3400: aturan teks besar (skala font 200%) ada di sumber dan di app.css hasil build.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const rd = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const POLA = [
  /#dashHubTiles\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/,
  /\.dt-big\{white-space:normal;overflow-wrap:anywhere\}/,
  /#assetInvestasiDashboard\.budget-sum-val[^{]*\{white-space:normal;overflow-wrap:break-word\}/,
  /#dashHubTickerModern\.bill-stat-pill\.stat-val\{white-space:normal/,
];
const mini = (s) => s.replace(/\s+/g, '').replace(/;}/g, '}');
test('text-polish.css memuat aturan teks besar S3400', () => {
  const src = mini(rd('text-polish.css'));
  POLA.forEach((re) => assert.ok(re.test(src), String(re)));
});
test('app.css hasil build memuat aturan yang sama', () => {
  const out = mini(rd('app.css'));
  assert.ok(/#dashHubTiles\{grid-template-columns:repeat\(2,minmax\(0,1fr\)\)\}/.test(out));
  assert.ok(/\.dt-big\{white-space:normal;overflow-wrap:anywhere\}/.test(out) || /\.dt-big\{[^}]*overflow-wrap:anywhere/.test(out));
});
test('kontrol negatif: CSS dasar styles.css TIDAK memuat aturan itu (pola benar-benar membedakan)', () => {
  const base = mini(rd('styles.css'));
  assert.ok(!POLA[0].test(base));
  assert.ok(!POLA[2].test(base));
});
