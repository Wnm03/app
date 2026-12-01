const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');

const ov = fs.readFileSync('modules/dashboard-hub/dashboard-hub-overview.js', 'utf8');
const ux = fs.readFileSync('modules/shared/pwa-ux-performance.js', 'utf8');
const css = fs.readFileSync('modern-ui-layer.css', 'utf8');

test('Beranda: Perlu Perhatian menampilkan 3 grup teratas, sisanya dilipat di balik tombol', () => {
  assert.match(ov, /const LIMIT = 3;/);
  assert.match(ov, /groups\.slice\(0, LIMIT\)/);
  assert.match(ov, /toggleAttentionMore\(\)\s*\{/);
  assert.match(ov, /data-action="DashboardHubOverview\.toggleAttentionMore"/);
  assert.match(ov, /aria-expanded=/);
  // badge total tetap dihitung dari SEMUA grup
  assert.match(ov, /const total = groups\.reduce\(\(s, g\) => s \+ g\.count, 0\);/);
});

test('Beranda: judul Beranda tetap ada di DOM (aksesibilitas) tapi tersembunyi secara visual', () => {
  const html = fs.readFileSync('index.html', 'utf8');
  assert.ok(html.includes('🧭 Beranda'));
  assert.match(css, /#page-dashboard-hub > \.page-settings-btn \.page-title\{position:absolute/);
});

test('Mobil: tombol pengaturan pindah ke baris judul dan breadcrumb yang mengulang tab disembunyikan', () => {
  assert.match(ux, /pwa-domain-car > \.qs-btn/);
  assert.match(ux, /carSettingsRow\.appendChild\(carQuickSettings\)/);
  assert.match(ux, /\['cnBreadcrumbSub','cnbBreadcrumbSub'\]/);
});
