'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const css = fs.readFileSync(path.join(__dirname, '..', 'modern-ui-layer.css'), 'utf8');

test('Kartu Performa Investasi memakai grid auto-fit agar teks tidak terpecah', () => {
  assert.match(css, /#assetInvestasiDashboard \.budget-summary-grid\s*\{[^}]*auto-fit/);
  assert.match(css, /#assetInvestasiDashboard \.budget-sum-val\s*\{[^}]*word-break:\s*normal/);
});

test('Tombol di judul kartu tidak dipecah di tengah kata (Catat Sekarang)', () => {
  assert.match(css, /\.card-title \.card-setting-btn\s*\{[^}]*overflow-wrap:\s*normal[^}]*word-break:\s*normal/);
});
