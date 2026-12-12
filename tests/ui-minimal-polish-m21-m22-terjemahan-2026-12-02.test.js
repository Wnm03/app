'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
const m21 = css.slice(css.indexOf('/* M21 '), css.indexOf('/* M22 '));
const m22 = css.slice(css.indexOf('/* M22 '));

test('M21: teks aksen memakai color-mix ke --text; override !important dicatat alasannya', () => {
  assert.ok(/color-mix\(in srgb, var\(--accent3\) 78%, var\(--text\)\)/.test(m21));
  assert.ok(/stat-val\.orange[^{]*\{[^}]*!important/.test(m21));
  assert.ok(/dashhub-analytics-badge\s*\{\s*color:\s*var\(--on-accent\)\s*!important/.test(m21));
});

test('M21: chip aktif & tombol utama Graphite tidak lagi bergantung pada teks gelap --on-accent', () => {
  assert.ok(/graphite"\] \.chip-btn\.active[^{]*\{[^}]*color:\s*var\(--text\)\s*!important/.test(css));
  assert.ok(/graphite"\] \.btn-primary \{[^}]*color:\s*var\(--text\)\s*!important/.test(css));
});

test('M21: graphite --accent4 dinaikkan (#a3a9b1) & light --accent4 tetap #9a5a22', () => {
  const st = read('docs/css-annotated/styles.annotated.css');
  assert.ok(st.includes('--accent4:#a3a9b1'));
  assert.ok(!st.includes('--accent4:#9298a0'));
  assert.ok(st.includes('--accent4:#9a5a22'));
});

test('M22: area sentuh via ::after tanpa position:relative pada acc-card-edit/del', () => {
  assert.ok(/findash-card-sub-link::after/.test(m22));
  assert.ok(/fuelcard-gauge::after/.test(m22));
  assert.ok(/budget-del-btn \{ min-width: 40px; min-height: 40px/.test(m22));
  assert.ok(!/\.acc-card-(edit|del)[^{]*\{[^}]*position:\s*relative/.test(m22));
});

test('Terjemahan: label Inggris diganti Indonesia', () => {
  assert.ok(read('modules/finance/financial-goal-presenter.js').includes("label: 'Rekomendasi Target'"));
  assert.ok(read('modules/finance/dana-kelolaan-presenter.js').includes('DP Pelanggan'));
  assert.ok(read('modules/finance/dana-titipan-portfolio-render.js').includes('Catat/Perbarui Pokok Dana Titipan'));
  assert.ok(read('modules/shop/business-flow-presenter.js').includes("label: 'Keputusan'"));
});
