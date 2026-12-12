'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
const m29 = css.slice(css.indexOf('/* M29 '));

test('M29: blok CSS ada setelah M27 dan di akhir berkas, tema-netral, ada komentar rollback', () => {
  assert.ok(css.indexOf('/* M29 ') > css.indexOf('/* M27 '));
  assert.ok(!/\[data-theme="[a-z]+"\]/.test(m29), 'tanpa [data-theme="x"]');
  assert.ok(!/\[data-action/.test(m29), 'tanpa [data-action]');
  assert.ok(/hapus blok ini/.test(m29.split('\n')[0]));
});

test('M29-1: tautan "Buka Spreadsheet" (Pengaturan > Google Sheets) area ketuk ~32px lewat ::after; markup tidak berubah', () => {
  assert.ok(/#gsLink a \{ position: relative; \}/.test(m29));
  assert.ok(/#gsLink a::after \{ content: ""; position: absolute; inset: -9px -4px; \}/.test(m29));
});

test('M29-2: chevron kartu tagihan diperluas ke kiri (sisi kanan terpotong tepi kartu); data-action/handler tidak berubah', () => {
  assert.ok(/\.bill-card-chevron::after \{ inset: -10px 0 -10px -14px; \}/.test(m29));
  const s = read('modules/shared/modules-render.js');
  assert.ok(s.includes('class="bill-card-chevron" data-stop="1" data-action="toggleBillCardDetail"'));
});

test('M29-3: kontras Dark/Graphite (tag "Berat belum diisi" dan catatan CAGR) lewat aturan tema-netral; markup/id tidak berubah', () => {
  assert.ok(/\.shop-tag\[style\*="--warning"\] \{ color: color-mix\(in srgb, var\(--warning, #c77700\) 70%, var\(--text\)\) !important; \}/.test(m29));
  assert.ok(/#wealthCAGRNote \{ color: var\(--text2\); \}/.test(m29));
  assert.ok(read('modules/shop/cobek-etalase.js').includes('style="color:var(--warning,#c77700);font-weight:700"'));
  assert.ok(read('index.html').includes('id="wealthCAGRNote"'));
});
