'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const CATS = ['keuangan', 'bisnis', 'kendaraan', 'pajak-zakat', 'aset', 'personal', 'ai', 'backup', 'settings'];
function defaultClosed(src) {
  const m = src.match(/const CARD_COLLAPSE_DEFAULT_CLOSED=\[([\s\S]*?)\];/);
  assert.ok(m, 'CARD_COLLAPSE_DEFAULT_CLOSED ada');
  return (m[1].match(/'[^']+'/g) || []).map((x) => x.slice(1, -1));
}
test('M36: Dana Kelolaan (Laporan) dan 9 kategori Semua Fitur tertutup bawaan; "dashboard" tetap terbuka', () => {
  const list = defaultClosed(read('modules/shared/modal-navigasi.js'));
  assert.ok(list.includes('danaKelolaanLapCard'));
  for (const c of CATS) assert.ok(list.includes('dashHubCat-' + c), c);
  assert.ok(!list.includes('dashHubCat-dashboard'));
  // daftar lama tidak boleh hilang
  for (const k of ['vehAnalyticsCard', 'fuelDashCard', 'fuelCompareCard', 'fuelTrendCard', 'priceRekoWidgetCard', 'stockRekoWidgetCard', 'etalaseKategoriCard']) assert.ok(list.includes(k), k);
});
test('M36: kunci kategori sesuai FEATURE_REGISTRY', () => {
  const reg = read('modules/dashboard-hub/dashboard-hub-registry.js');
  const keys = [...reg.matchAll(/^ {4}key: '([a-z-]+)',$/gm)].map((m) => m[1]);
  for (const c of ['dashboard'].concat(CATS)) assert.ok(keys.includes(c), 'registry: ' + c);
});
test('M36: goTo membuka kartu tertutup sementara tanpa menulis prefs', () => {
  const src = read('modules/dashboard-hub/dashboard-hub.js');
  const i = src.indexOf('M36: kartu yang tertutup bawaan');
  assert.ok(i > 0);
  const blok = src.slice(i, src.indexOf('el.scrollIntoView', i));
  assert.ok(blok.includes("'-cbody'") && blok.includes("classList.remove('collapsed')"));
  assert.ok(!blok.includes('localStorage') && !blok.includes('toggleCardCollapse'));
});
test('M36: bundle B memuat daftar baru dan blok goTo baru', () => {
  const b = read('app-bundle-b.min.js');
  assert.ok(b.includes('"danaKelolaanLapCard"') && b.includes('"dashHubCat-settings"'));
  assert.ok(/-cbody/.test(b));
});
