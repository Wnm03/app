const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

const read = (f) => fs.readFileSync(f, 'utf8');

test('moneyTone: satu aturan warna angka (positif hijau, negatif merah, nol netral)', () => {
  const src = read('modules/shared/format-tema.js');
  const m = src.match(/function moneyTone\(n\)\{[^\n]*\}/);
  assert.ok(m, 'moneyTone harus ada di format-tema.js');
  const moneyTone = vm.runInNewContext('(' + m[0].replace('function moneyTone', 'function') + ')');
  assert.equal(moneyTone(1500), 'green');
  assert.equal(moneyTone(-1500), 'red');
  assert.equal(moneyTone(0), '');
  assert.equal(moneyTone(0.4), '');
  assert.equal(moneyTone(NaN), '');
  assert.equal(moneyTone(undefined), '');
});

test('Warna angka: Beranda, Uang, Laporan, Aset memakai moneyTone (bukan ambang >=0 sendiri-sendiri)', () => {
  assert.match(read('modules/dashboard-hub/dashboard-hub.js'), /moneyTone\(saldo\)/);
  assert.match(read('modules/shared/modules-render-b.js'), /moneyTone\(net\)/);
  assert.match(read('modules/shared/modules-render.js'), /moneyTone\(t\)/);
  assert.doesNotMatch(read('modules/shared/modules-render-b.js'), /className='stat-val '\+\(net>=0\?'green':'red'\)/);
  // teks gradien hero harus melepas fill transparan agar warna terlihat
  assert.match(read('docs/css-annotated/modern-ui-layer.annotated.css'), /\.dashhub-hero-balance-val\.green,\.dashhub-hero-balance-val\.red\{background:none;-webkit-text-fill-color:currentColor;\}/);
});

test('Nama halaman konsisten dengan menu bawah (Beranda, Uang, Shop, Mobil)', () => {
  const html = read('index.html');
  assert.ok(html.includes('<div class="page-title">Uang</div>'));
  assert.ok(html.includes('<div class="page-title">Shop</div>'));
  assert.ok(html.includes('<div class="page-title">Beranda</div>'));
  assert.ok(!html.includes('<div class="page-title">💰 Keuangan'));
  assert.ok(!html.includes('<div class="page-title">🪨 Bisnis Shop'));
  const search = read('modules/shared/pengaturan-search.js');
  assert.ok(!/→ Car Notes'/.test(search));
  assert.ok(search.includes('→ Mobil'));
});

test('Petunjuk geser tab/chip: satu implementasi bersama + CSS mask tanpa menangkap sentuhan', () => {
  const ux = read('modules/shared/pwa-ux-performance.js');
  assert.match(ux, /PWAUX\.installSwipeHints=function/);
  assert.match(ux, /PWAUX\.installSwipeHints\(\);/);
  assert.match(ux, /toggle\('sw-hint-r'/);
  assert.match(ux, /toggle\('sw-hint-l'/);
  const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
  assert.match(css, /\.sw-hint-r\{-webkit-mask-image:/);
  assert.match(css, /\.sw-hint-l\.sw-hint-r\{/);
  { const a = css.indexOf('.sw-hint-r{'); const b = css.indexOf('/* =====', a); assert.doesNotMatch(css.slice(a, b > 0 ? b : undefined), /pointer-events/); } // S3102: dibatasi sampai blok berikutnya
});

test('Form Kasir: baris toggle "Sudah diserahkan" tidak lagi punya border-bottom + radius yang memotong tepi', () => {
  assert.match(read('docs/css-annotated/modern-ui-layer.annotated.css'), /body\[data-theme\] \.kasir-cart-fields>\.setting-item\{border-bottom:0;border-radius:0;\}/);
});

test('Pengaturan (K): kartu jarang dipakai terlipat bawaan memakai mekanisme card-collapse yang sudah ada', () => {
  const html = read('index.html');
  for (const id of ['cardStgAi', 'cardStgAlokasi', 'cardStgGoogle', 'cardStgBackupAuto', 'cardStgSheets', 'cardStgKapasitas']) {
    assert.match(html, new RegExp('<div class="card card-collapse" id="' + id + '">'));
    assert.match(html, new RegExp('data-action="toggleSingleCardCollapse" data-args=\'\\["' + id + '"\\]\'[^>]*aria-expanded="false" aria-controls="' + id + 'Body"'));
    assert.match(html, new RegExp('<div class="single-collapse-body" id="' + id + 'Body">'));
  }
  // pencarian Pengaturan tetap membuka kartu terlipat
  assert.match(read('modules/shared/pengaturan-search.js'), /card\.classList\.contains\('card-collapse'\) && !card\.classList\.contains\('open'\)\) toggleSingleCardCollapse\(card\.id\)/);
});

test('Saldo Akun (Kekayaan Bersih) memakai moneyTone, bukan kelas green statis', () => {
  const src = read('modules/shared/modules-calc.js');
  assert.match(src, /saldoEl\.classList\.remove\('green','red'\)/);
  assert.match(src, /moneyTone\(saldoAkun\)/);
});

test('Judul halaman Mobil sama dengan menu bawah', () => {
  const html = read('index.html');
  assert.ok(html.includes('<div class="page-title">Mobil</div>'));
  assert.ok(!html.includes('<div class="page-title">🏍️ Car Notes</div>'));
});
