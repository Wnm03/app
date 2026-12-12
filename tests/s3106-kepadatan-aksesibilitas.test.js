'use strict';
// S3106 — kepadatan ponsel (CSS), aria-current tab, pensiun tema "minimal". Agnostik versi.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const R = f => fs.readFileSync(path.join(__dirname, '..', f), 'utf8');
const css = R('docs/css-annotated/modern-ui-layer.annotated.css');
const block = css.slice(css.indexOf('/* ===== S3106'));

test('S3106: blok CSS kepadatan ada dan hanya aktif di ponsel', () => {
  assert.ok(css.includes('/* ===== S3106'));
  assert.match(block, /@media \(max-width: 600px\)/);
  assert.match(block, /#page-carnotes \.dashhub-cat-desc \{ display: none; \}/);
});
test('S3106: header ruang kerja Mobil/Pajak disembunyikan secara visual (bukan dihapus)', () => {
  assert.match(block, /#page-carnotes \.pwa-workspace-head,\s*html body #page-pajak \.pwa-workspace-head/);
  assert.match(block, /clip-path: inset\(50%\)/);
  for (const f of ['index.html', 'app_production.html']) {
    const h = R(f);
    for (const t of ['<h2>Insight AI</h2>', '<h2>Zakat</h2>', '<h2>Pajak</h2>']) assert.ok(h.includes(t), f + ' ' + t);
  }
});
test('S3106: deskripsi kartu Mobil tetap ada di markup (tidak ada kartu dihapus)', () => {
  for (const f of ['index.html', 'app_production.html']) {
    const h = R(f);
    for (const id of ['vehdashWrap', 'vehinsightWrap', 'vehAttentionWrap', 'vehAnalyticsWrap', 'vehAutomationWrap']) assert.ok(h.includes('id="' + id + '"'), f + ' ' + id);
  }
});
test('S3106: nav-scroll.js mencerminkan .active ke aria-current tanpa menyentuh bar utama', () => {
  const js = R('nav-scroll.js');
  assert.match(js, /\.cn-tabs:not\(\.prime-tabs\)/);
  assert.match(js, /setAttribute\('aria-current', 'true'\)/);
  assert.match(js, /MutationObserver/);
  assert.doesNotThrow(() => new Function(js));
});
test('S3106: tema minimal tidak muncul di pilihan; alias ke modern tetap', () => {
  for (const f of ['index.html', 'app_production.html']) assert.doesNotMatch(R(f), /data-t="minimal"/);
  assert.match(R('modules/shared/format-tema.js'), /minimal:'modern'/);
});
test('S3106: paritas index.html dan app_production.html untuk komentar tema', () => {
  for (const f of ['index.html', 'app_production.html']) assert.match(R(f), /tema "minimal" sudah dipensiunkan/);
});
test('S3106: sub-tab Beranda dibagi rata di <=380px (tidak ada tab terpotong), tanpa font di luar skala', () => {
  assert.match(block, /@media \(max-width: 380px\)[\s\S]*#page-dashboard-hub \.dhb-subtabs > button/);
  assert.match(block, /flex: 1 1 0; min-width: 0/);
  assert.doesNotMatch(block, /font-size:\s*(12\.5|13\.5|14\.5|19|21)px/);
});
test('S3106: KPI Shop diringkas hanya di Laporan dan Produk; Modal Stok Produk tidak disembunyikan', () => {
  assert.match(block, /data-active-shop-tab="laporan"\] \.shop-kpi-strip > \.shop-grid \{ display: none !important/);
  assert.match(block, /data-active-shop-tab="etalase"\] \.shop-kpi-strip > \.shop-grid \.shop-stat \{ display: none !important/);
  assert.doesNotMatch(block, /shopModalStokCard/);
  const h = R('index.html');
  for (const id of ['shopModalStokCard']) assert.ok(h.includes('id="' + id + '"'), id);
});
test('S3106: target sentuh >=44px untuk kepala kartu, ringkasan/sub-tab Pajak, tombol Uang', () => {
  assert.match(block, /\.dashhub-cat-head,[\s\S]*#page-keuangan \.tx-del \{ min-height: 44px; \}/);
  assert.match(block, /\.dashhub-fav-star::after \{ inset: -12px; \}/);
});
