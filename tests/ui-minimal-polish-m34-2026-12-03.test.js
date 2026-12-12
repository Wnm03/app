'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const css = fs.readFileSync(path.join(__dirname, '..', 'docs/css-annotated/modern-ui-layer.annotated.css'), 'utf8');
const block = css.slice(css.indexOf('/* M34 '));
test('M34: blok ada dan memakai token radius, bukan angka tetap', () => {
  assert.ok(css.includes('/* M34 '));
  assert.match(block, /\.pwa-domain-page \.card, html body\[data-theme\] #dashboardHubPinnedWrap \.card \{ border-radius: var\(--r-md\); \}/);
});
test('M34: ringkasan anggaran ganjil terakhir selebar baris hanya di layar sempit', () => {
  assert.match(block, /@media \(max-width: 520px\) \{ \.budget-summary-grid > :last-child:nth-child\(odd\) \{ grid-column: 1 \/ -1; \} \}/);
});
