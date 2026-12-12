'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
const kasir = read('modules/business/kasir.js');
const car = read('car-notes.js');
const m24 = css.slice(css.indexOf('/* M24 '));

test('M24: blok CSS ada setelah M23 dan di akhir berkas, tema-netral', () => {
  assert.ok(css.indexOf('/* M23 ') > 0 && css.indexOf('/* M24 ') > css.indexOf('/* M23 '));
  assert.ok(!/\[data-theme="[a-z]+"\]/.test(m24), 'tanpa [data-theme="x"]');
  assert.ok(!/\[data-action/.test(m24), 'tanpa [data-action]');
});

test('M24-1: Kasir desktop — #kasirGrid dipaksa kolom 1, keranjang span baris, breakpoint 861px sama dgn pwa-ui-layer', () => {
  assert.ok(/@media \(min-width: 861px\)[\s\S]*#kasirGrid \{ grid-column: 1; \}/.test(m24));
  assert.ok(/#kasirCheckoutSection \{ grid-row: 2 \/ span 4; \}/.test(m24));
  const pwa = read('pwa-ui-layer.css');
  assert.ok(pwa.includes('@media(min-width:861px){body[data-theme] .pwa-domain-shop #kasirCheckoutSection'), 'breakpoint pwa-ui-layer berubah: sinkronkan M24-1');
});

test('M24-2: Kasir — produk bisa dijual dulu, lalu preorder aktif, lalu habis; sort stabil pada salinan', () => {
  assert.ok(kasir.includes('_kasirRank=p=>(p.stock||0)>0?0:((p.preorder&&p.preorder.aktif)?1:2)'));
  assert.ok(/Kasir\.filteredProducts\(\)\.map\(\(p,i\)=>\(\{p,i\}\)\)\.sort\(/.test(kasir));
  assert.ok(!/D\.products\.sort\(/.test(kasir), 'D.products tidak boleh dimutasi');
});

test('M24-2: logika urutan — perilaku (stok>0, preorder, habis) dan stabil', () => {
  const rank = (p) => (p.stock || 0) > 0 ? 0 : ((p.preorder && p.preorder.aktif) ? 1 : 2);
  const src = [
    { id: 'a', stock: 0 }, { id: 'b', stock: 2 }, { id: 'c', stock: 0, preorder: { aktif: true } },
    { id: 'd', stock: 5 }, { id: 'e', stock: 0 }, { id: 'f', stock: 1 },
  ];
  const copy = src.slice();
  const out = src.map((p, i) => ({ p, i })).sort((x, y) => rank(x.p) - rank(y.p) || x.i - y.i).map((x) => x.p.id);
  assert.deepStrictEqual(out, ['b', 'd', 'f', 'c', 'a', 'e']);
  assert.deepStrictEqual(src, copy, 'array sumber tidak berubah');
});

test('M24-3: tombol lipat — area ketuk 44px dipertahankan, kotak visual 30px di ::before', () => {
  assert.ok(/\.card-collapse-toggle \{[^}]*margin: -6px;/.test(m24));
  assert.ok(/\.card-collapse-toggle::before \{[^}]*width: 30px;[^}]*height: 30px;/.test(m24));
  assert.ok(/\.card-collapse-toggle \{[^}]*background: transparent;/.test(m24));
  assert.ok(/min-width: 44px; min-height: 44px/.test(css.slice(0, css.indexOf('/* M24 '))), 'aturan 44px lama tetap ada');
});

test('M24-4: grafik BBM — kelas chart-scroll, dibuka di sisi terbaru, petunjuk geser hanya bila bisa digeser', () => {
  assert.strictEqual((car.match(/class="chart-scroll" style="overflow-x:auto"/g) || []).length, 2);
  assert.ok(car.includes('if(c.scrollWidth>c.clientWidth+4){'));
  assert.ok(car.includes('c.scrollLeft=c.scrollWidth;'));
  assert.ok(car.includes("h.className='chart-scroll-hint'"));
  assert.ok(/\.chart-scroll-hint \{[^}]*font-size: 12px;/.test(m24), 'teks petunjuk >= 12px');
});

test('M24: bundel produksi memuat perubahan Kasir & grafik BBM', () => {
  const a = read('app-bundle-a.min.js') + read('app-bundle-b.min.js');
  assert.ok(a.includes('chart-scroll-hint'), 'bundle berisi petunjuk geser grafik');
  assert.ok(/stock\|\|0\)>0\?0:/.test(a) || a.includes('preorder.aktif)?1:2') || a.includes('preorder&&'), 'bundle berisi urutan Kasir');
});
