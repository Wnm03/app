'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const read = (f) => fs.readFileSync(path.join(root, f), 'utf8');
const css = read('docs/css-annotated/modern-ui-layer.annotated.css');
const m31 = css.slice(css.indexOf('/* M31 '));

test('M31: blok CSS ada setelah M29 dan di akhir berkas, tema-netral, ada komentar rollback', () => {
  assert.ok(css.indexOf('/* M31 ') > css.indexOf('/* M29 '));
  assert.ok(!/\[data-theme="[a-z]+"\]/.test(m31), 'tanpa [data-theme="x"]');
  assert.ok(!/\[data-action/.test(m31), 'tanpa [data-action]');
  assert.ok(/hapus blok ini/.test(m31.split('\n')[0]));
});

test('M31-1: tag "Berat belum diisi" 50% jingga + 50% teks tema (Light 4,18 / Modern 4,34 sebelum); markup tidak berubah', () => {
  assert.ok(/\.shop-tag\[style\*="--warning"\] \{ color: color-mix\(in srgb, var\(--warning, #c77700\) 50%, var\(--text\)\) !important; \}/.test(m31));
  assert.ok(read('modules/shop/cobek-etalase.js').includes('style="color:var(--warning,#c77700);font-weight:700"'));
});

test('M31-2: chip aksen di atas --accent-soft dicampur 80% teks tema (Modern 4,45 sebelum); inline butuh !important', () => {
  assert.ok(/html body \.u-cacc\.u-bgaccsoft \{ color: color-mix\(in srgb, var\(--accent\) 80%, var\(--text\)\); \}/.test(m31));
  assert.ok(/\.u-r6\[style\*="background:var\(--accent-soft\);color:var\(--accent\)"\] \{ color: color-mix\(in srgb, var\(--accent\) 80%, var\(--text\)\) !important; \}/.test(m31));
  assert.ok(read('modules/vehicle/sparepart-servis.js').includes('background:var(--accent-soft);color:var(--accent)'));
});

test('M31-3: chip "Tampil di Pengingat" (Light 4,45 sebelum) lewat aturan tema-netral; data-action/handler tidak berubah', () => {
  assert.ok(/\.sv-tap\[style\*="--accent3"\] \{ color: color-mix\(in srgb, var\(--accent3, #3fa66f\) 75%, var\(--text\)\) !important; \}/.test(m31));
  const s = read('modules/vehicle/sparepart-servis.js');
  assert.ok(s.includes('data-action="toggleSparepartShowInReminder"'));
});

test('M31-4: baris "Rincian titipan" (buka aset) tinggi minimal 32px (14px sebelum); data-action/handler tidak berubah', () => {
  assert.ok(/#danaKelolaanTitipanDetailList \.u-pointer \{ min-height: 32px; align-items: center; \}/.test(m31));
  const s = read('modules/finance/dana-titipan-portfolio-render.js') + read('modules/shared/modules-render.js') + read('modules/finance/financial-audit-presenter.js');
  assert.ok(/danaKelolaanTitipanDetailList/.test(read('index.html') + s + read('modules/asset/aset.js') + read('modules/asset/aset-misc.js') + read('modules/finance/transaksi.js')));
});

test('M31-5: nama tile kasir boleh patah di mana saja (kata panjang tanpa spasi terpotong keras sebelumnya)', () => {
  assert.ok(/\.kasir-tile-name \{ overflow-wrap: anywhere; \}/.test(m31));
  assert.ok(/\.kasir-tile-name\{[^}]*-webkit-line-clamp:2/.test(read('docs/css-annotated/styles.annotated.css')));
});
