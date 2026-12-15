'use strict';
// S3361 — kartu Absensi Harian (memuat Insight Target Mingguan) dinaikkan di atas Kebebasan Finansial di tab Widget.
const test = require('node:test');
const assert = require('node:assert');
const fs = require('fs');
const path = require('path');
const read = (p) => fs.readFileSync(path.join(__dirname, '..', p), 'utf8');

for (const f of ['index.html', 'app_production.html']) {
  test(`S3361: ${f} — Absensi Harian muncul sebelum Kebebasan Finansial, tiap kartu tepat 1x`, () => {
    const h = read(f);
    for (const id of ['dashAbsensiCard', 'dashFiCard', 'dashCashProjCard', 'dashPensiunCard', 'refleksiCard']) {
      assert.strictEqual(h.split(`id="${id}"`).length - 1, 1, id);
    }
    assert.ok(h.indexOf('id="dashAbsensiCard"') < h.indexOf('id="dashFiCard"'));
    assert.ok(h.indexOf('id="refleksiCard"') < h.indexOf('id="dashAbsensiCard"'));
    assert.ok(h.indexOf('id="dashFiCard"') < h.indexOf('id="dashCashProjCard"'));
  });
}

test('S3361: index.html dan app_production.html punya blok Absensi yang identik', () => {
  const blk = (h) => { const i = h.indexOf('id="dashAbsensiCard"'); return h.slice(i, h.indexOf('id="dashFiCard"')); };
  assert.strictEqual(blk(read('index.html')), blk(read('app_production.html')));
});
