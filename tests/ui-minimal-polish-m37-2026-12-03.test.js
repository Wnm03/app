'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
test('M37: judul kartu Dana Kelolaan memuat total (index, app_production, docs)', () => {
  for (const f of ['index.html', 'app_production.html', 'docs/index.html', 'docs/app_production.html']) {
    const h = read(f);
    assert.ok(h.includes('id="danaKelolaanLapTitleTotal"'), f);
    assert.ok(h.indexOf('danaKelolaanLapTitleTotal') < h.indexOf('id="danaKelolaanLapCard-chev"'), f);
  }
});
test('M37: renderLaporan mengisi total judul dari DanaKelolaan.summary().total', () => {
  const js = read('modules/finance/dana-kelolaan-presenter.js');
  assert.match(js, /getElementById\('danaKelolaanLapTitleTotal'\)[\s\S]{0,160}this\._money\(s\.total\)/);
  assert.ok(read('app-bundle-b.min.js').includes('danaKelolaanLapTitleTotal'));
});
