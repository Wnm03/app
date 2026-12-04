'use strict';
// S3107 — lipat bawaan Beranda>Widget & Mobil>Rekomendasi; tombol Riwayat servis tidak terpecah. Agnostik versi.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const src = R('modules/shared/modal-navigasi.js');
const m = src.match(/const CARD_COLLAPSE_DEFAULT_CLOSED=\[([\s\S]*?)\];/);

test('S3107: 4 kartu tertutup bawaan; advisorCard & dashAbsensiCard tetap terbuka', () => {
  assert.ok(m);
  const keys = [...m[1].replace(/\/\/.*$/gm, '').matchAll(/'([^']+)'/g)].map(x => x[1]);
  for (const k of ['dashCashProjCard', 'dashFiCard', 'lifeBalanceCard', 'vehSpecCard']) assert.ok(keys.includes(k), k);
  for (const k of ['advisorCard', 'dashAbsensiCard']) assert.ok(!keys.includes(k), k);
  assert.ok(keys.includes('danaKelolaanLapCard'), 'daftar M36 tidak hilang');
});
test('S3107: pilihan manual user (prefs) tetap menang atas lipat bawaan', () => {
  assert.match(src, /if\(Object\.prototype\.hasOwnProperty\.call\(prefs,key\)\)return !!prefs\[key\];\s*return CARD_COLLAPSE_DEFAULT_CLOSED/);
});
test('S3107: kartu yang dilipat tetap punya tombol buka (chevron) dan isi di markup', () => {
  const h = R('index.html'), p = R('app_production.html');
  for (const k of ['dashCashProjCard', 'dashFiCard', 'lifeBalanceCard']) {
    for (const t of [h, p]) {
      assert.ok(t.includes('id="' + k + '-chev"'), k + ' chev');
      assert.ok(t.includes('id="' + k + '-cbody"'), k + ' cbody');
    }
  }
  assert.ok(R('modules/shared/modules-render-b.js').includes('id="vehSpecCard-chev"'));
});
test('S3107: CSS tombol Riwayat servis satu baris di ponsel', () => {
  const css = R('modern-ui-layer.css');
  assert.match(css, /\.servis-reminder-list \.u-flex > \.btn-ghost:first-child \{ flex: 0 0 auto; white-space: nowrap; \}/);
  assert.ok(!/data-action/.test(css.slice(css.indexOf('/* S3107'))), 'CSS tanpa selector data-action');
});
